begin;
create table public.quest_saves (
  owner uuid primary key default auth.uid() references auth.users on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  progress jsonb not null check (jsonb_typeof(progress)='object' and octet_length(progress::text) < 1500000),
  listed boolean not null default false
);
alter table public.quest_saves enable row level security;
revoke all on public.quest_saves from anon, authenticated;
grant select, insert, update on public.quest_saves to authenticated;
create policy personal_save on public.quest_saves for all to authenticated
  using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);

create table public.quest_reports (
  owner uuid not null references auth.users on delete cascade,
  scope text not null,
  status text not null,
  reported timestamptz not null default now(),
  primary key(owner,scope)
);
create index quest_reports_time on public.quest_reports(reported);
create table public.quest_rewards (
  owner uuid primary key references auth.users on delete cascade,
  paid_on date not null,
  payouts int not null default 0,
  lifetime int not null default 0
);
alter table public.quest_reports enable row level security;
alter table public.quest_rewards enable row level security;
revoke all on public.quest_reports, public.quest_rewards from anon, authenticated;

create function public.quest_report(location_key text, answer text)
returns int language plpgsql security definer set search_path = '' as $$
declare
  student uuid := auth.uid();
  today date := (now() at time zone 'America/Vancouver')::date;
  earned int;
begin
  if student is null or location_key is null or answer is null or
    location_key !~ '^[A-Za-z0-9_ .:&/()-]{1,120}$' or
    answer not in ('Empty','Studying','In class','Locked','Quiet','Moderate','Busy','Packed','No line','5 min','10 min','15+ min') or
    ((location_key like '%:room:%') <> (answer in ('Empty','Studying','In class','Locked')))
    then raise exception 'Invalid report'; end if;
  perform pg_advisory_xact_lock(hashtextextended(student::text,0));
  delete from public.quest_reports where reported < now() - interval '45 minutes';
  if exists(select 1 from public.quest_reports where owner=student and
    (reported > now()- interval '10 seconds' or (scope=location_key and reported > now()-interval '30 minutes')))
    then return -1; end if;
  insert into public.quest_reports(owner,scope,status) values(student,location_key,answer)
    on conflict(owner,scope) do update set status=excluded.status,reported=now();
  insert into public.quest_rewards as q(owner,paid_on,payouts,lifetime) values(student,today,1,1)
    on conflict(owner) do update set paid_on=today,
      payouts=case when q.paid_on=today then q.payouts+1 else 1 end,
      lifetime=q.lifetime+1
    returning payouts into earned;
  if earned > 5 then return 0; end if;
  return 10;
end $$;

create function public.quest_pulse()
returns table(scope text,status text,updated timestamptz,votes bigint)
language sql stable security definer set search_path = '' as $$
  select distinct on (r.scope) r.scope,r.status,max(r.reported),count(*)
  from public.quest_reports r where r.reported > now()-interval '45 minutes'
  group by r.scope,r.status
  order by r.scope,sum(2700-extract(epoch from (now()-r.reported))) desc,max(r.reported) desc
$$;

-- Only return self-reported totals and aliases. Never expose session histories or locations.
create function public.quest_ranks()
returns table(id text, name text, faculty text, "avatarColor" text, xp int, "questsCompleted" int,
  "minutesAtPlaces" int, "studyMinutes" bigint, "placesDiscovered" int, streak int, "isYou" boolean)
language sql stable security definer set search_path = '' as $$
  select md5(s.owner::text), left(s.progress->>'displayName',32), 'Explorer'::text,
    case when s.progress->>'avatarColor' ~ '^#[a-fA-F0-9]{6}$' then s.progress->>'avatarColor' else '#0055b7' end,
    case when s.progress->>'xp' ~ '^\d{1,8}$' then (s.progress->>'xp')::int else 0 end,
    (select count(*)::int from jsonb_object_keys(case when jsonb_typeof(s.progress->'claimedQuests')='object' then s.progress->'claimedQuests' else '{}' end)) +
    (select count(*)::int from jsonb_object_keys(case when jsonb_typeof(s.progress->'claimedEvents')='object' then s.progress->'claimedEvents' else '{}' end)),
    case when s.progress->>'minutesAtPlaces' ~ '^\d{1,8}$' then (s.progress->>'minutesAtPlaces')::int else 0 end,
    coalesce((select sum((x->>'minutes')::int) from jsonb_array_elements(
      case when jsonb_typeof(s.progress->'sessions')='array' then s.progress->'sessions' else '[]' end
    ) x where x->>'minutes' ~ '^\d{1,5}$'),0),
    0,0,s.owner=auth.uid()
  from public.quest_saves s where s.listed and auth.uid() is not null
$$;
revoke all on function public.quest_report(text,text),public.quest_pulse(),public.quest_ranks() from public,anon,authenticated;
grant execute on function public.quest_pulse() to anon,authenticated;
grant execute on function public.quest_report(text,text),public.quest_ranks() to authenticated;
commit;
