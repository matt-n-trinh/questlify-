-- =====================================================================
-- UBC Quest : Supabase / Postgres schema DRAFT (not yet run against a DB)
-- Target: Supabase Postgres 15+/17 with PostGIS. Review before applying.
-- Principles:
--   * Clients can READ their own data and public leaderboard columns.
--   * All XP / level / streak / quest / check-in mutations go through
--     SECURITY DEFINER functions (never trusted from the client).
--   * RLS enabled on every table in public; policies use (select auth.uid())
--     so the planner caches the call.
-- =====================================================================

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;  -- gen_random_uuid is core in PG13+, kept for safety

-- ---------- helpers ----------------------------------------------------
-- Admin = JWT app_metadata.role == 'admin' (set via service role only; users cannot edit app_metadata)
create or replace function public.is_admin() returns boolean
language sql stable as $$
  select coalesce((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- Level curve: total XP needed to REACH level L  =  100 * (L-1)^2
--   L2=100, L3=400, L5=1600, L10=8100, L20=36100
create or replace function public.level_for_xp(p_xp bigint) returns int
language sql immutable as $$
  select floor(sqrt(greatest(p_xp,0) / 100.0))::int + 1
$$;
create or replace function public.xp_for_level(p_level int) returns bigint
language sql immutable as $$
  select (100 * (greatest(p_level,1) - 1) ^ 2)::bigint
$$;

-- Campus-local "game day" (streaks roll over at local midnight, not UTC)
create or replace function public.game_day(p_ts timestamptz default now()) returns date
language sql immutable as $$
  select (p_ts at time zone 'America/Vancouver')::date
$$;

-- ---------- profiles ---------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      text unique check (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  display_name  text not null default 'Explorer',
  avatar_url    text,
  faculty       text,
  xp_total      bigint not null default 0 check (xp_total >= 0),
  level         int generated always as (floor(sqrt(xp_total / 100.0))::int + 1) stored,
  show_on_leaderboard boolean not null default true,
  theme_pref    text not null default 'system' check (theme_pref in ('system','light','dark')),
  is_demo       boolean not null default false,   -- demo accounts may use simulated location
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- auto-create profile on signup (Google OAuth metadata: full_name, avatar_url; magic link: email only)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email,'@',1), 'Explorer'),
          new.raw_user_meta_data ->> 'avatar_url');
  insert into public.streaks (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- spots & zones ----------------------------------------------
create table public.spots (
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null,
  name        text not null,
  category    text not null check (category in ('library','cafe','lounge','lab','outdoor','classroom','other')),
  description text,
  building    text,
  geom        geography(Point,4326) not null,
  radius_m    int not null default 40 check (radius_m between 10 and 250),  -- check-in radius
  noise_level smallint check (noise_level between 1 and 5),
  has_power   boolean, has_wifi boolean, is_24h boolean,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index spots_geom_idx on public.spots using gist (geom);
create trigger spots_touch before update on public.spots for each row execute function public.touch_updated_at();

create table public.zones (            -- named campus regions; unlocking clears the whole polygon
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null,
  name        text not null,
  boundary    geography(Polygon,4326) not null,
  unlock_xp   int not null default 50,
  created_at  timestamptz not null default now()
);
create index zones_boundary_idx on public.zones using gist (boundary);

-- ---------- fog-of-war reveals ------------------------------------------
-- visits: GPS-derived reveal circles (deduped client-side to ~1 per 20 m of movement)
create table public.visits (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  geom        geography(Point,4326) not null,
  radius_m    int not null default 60 check (radius_m between 10 and 200),
  accuracy_m  real,
  source      text not null default 'gps' check (source in ('gps','checkin','simulated')),
  created_at  timestamptz not null default now()
);
create index visits_user_idx on public.visits (user_id, created_at desc);
create index visits_geom_idx on public.visits using gist (geom);

create table public.zone_unlocks (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  zone_id     uuid not null references public.zones(id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, zone_id)
);

-- ---------- check-ins & study sessions ----------------------------------
create table public.checkins (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  spot_id        uuid not null references public.spots(id) on delete cascade,
  checked_in_at  timestamptz not null default now(),
  checked_out_at timestamptz,
  duration_s     int generated always as (
                   case when checked_out_at is null then null
                        else extract(epoch from (checked_out_at - checked_in_at))::int end) stored,
  in_distance_m  real not null,         -- distance measured server-side at check-in
  accuracy_m     real not null,
  source         text not null default 'gps' check (source in ('gps','simulated')),
  flagged        boolean not null default false,   -- suspicious (speed/teleport); excluded from leaderboards
  check (checked_out_at is null or checked_out_at >= checked_in_at)
);
create unique index checkins_one_open_per_user on public.checkins (user_id) where checked_out_at is null;
create index checkins_user_idx on public.checkins (user_id, checked_in_at desc);
create index checkins_spot_idx on public.checkins (spot_id);

create table public.study_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  kind         text not null check (kind in ('pomodoro','manual')),
  started_at   timestamptz not null,
  duration_s   int not null check (duration_s between 60 and 4*3600),
  completed    boolean not null default true,       -- pomodoro finished vs abandoned
  spot_id      uuid references public.spots(id) on delete set null,
  checkin_id   uuid references public.checkins(id) on delete set null,
  subject      text,
  notes        text,
  xp_awarded   int not null default 0,
  created_at   timestamptz not null default now()
);
create index study_user_idx on public.study_sessions (user_id, started_at desc);

-- ---------- XP ledger (single source of truth for XP) -------------------
create table public.xp_ledger (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  amount     int not null,
  source     text not null check (source in ('checkin','checkout','discovery','study','quest','streak','badge','event','zone','admin')),
  ref_id     text,
  game_day   date not null default public.game_day(),
  created_at timestamptz not null default now()
);
create index xp_ledger_user_idx on public.xp_ledger (user_id, created_at desc);
create index xp_ledger_day_idx on public.xp_ledger (user_id, source, game_day);

-- ---------- quests ------------------------------------------------------
create table public.quests (
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null,
  title       text not null,
  description text,
  kind        text not null default 'standard' check (kind in ('standard','daily','weekly','event')),
  -- requirement examples:
  --  {"metric":"checkins","target":3}
  --  {"metric":"checkin_spot","spot_slug":"irving-k-barber","target":1}
  --  {"metric":"distinct_spots","target":5}
  --  {"metric":"focus_minutes","target":120}
  --  {"metric":"streak_days","target":7}
  requirement jsonb not null,
  spot_id     uuid references public.spots(id) on delete set null,   -- marker location on map (optional)
  xp_reward   int not null default 50 check (xp_reward >= 0),
  badge_id    uuid,                                                   -- FK added after badges
  event_id    uuid,                                                   -- FK added after events
  starts_at   timestamptz, ends_at timestamptz,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.quest_progress (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  quest_id     uuid not null references public.quests(id) on delete cascade,
  progress     numeric not null default 0,
  completed_at timestamptz,
  period_key   text not null default 'once',   -- 'once' | '2026-11-20' (daily) | '2026-W47' (weekly)
  updated_at   timestamptz not null default now(),
  primary key (user_id, quest_id, period_key)
);
create index quest_progress_user_idx on public.quest_progress (user_id) where completed_at is not null;

-- ---------- events (time-limited campus events / XP boosts) -------------
create table public.events (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  description   text,
  spot_id       uuid references public.spots(id) on delete set null,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null check (ends_at > starts_at),
  xp_multiplier numeric(3,2) not null default 1.00 check (xp_multiplier between 1 and 5),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
alter table public.quests add constraint quests_event_fk foreign key (event_id) references public.events(id) on delete set null;

-- ---------- streaks -----------------------------------------------------
create table public.streaks (
  user_id          uuid primary key references public.profiles(id) on delete cascade,
  current_streak   int not null default 0,
  longest_streak   int not null default 0,
  last_active_day  date,
  freezes_available smallint not null default 0 check (freezes_available between 0 and 2),
  freeze_earned_on date,
  updated_at       timestamptz not null default now()
);

-- ---------- badges ------------------------------------------------------
create table public.badges (
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null,
  name        text not null,
  description text,
  icon        text,
  rarity      text not null default 'common' check (rarity in ('common','rare','epic','legendary')),
  xp_reward   int not null default 0
);
alter table public.quests add constraint quests_badge_fk foreign key (badge_id) references public.badges(id) on delete set null;

create table public.user_badges (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  badge_id   uuid not null references public.badges(id) on delete cascade,
  earned_at  timestamptz not null default now(),
  primary key (user_id, badge_id)
);

-- =====================================================================
-- CORE FUNCTIONS (SECURITY DEFINER; the only write path for game state)
-- =====================================================================

-- award XP with optional per-day cap per source; applies active event multipliers
create or replace function public.award_xp(
  p_user uuid, p_amount int, p_source text, p_ref text default null, p_daily_cap int default null)
returns int language plpgsql security definer set search_path = '' as $$
declare v_amt int := p_amount; v_today int; v_mult numeric := 1;
begin
  select coalesce(max(xp_multiplier),1) into v_mult
    from public.events where is_active and now() between starts_at and ends_at;
  v_amt := floor(v_amt * v_mult);
  if p_daily_cap is not null then
    select coalesce(sum(amount),0) into v_today
      from public.xp_ledger where user_id = p_user and source = p_source and game_day = public.game_day();
    v_amt := greatest(0, least(v_amt, p_daily_cap - v_today));
  end if;
  if v_amt <= 0 then return 0; end if;
  insert into public.xp_ledger (user_id, amount, source, ref_id) values (p_user, v_amt, p_source, p_ref);
  update public.profiles set xp_total = xp_total + v_amt where id = p_user;
  return v_amt;
end $$;

-- streak: call after any qualifying activity (check-in, completed focus >= 25 min)
create or replace function public.touch_streak(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.streaks; today date := public.game_day(); gap int;
begin
  select * into s from public.streaks where user_id = p_user for update;
  if s.last_active_day = today then return; end if;
  gap := case when s.last_active_day is null then null else today - s.last_active_day end;
  if gap = 1 or gap is null then
    s.current_streak := s.current_streak + 1;
  elsif gap = 2 and s.freezes_available > 0 then      -- one missed day covered by a freeze
    s.freezes_available := s.freezes_available - 1;
    s.current_streak := s.current_streak + 1;
  else
    s.current_streak := 1;
  end if;
  s.longest_streak := greatest(s.longest_streak, s.current_streak);
  -- earn a freeze every 7-day multiple (max 2)
  if s.current_streak % 7 = 0 and s.freezes_available < 2 then
    s.freezes_available := s.freezes_available + 1;
  end if;
  update public.streaks set current_streak = s.current_streak, longest_streak = s.longest_streak,
         last_active_day = today, freezes_available = s.freezes_available, updated_at = now()
   where user_id = p_user;
  -- streak milestone bonus: 10 XP * min(streak, 10)
  perform public.award_xp(p_user, 10 * least(s.current_streak, 10), 'streak', s.current_streak::text, 100);
  perform public.progress_quests(p_user, 'streak_days', null, 0, s.current_streak);
end $$;

-- generic quest progress. p_set => absolute value (e.g. streak length); else add p_delta
create or replace function public.progress_quests(
  p_user uuid, p_metric text, p_spot uuid, p_delta numeric, p_set numeric default null)
returns void language plpgsql security definer set search_path = '' as $$
declare q record; v_key text; v_new numeric; v_slug text;
begin
  for q in
    select * from public.quests
     where is_active and requirement ->> 'metric' = p_metric
       and (starts_at is null or now() >= starts_at) and (ends_at is null or now() <= ends_at)
  loop
    -- spot-bound quests only count at their spot
    if q.requirement ? 'spot_slug' then
      select slug into v_slug from public.spots where id = p_spot;
      continue when v_slug is distinct from (q.requirement ->> 'spot_slug');
    end if;
    v_key := case q.kind when 'daily'  then public.game_day()::text
                         when 'weekly' then to_char(public.game_day(), 'IYYY"-W"IW')
                         else 'once' end;
    insert into public.quest_progress (user_id, quest_id, period_key, progress)
      values (p_user, q.id, v_key, 0) on conflict do nothing;
    update public.quest_progress qp
       set progress = coalesce(p_set, qp.progress + p_delta), updated_at = now()
     where qp.user_id = p_user and qp.quest_id = q.id and qp.period_key = v_key and qp.completed_at is null
     returning progress into v_new;
    if v_new is not null and v_new >= (q.requirement ->> 'target')::numeric then
      update public.quest_progress set completed_at = now()
       where user_id = p_user and quest_id = q.id and period_key = v_key;
      perform public.award_xp(p_user, q.xp_reward, 'quest', q.id::text);
      if q.badge_id is not null then
        insert into public.user_badges (user_id, badge_id) values (p_user, q.badge_id) on conflict do nothing;
      end if;
    end if;
    v_new := null;
  end loop;
end $$;

-- CHECK-IN: all verification happens here, on the server
create or replace function public.check_in(
  p_spot_id uuid, p_lat double precision, p_lng double precision,
  p_accuracy double precision, p_source text default 'gps')
returns public.checkins language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_spot public.spots; v_dist double precision; v_row public.checkins;
  v_demo boolean; v_prev public.visits; v_speed double precision; v_flag boolean := false;
  v_first_ever boolean; v_first_today boolean;
  c_max_accuracy constant double precision := 75;   -- reject worse than 75 m
  c_accuracy_credit constant double precision := 30; -- forgive up to 30 m of GPS error
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select is_demo into v_demo from public.profiles where id = v_uid;
  if p_source = 'simulated' and not coalesce(v_demo,false) then
    raise exception 'simulated_location_not_allowed' using errcode = '42501';
  end if;
  if p_accuracy is null or p_accuracy > c_max_accuracy then
    raise exception 'gps_accuracy_too_low' using errcode = 'P0001';
  end if;
  select * into v_spot from public.spots where id = p_spot_id and is_active;
  if not found then raise exception 'spot_not_found'; end if;

  v_dist := extensions.st_distance(v_spot.geom,
              extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat),4326)::extensions.geography);
  if v_dist - least(p_accuracy, c_accuracy_credit) > v_spot.radius_m then
    raise exception 'too_far_from_spot' using errcode = 'P0001', detail = round(v_dist)::text;
  end if;

  -- teleport heuristic: implied speed vs last recorded GPS visit (> 40 m/s ~ 144 km/h)
  select * into v_prev from public.visits where user_id = v_uid and source = 'gps' order by created_at desc limit 1;
  if found and p_source = 'gps' then
    v_speed := extensions.st_distance(v_prev.geom,
        extensions.st_setsrid(extensions.st_makepoint(p_lng,p_lat),4326)::extensions.geography)
        / greatest(extract(epoch from (now() - v_prev.created_at)), 1);
    v_flag := v_speed > 40;
  end if;

  -- auto close any dangling open check-in (capped at 4 h)
  update public.checkins set checked_out_at = least(now(), checked_in_at + interval '4 hours')
   where user_id = v_uid and checked_out_at is null;

  select not exists(select 1 from public.checkins where user_id = v_uid and spot_id = p_spot_id) into v_first_ever;
  select not exists(select 1 from public.checkins where user_id = v_uid and spot_id = p_spot_id
                    and public.game_day(checked_in_at) = public.game_day()) into v_first_today;

  insert into public.checkins (user_id, spot_id, in_distance_m, accuracy_m, source, flagged)
  values (v_uid, p_spot_id, v_dist, p_accuracy, p_source, v_flag) returning * into v_row;

  -- reveal fog around the spot
  insert into public.visits (user_id, geom, radius_m, accuracy_m, source)
  values (v_uid, v_spot.geom, 120, p_accuracy, 'checkin');

  if not v_flag then
    if v_first_today then perform public.award_xp(v_uid, 10, 'checkin', v_row.id::text, 60); end if;
    if v_first_ever  then perform public.award_xp(v_uid, 25, 'discovery', p_spot_id::text); end if;
    perform public.touch_streak(v_uid);
    perform public.progress_quests(v_uid, 'checkins', p_spot_id, 1);
    perform public.progress_quests(v_uid, 'checkin_spot', p_spot_id, 1);
    if v_first_ever then perform public.progress_quests(v_uid, 'distinct_spots', p_spot_id, 1); end if;
  end if;
  return v_row;
end $$;

create or replace function public.check_out(p_checkin_id uuid)
returns public.checkins language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_row public.checkins; v_min int;
begin
  update public.checkins
     set checked_out_at = least(now(), checked_in_at + interval '4 hours')
   where id = p_checkin_id and user_id = v_uid and checked_out_at is null
   returning * into v_row;
  if not found then raise exception 'no_open_checkin'; end if;
  v_min := floor(v_row.duration_s / 60.0);
  if v_min >= 10 and not v_row.flagged then
    perform public.award_xp(v_uid, least(v_min / 5, 48), 'checkout', v_row.id::text, 120); -- 1 XP / 5 min
    perform public.progress_quests(v_uid, 'minutes_at_spot', v_row.spot_id, v_min);
  end if;
  return v_row;
end $$;

-- GPS fog reveal (called from client every ~20 m moved, accuracy <= 100 m)
create or replace function public.record_visit(
  p_lat double precision, p_lng double precision, p_accuracy double precision, p_source text default 'gps')
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_demo boolean; v_pt extensions.geography;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_accuracy > 100 then return; end if;
  select is_demo into v_demo from public.profiles where id = v_uid;
  if p_source = 'simulated' and not coalesce(v_demo,false) then raise exception 'simulated_location_not_allowed'; end if;
  v_pt := extensions.st_setsrid(extensions.st_makepoint(p_lng,p_lat),4326)::extensions.geography;
  -- skip if already revealed within 15 m by a recent visit
  if exists (select 1 from public.visits where user_id = v_uid and extensions.st_dwithin(geom, v_pt, 15)) then return; end if;
  insert into public.visits (user_id, geom, radius_m, accuracy_m, source) values (v_uid, v_pt, 60, p_accuracy, p_source);
  -- unlock zones whose polygon contains the point
  insert into public.zone_unlocks (user_id, zone_id)
    select v_uid, z.id from public.zones z where extensions.st_covers(z.boundary, v_pt)
  on conflict do nothing;
end $$;

-- study session reward (pomodoro 1 XP/min if completed; manual 0.5 XP/min; cap 300 XP/day)
create or replace function public.on_study_session_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_min int := new.duration_s / 60; v_xp int;
begin
  if new.kind = 'pomodoro' and not new.completed then return new; end if;
  v_xp := case new.kind when 'pomodoro' then v_min else v_min / 2 end;
  v_xp := public.award_xp(new.user_id, v_xp, 'study', new.id::text, 300);
  update public.study_sessions set xp_awarded = v_xp where id = new.id;
  if v_min >= 25 then perform public.touch_streak(new.user_id); end if;
  perform public.progress_quests(new.user_id, 'focus_minutes', new.spot_id, v_min);
  return new;
end $$;
create trigger study_sessions_after_insert after insert on public.study_sessions
  for each row execute function public.on_study_session_insert();

-- =====================================================================
-- LEADERBOARDS
-- Exposed only through functions/views that return public-safe columns.
-- Views are created WITHOUT security_invoker so they can aggregate across users;
-- they expose no private columns. Flagged check-ins and opted-out users are excluded.
-- =====================================================================
create or replace view public.lb_xp as
  select p.id as user_id, p.display_name, p.username, p.avatar_url, p.xp_total, p.level,
         rank() over (order by p.xp_total desc) as rank
  from public.profiles p where p.show_on_leaderboard;

create or replace view public.lb_quests as
  select p.id as user_id, p.display_name, p.username, p.avatar_url,
         count(*) filter (where qp.completed_at is not null) as quests_completed,
         rank() over (order by count(*) filter (where qp.completed_at is not null) desc) as rank
  from public.profiles p left join public.quest_progress qp on qp.user_id = p.id
  where p.show_on_leaderboard group by p.id;

create or replace view public.lb_study_time as
  select p.id as user_id, p.display_name, p.username, p.avatar_url,
         coalesce(sum(s.duration_s),0)::bigint as study_seconds,
         rank() over (order by coalesce(sum(s.duration_s),0) desc) as rank
  from public.profiles p left join public.study_sessions s on s.user_id = p.id and (s.kind <> 'pomodoro' or s.completed)
  where p.show_on_leaderboard group by p.id;

create or replace view public.lb_location_time as   -- per spot "king of the library"
  select c.spot_id, sp.name as spot_name, p.id as user_id, p.display_name, p.avatar_url,
         sum(c.duration_s)::bigint as seconds_at_spot,
         rank() over (partition by c.spot_id order by sum(c.duration_s) desc) as rank
  from public.checkins c join public.profiles p on p.id = c.user_id join public.spots sp on sp.id = c.spot_id
  where p.show_on_leaderboard and c.duration_s is not null and not c.flagged
  group by c.spot_id, sp.name, p.id;

-- weekly / time-windowed variant (the views above are all-time)
create or replace function public.leaderboard_window(p_metric text, p_since timestamptz, p_limit int default 50)
returns table (user_id uuid, display_name text, avatar_url text, score bigint, rank bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.avatar_url, x.score, rank() over (order by x.score desc)
  from (
    select user_id, sum(amount)::bigint as score from public.xp_ledger
      where p_metric = 'xp' and created_at >= p_since group by user_id
    union all
    select user_id, sum(duration_s)::bigint from public.study_sessions
      where p_metric = 'study' and started_at >= p_since and (kind <> 'pomodoro' or completed) group by user_id
    union all
    select user_id, count(*)::bigint from public.quest_progress
      where p_metric = 'quests' and completed_at >= p_since group by user_id
    union all
    select user_id, sum(duration_s)::bigint from public.checkins
      where p_metric = 'location' and checked_in_at >= p_since and not flagged and duration_s is not null group by user_id
  ) x join public.profiles p on p.id = x.user_id and p.show_on_leaderboard
  order by x.score desc limit least(p_limit, 100)
$$;

-- =====================================================================
-- ROW LEVEL SECURITY
-- =====================================================================
alter table public.profiles       enable row level security;
alter table public.spots          enable row level security;
alter table public.zones          enable row level security;
alter table public.visits         enable row level security;
alter table public.zone_unlocks   enable row level security;
alter table public.checkins       enable row level security;
alter table public.study_sessions enable row level security;
alter table public.xp_ledger      enable row level security;
alter table public.quests         enable row level security;
alter table public.quest_progress enable row level security;
alter table public.events         enable row level security;
alter table public.streaks        enable row level security;
alter table public.badges         enable row level security;
alter table public.user_badges    enable row level security;

-- profiles: readable by signed-in users (leaderboard/friends); owner may edit cosmetic columns only
create policy profiles_read   on public.profiles for select to authenticated using (true);
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated, anon;
grant  update (username, display_name, avatar_url, faculty, show_on_leaderboard, theme_pref)
  on public.profiles to authenticated;

-- catalog tables: world-readable (anon may see the map before login), admin-write
create policy spots_read   on public.spots   for select to anon, authenticated using (is_active);
create policy zones_read   on public.zones   for select to anon, authenticated using (true);
create policy quests_read  on public.quests  for select to anon, authenticated using (is_active);
create policy events_read  on public.events  for select to anon, authenticated using (is_active);
create policy badges_read  on public.badges  for select to anon, authenticated using (true);
create policy spots_admin  on public.spots   for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy zones_admin  on public.zones   for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy quests_admin on public.quests  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy events_admin on public.events  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy badges_admin on public.badges  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- private per-user data: select own only. NO insert/update/delete policies => writes only via
-- SECURITY DEFINER functions above (check_in, check_out, record_visit, award_xp, ...).
create policy visits_own        on public.visits        for select to authenticated using (user_id = (select auth.uid()));
create policy zone_unlocks_own  on public.zone_unlocks  for select to authenticated using (user_id = (select auth.uid()));
create policy checkins_own      on public.checkins      for select to authenticated using (user_id = (select auth.uid()));
create policy xp_ledger_own     on public.xp_ledger     for select to authenticated using (user_id = (select auth.uid()));
create policy quest_progress_own on public.quest_progress for select to authenticated using (user_id = (select auth.uid()));
create policy streaks_own       on public.streaks       for select to authenticated using (user_id = (select auth.uid()));
-- badges are showable on public profiles
create policy user_badges_read  on public.user_badges   for select to authenticated using (true);

-- study sessions: owner can read, insert (manual logs / finished pomodoros) and delete own rows.
-- XP is awarded by trigger (server-side caps), xp_awarded column cannot be forged: forced to 0 on insert.
create policy study_select on public.study_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy study_insert on public.study_sessions for insert to authenticated
  with check (user_id = (select auth.uid()) and xp_awarded = 0
              and started_at <= now() and started_at > now() - interval '7 days');
create policy study_delete on public.study_sessions for delete to authenticated using (user_id = (select auth.uid()));
-- (deleting a session does NOT claw back XP in this draft; fine for MVP, leaderboard study_time reflects deletion)

-- lock down RPCs: only signed-in users may call game functions; internal helpers are not exposed
revoke all on function public.award_xp(uuid,int,text,text,int)               from public, anon, authenticated;
revoke all on function public.touch_streak(uuid)                              from public, anon, authenticated;
revoke all on function public.progress_quests(uuid,text,uuid,numeric,numeric) from public, anon, authenticated;
revoke all on function public.check_in(uuid,double precision,double precision,double precision,text)  from public, anon;
revoke all on function public.check_out(uuid)                                 from public, anon;
revoke all on function public.record_visit(double precision,double precision,double precision,text)  from public, anon;
grant execute on function public.check_in(uuid,double precision,double precision,double precision,text)  to authenticated;
grant execute on function public.check_out(uuid)                                to authenticated;
grant execute on function public.record_visit(double precision,double precision,double precision,text) to authenticated;
grant execute on function public.leaderboard_window(text,timestamptz,int)       to authenticated;
grant select on public.lb_xp, public.lb_quests, public.lb_study_time, public.lb_location_time to authenticated;
revoke all  on public.lb_xp, public.lb_quests, public.lb_study_time, public.lb_location_time from anon;

-- =====================================================================
-- SEED (coordinates approximate: VERIFY on the map before launch)
-- =====================================================================
insert into public.spots (slug, name, category, building, geom, radius_m, has_power, has_wifi) values
 ('irving-k-barber', 'Irving K. Barber Learning Centre', 'library', 'IKBLC', 'SRID=4326;POINT(-123.2525 49.2677)', 50, true, true),
 ('koerner-library', 'Koerner Library',                  'library', 'Koerner', 'SRID=4326;POINT(-123.2552 49.2666)', 50, true, true),
 ('ams-nest',        'AMS Student Nest',                 'lounge',  'Nest',    'SRID=4326;POINT(-123.2490 49.2665)', 60, true, true),
 ('woodward-library','Woodward Library',                 'library', 'Woodward','SRID=4326;POINT(-123.2467 49.2644)', 50, true, true)
on conflict do nothing;

insert into public.badges (slug, name, description, rarity) values
 ('first-steps', 'First Steps', 'Complete your first check-in', 'common'),
 ('week-warrior','Week Warrior','7-day streak', 'rare'),
 ('library-hopper','Library Hopper','Check in at 5 different spots', 'rare')
on conflict do nothing;

insert into public.quests (slug, title, kind, requirement, xp_reward) values
 ('daily-focus-60',  'Focus for 60 minutes', 'daily',    '{"metric":"focus_minutes","target":60}', 40),
 ('discover-5',      'Discover 5 spots',     'standard', '{"metric":"distinct_spots","target":5}', 150),
 ('week-streak',     '7-day streak',         'standard', '{"metric":"streak_days","target":7}',    200)
on conflict do nothing;
