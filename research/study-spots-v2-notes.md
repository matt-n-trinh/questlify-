# Study spots v2 - research notes

## Method and limits (read first)
- WebFetch was blocked for all UBC, Ubyssey and Daily Hive hosts in this session (DNS not allowed), so only WebSearch result summaries were available. No page was read in full. Reddit and Google reviews were not reachable at all.
- Because of that, the dataset is smaller and weaker than the 70-100 target. Each record has a `confidence` field: `sourced` (a fetched/searched statement directly supports it), `partial` (building/spot sourced, details like noise or outlets inferred), `inferred` (building is real and from the CSV, but the study-space details are generic and NOT verified).
- Filter `confidence == "inferred"` out of the user-facing app, or show it with a lower trust label, until someone verifies it in person or from the pages below.

## Sources actually used (via search summaries)
UBC Library quiet/silent spaces and bookable spaces pages (services.library.ubc.ca); Woodward group study page; Law Library and Asian Library booking pages; UBC Library hours pages; Learning Commons "hidden study spots"; UBC Learning Spaces informal learning listings (Nest, Henry Angus, FSC MacMillan Bloedel Atrium); UBC Engineering and CS informal study pages; AMS study rooms and Nest hours; Daily Hive and Ubyssey "where to study" posts; Wizeprep; ubcwiki.ca/campus/study; UBC Vancouver Summer Program blog; UBC Housing study blog; Stellar Advisers libraries guide (2026-27).

## Uncertain
- 24-hour access: no verified 24h study space for 2026-27. Older UBC news (2011, 2013) described 24/7 IKB open study during exams; a 2026-27 guide says IKB is about 6am-midnight and the Nest 7am-11pm weekdays (8am-11pm weekends). All `open24h` flags are false. Exam-season extended hours are mentioned but not confirmed per branch.
- Ridington Room / Music, Art & Architecture Library are assigned to IBLC (IKB building) based on search summaries; confirm.
- Xwi7xwa Library is mapped to FNLH (1985 West Mall). Starbucks University Village is mapped to BOOK and Blenz/Perugia to WPRO as the nearest CSV buildings; these exact buildings are unverified.
- Outlet counts, floors, seat comfort and crowd levels are mostly unverified. Nest "quiet lounge" floor is unconfirmed. Hours are sampled from search snippets (Fall 2026 for MAA, Asian, Law) and may be stale.
- Hours for faculty/residence entries are placeholders ("Building hours").

## Access-restricted
- Residence commons (Gage, Vanier, Totem, Marine Drive, Brock Commons, Ponderosa, Exchange): residents-only.
- Allard Law group rooms: Allard students only (UBCcard). Sauder atrium/David Lam, Engineering centres and EDC: primarily faculty/students; FSC after ~6pm may need UBCcard.
- Nest/IKB group rooms need CWL login/booking. Hours/closures: Nest closed Dec 24 - Jan 1.

## Main gaps
- No Reddit/r-UBC crowding or outlet reports (not reachable).
- Many named targets (Music building, ICICS floors, Pharm atrium, CIRS details, Beaty, Hebb/MacLeod specifics, University Village cafes, Wesbrook cafes) lack verified details.
- No dedicated Orchard/Ponderosa public study areas verified; not at 70-100 genuine spots.
