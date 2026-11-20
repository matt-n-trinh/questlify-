# UBC Study Spots Seed Data - Notes

## Methodology
- 45 study spots + 11 landmarks (56 records) in `study-spots.json`. Landmarks carry `"landmark": true` and category `landmark`.
- Web access was limited to WebSearch/WebFetch; only a few pages were retrievable (direct fetches of OSM/Nominatim, UBC maps were blocked). Building identities, floors and vibe notes come from UBC Library quiet/silent-space pages, Learning Commons and Ubyssey/Daily Hive/UBC blog guides, plus general knowledge.
- No r/UBC threads were retrievable; vibe notes draw on UBC/student-media guides.

## Sources
- UBC Library quiet and silent study spaces: https://services.library.ubc.ca/facilities/quiet-silent-study-spaces/
- Library branch pages: https://library.ubc.ca/ (branches-libraries/*)
- Wikipedia (IKB, Nitobe, MOA, Wreck Beach, etc.), UBC Learning Commons, AMS (ams.ubc.ca), maps.ubc.ca.

## Uncertainty (important)
- Coordinates: only the IKB position (49.2674, -123.2528) was cross-checked against two sources (Wikipedia and Trek.zone). All other coordinates are best-effort estimates, typically within ~50-150 m. They are marked `coordsConfidence: "medium"`; none beyond IKB is truly verified. Before shipping, snap every point to OSM building centroids (Overpass/Nominatim) or maps.ubc.ca, since check-in radius is only 75 m.
- Floors: IKB Level 3 "silent" and Koerner "upper floors" are not confirmed against official floor maps (tagged `verify-floor`).
- Hours: left as "check source"; real hours change per term.
- Outlets, seating, accessibility (mostly `null`), and noise levels are estimates.
- Residence/faculty spots (Totem, Vanier, Brock Commons, Gage, CS, CEME, etc.) may be access-restricted (card/residents only); verify before using as public check-ins.
- Landmark positions (Wreck Beach trail head, Rose Garden, Chan Centre, Main Mall Flagpole, Clock Tower) are the least certain.
- A few IDs are duplicated conceptually between spots and landmarks (Rose Garden, Nitobe, Beaty, Thunderbird, Botanical Garden); landmarks are prefixed `lm-`.

## Suggested fog-of-war zones (rough polygons, [lat, lng])
1. North (MOA, Chan, Rose Garden, Law, Music, Wreck Beach access): (49.2730,-123.2680), (49.2730,-123.2420), (49.2690,-123.2420), (49.2690,-123.2680)
2. West (Nitobe, Asian Centre, Xwi7xwa, Ponderosa, Vanier, Totem): (49.2690,-123.2670), (49.2690,-123.2570), (49.2540,-123.2570), (49.2540,-123.2670)
3. Central (IKB, Koerner, Buchanan, Chem, Nest, Angus): (49.2690,-123.2570), (49.2690,-123.2490), (49.2635,-123.2490), (49.2635,-123.2570)
4. East (Gage, Life, Woodward, Pharm Sci): (49.2690,-123.2490), (49.2690,-123.2420), (49.2625,-123.2420), (49.2625,-123.2490)
5. South / Sciences (CS, LSC, Forestry, CEME, CIRS, Beaty, Orchard): (49.2635,-123.2570), (49.2635,-123.2380), (49.2575,-123.2380), (49.2575,-123.2570)
6. Far South (Thunderbird, Botanical Garden, forest edge): (49.2575,-123.2570), (49.2575,-123.2380), (49.2470,-123.2380), (49.2470,-123.2570)

Boundaries overlap slightly; assign each spot by its `zone` field instead of point-in-polygon where they conflict. Refine polygons from OSM campus boundary data.
