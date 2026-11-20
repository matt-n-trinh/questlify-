# UBC Event Sources for the Quest App: Research Notes

Date of research: 2026-11-20

## Method and limits

- Direct network fetches to `events.ubc.ca`, `libcal.library.ubc.ca` and `developers.facebook.com` failed with DNS resolution errors (`getaddrinfo ENOTFOUND`) in this session. Those hosts must be allowed in the session network settings before the feed format can be checked directly.
- All findings below come from WebSearch result snippets and cached search summaries, not from reading the live feeds. Each item is labelled **[Verified in search snippet]**, **[Unverified]** or **[Guess]**.
- Search snippets confirm that URLs exist in search results. They do not confirm that the URLs are current or that the fields listed are complete.

## 1. UBC Events calendar (events.ubc.ca)

- **[Verified in search snippet]** Calendar iCal export is live as a query parameter on listing pages:
  - `https://events.ubc.ca/events/?ical=1` (list)
  - `https://events.ubc.ca/events/week/?ical=1` (week view)
- **[Verified in search snippet]** Per-event ICS files use the form `https://events.ubc.ca/event/<slug>/?ical=1` (also seen as `webcal://` links).
- **[Verified in search snippet]** The UBC Events blog and the `events.ubc.ca/resources/webdev/` page say the site offers a REST API and RSS feeds for other sites and apps. Contact: info.events@ubc.ca. The exact API base URL was not found.
- **[Unverified]** An RSS URL appeared in an older UBC CMS support page: `services.calendar.events.ubc.ca/cgi-bin/rssCache.pl?days=14`. Treat it as probably stale until tested.
- **[Unverified]** Fields. The ICS standard gives SUMMARY, DTSTART/DTEND, LOCATION, DESCRIPTION, URL, UID, and sometimes CATEGORIES and GEO. Whether UBC populates GEO or structured building fields is unknown until the feed is fetched.
- **[Unverified]** Terms of use. Not read. Ask info.events@ubc.ca for written permission before a commercial or public redistribution. Storing event links and dates for a student app is probably fine, but confirm.
- Category/audience filters are visible in search URLs (e.g. `/events/category/audience-all-students/`), which suggests tag-based filtering is possible on the iCal endpoint. **[Guess]** that `?ical=1` combines with these paths.

## 2. AMS (Alma Mater Society) clubs and events

- **[Verified in search snippet]** AMS events calendar exists at `https://www.ams.ubc.ca/events/month/` and tagged views such as `https://www.ams.ubc.ca/events/tag/ubc-vancouver/2026-04/`. Cached copies were from 2023 and 2026, so the live state is unknown.
- **[Verified in search snippet]** AMS CampusBase (`https://amscampusbase.ubc.ca`) lists all 350+ clubs and has its own events section. Club signup is at `https://amscampusbase.ubc.ca/AMSEvents/club_signup`.
- **[Unverified]** No public ICS or JSON feed was found for AMS events or CampusBase. CampusBase is likely a login-gated or JS app. Check its network calls before assuming an API exists.
- Contact addresses conflict across sources: `clubs@ams.ubc.ca` and `clubsadmin@ams.ubc.ca`. Confirm before using either.
- Club Days run each September and January.
- **[Unverified]** Campus Life, Thrive, Imagine Day, Jump Start and UBC Rec feeds were searched. None returned a confirmed machine-readable feed. Imagine Day and Jump Start are run through `students.ubc.ca/new-to-ubc` and `orientations.students.ubc.ca`, which publish HTML schedules.
- **Thunderbirds (athletics):** **[Verified in search snippet]** `https://thunderbirdarena.ubc.ca/events/list/?ical=1` returns a VCALENDAR for events at Thunderbird Arena only, not away games. **[Unverified]** `gothunderbirds.ca` has a "Full Event Calendar" that may or may not export ICS; check the page.

## 3. Instagram (club posts)

- **[Verified in search snippet]** Instagram Basic Display API retired on 2024-12-04. Meta's replacements are:
  - Instagram API with Facebook Login (graph.facebook.com; requires a linked Facebook Page)
  - Instagram API with Instagram Login (graph.instagram.com; no Facebook Page required)
  Source: Meta blog post 2024-09-04 `https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api`.
- **[Verified in search snippet]** Meta's API requires the account to be an Instagram professional (business or creator) account. Club accounts often are not, and some are personal accounts.
- **[Verified in search snippet]** Reading public posts from accounts you do not manage needs Advanced Access, which requires App Review and Business Verification. Standard Access may suffice if the app only serves accounts you own or manage. Consumer apps can be rejected as a "restricted use case."
- **[Unverified]** The exact App Review requirements for "Instagram Public Content Access" and "Business Discovery" were not read. Sources conflict on whether personal accounts are allowed under the new Instagram Login API.
- **Conclusion:** Pulling club posts automatically is not realistic for an MVP. It needs a business verification, app review, and each club's consent to connect its account. Scraping Instagram violates its terms.

Realistic options, in order of effort:

1. Manual admin entry. An admin adds events from club posts. Fastest for MVP.
2. Club self-submission form in the app (Supabase table plus a simple form). Clubs or AMS admins submit title, time, building, and link. Admin approves. Recommended.
3. Link-out. Store the Instagram post URL as the event's source, do not copy content.
4. Luma or Eventbrite. Clubs that already use these platforms can be linked or imported (see below).

## 4. Other sources

- **UBC Library LibCal:** **[Verified in search snippet]** Individual event ICS files exist at `https://libcal.library.ubc.ca/event/ical?id=<n>`. **[Unverified]** No feed-level RSS or ICS subscription URL was found. Polling by ID is not practical. Options: ask the library for a feed, or poll the LibCal calendar page. Ask the library for permission before scraping.
- **UBC Recreation / Thunderbirds:** see section 2.
- **Centre for Student Involvement and Careers / Orientations:** no CSIC events calendar found. Orientation pages at `orientations.students.ubc.ca` are older-year HTML schedules. Treat as manual entry.
- **Thrive (wellbeing):** a Thrive events calendar exists, but the snippet had no year. Check before relying on it.
- **Luma / Eventbrite:** **[Unverified]** No UBC-hosted Luma or Eventbrite event listings were confirmed. Eventbrite has public UBC pages (`eventbrite.com/d/canada--vancouver/ubc/`), but Eventbrite public search API is restricted, so use manual links. Luma has host APIs for the organiser's own events only.
- **AMS Nest / Block Party:** AMS "18th Annual Block Party" listed in April 2026 snippet. Exact dates not confirmed.

## 5. Recommended MVP ingestion approach

Next.js + Supabase.

1. **Primary feed: UBC Events iCal.** Poll `https://events.ubc.ca/events/?ical=1` (and the week variant if the list truncates) every 6 hours. Parse with an ICS library (e.g. `node-ical`). Upsert into an `events` table keyed by ICS UID plus source. First confirm that the feed actually returns LOCATION and DESCRIPTION, and that the UBC Events contact approves use.
2. **Secondary: manual and club submissions.** A Supabase-backed form for AMS clubs. Admin approval queue. This covers Instagram-only clubs.
3. **Athletics:** poll `thunderbirdarena.ubc.ca/events/list/?ical=1` for venue events. Away games are out of scope until a feed is found.
4. **Library:** manual entry of selected LibCal events, or ask the library for a feed. Do not poll per ID.
5. **Do not** scrape Instagram. Do not scrape AMS or CampusBase without checking their terms.

Polling frequency: 6 hours for UBC Events, daily for athletics, weekly for recurring seasonal events. Use `ETag` / `Last-Modified` where the server sends them. Store the raw ICS payload hash to skip unchanged runs.

Location mapping:
- Parse the LOCATION string against a building table. Columns: `building_code` (e.g. `SUB`, `MCML`, `ICICS`), `name`, `aliases`, `lat`, `lng`, `polygon` (optional).
- Seed from UBC's campus map or OpenStreetMap building footprints (`building=*` with `ref:ubc` or name match). **[Guess]** that UBC campus map data is exportable; verify licence first.
- Match with exact alias first, then fuzzy match on name. Anything unmatched goes to an admin queue. Store `location_raw` on every event so mapping can be redone.
- For GPS check-in, use the building centroid plus a radius (e.g. 60 m for large buildings, 30 m for small). Outdoor events (e.g. Farm, Main Mall) need a manual pin.
- Keep event coordinates in the DB, not in code, so they can be corrected without a deploy.

## 6. Example recurring UBC events (illustrative, not verified)

These are examples only. Dates and locations must be confirmed against the live sources before use. Current date is 2026-11-20, so the September and January events for this academic year have passed.

| # | Event | Typical month | Typical location (guess) | Notes |
|---|---|---|---|---|
| 1 | Imagine Day / Imagine UBC | Late August or early September | Main Mall, Student Union Building (SUB) | Orientation; first day of classes replacement |
| 2 | AMS Clubs Days | September and January | AMS Student Nest, SUB | Week-long club showcase |
| 3 | Jump Start | Early September | Various campus locations | Pre-orientation for first-years |
| 4 | AMS Block Party | Spring (Apr?) | Main Mall or AMS Nest | Ticketed concert |
| 5 | UBC Farm Saturday Market | Summer to autumn, Saturdays | UBC Farm | Seasonal, weather dependent |
| 6 | Wednesday market at UBC Bookstore | Academic term | UBC Bookstore plaza | Listed in 2025 |
| 7 | Exam season late-night library hours | December and April | Irving K. Barber Learning Centre | Quest: study 2+ hours after 10pm |
| 8 | Midterm study jam | October and February | Koerner Library or IKBLC | Recurring student study session |
| 9 | Thunderbird Arena home game | Oct to March | Doug Mitchell Thunderbird Sports Centre | Check athletics calendar |
| 10 | Homecoming pre-party | Autumn | AMS Nest | Listed in AMS results |
| 11 | Thrive wellbeing events | Monthly | Various; Thrive calendar | Year unclear |
| 12 | Employer On-Campus recruiting | Autumn and winter | Student Union Building or career centre | Several per term |
| 13 | Library workshops (LibCal) | Weekly | Koerner or IKBLC | Per-event ICS only |
| 14 | Lunchtime talks / Faculty public lectures | Weekly during term | Various building lecture halls | Good for "attend talk" quests |
| 15 | Campus tree walk / Green Heart walk | Spring and autumn | Pacific Spirit Park or campus | Seen in UBC events listing |

## Open questions to resolve before building

1. Allow `events.ubc.ca`, `libcal.library.ubc.ca` and `developers.facebook.com` in network settings and re-check the feeds' fields.
2. Get written permission from info.events@ubc.ca for use of event data.
3. Confirm AMS contact for club data (clubs@ vs clubsadmin@).
4. Confirm whether CampusBase exposes any API.
5. Confirm building coordinate source and licence.

## Sources (from search results, not all read in full)

- https://events.ubc.ca/?p=65
- https://events.ubc.ca/resources/webdev/
- https://events.ubc.ca/events/?ical=1
- https://events.ubc.ca/events/week/?ical=1
- https://blogs.ubc.ca/ubcevents/about/
- https://www.ams.ubc.ca/events/month/
- https://amscampusbase.ubc.ca
- https://libcal.library.ubc.ca/event/ical?id=3941338
- https://thunderbirdarena.ubc.ca/events/list/?ical=1
- https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api
- https://developers.facebook.com/docs/instagram-platform/app-review
- https://orientations.students.ubc.ca/
- https://learningcommons.ubc.ca/all-things-imagine-day/
