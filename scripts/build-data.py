"""
Builds the app's data files from research + official UBC open data.

Inputs
  research/ubc-geodata/ubcv_buildings_simple.csv   official UBC buildings (code, name, lat/lng)
  research/ubc-geodata/ubcv_poi.csv                official UBC points of interest (food outlets etc.)
  research/study-spots-v2.json                     researched study spots (pros/cons, building codes)
  research/libcal-rooms.json                       UBC Library bookable rooms (LibCal)
  research/campus.json                             campus outline polygon (UBC boundary + neighbourhoods)

Outputs (web/src/data/)
  places.json   study spots + cafés + food, every point snapped to official coordinates
  rooms.json    bookable library rooms grouped by building
  campus.json   campus outline used for map bounds + outside mask

Run:  python3 -I scripts/build-data.py
"""
import csv
import json
import math
import os
import re
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = f"{ROOT}/research"
OUT = f"{ROOT}/web/src/data"


def dist_m(a, b):
    R_ = 6371000
    la1, lo1, la2, lo2 = map(math.radians, [a[0], a[1], b[0], b[1]])
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R_ * math.asin(math.sqrt(h))


# ---------------- buildings ----------------
buildings = {}
for r in csv.DictReader(open(f"{R}/ubc-geodata/ubcv_buildings_simple.csv", encoding="utf-8-sig")):
    try:
        buildings[r["BLDG_CODE"]] = {"code": r["BLDG_CODE"], "name": r["NAME"], "address": r["PRIMARY_ADDRESS"], "usage": r["BLDG_USAGE"], "status": r["CONSTR_STATUS"], "lat": float(r["LAT"]), "lng": float(r["LONG"])}
    except ValueError:
        pass


with open(f"{OUT}/buildings.json", "w") as out:
    json.dump(list(buildings.values()), out, ensure_ascii=False, separators=(",", ":"))


def nearest_building(lat, lng, max_m=70):
    best = None
    for b in buildings.values():
        d = dist_m((lat, lng), (b["lat"], b["lng"]))
        if d <= max_m and (best is None or d < best[0]):
            best = (d, b)
    return best[1] if best else None


# Friendlier building names than the official registry ones
BUILDING_DISPLAY = {
    "IBLC": "Irving K. Barber Learning Centre",
    "KLIB": "Koerner Library",
    "WLIB": "Woodward Library",
    "NEST": "AMS Student Nest",
    "LIFE": "UBC Life Building",
    "ICCS": "ICICS / Computer Science",
    "FSC": "Forest Sciences Centre",
    "ANGU": "Henry Angus (Sauder)",
    "UCEN": "Koerner University Centre",
}

# ---------------- study spots ----------------
spots_raw = json.load(open(f"{R}/study-spots-v2.json"))
# Cafés are covered by the official food layer; these entries had wrong buildings.
DROP = {"perugia-cafe-wesbrook", "starbucks-university-village", "blenz-wesbrook"}
places = []
for s in spots_raw:
    if s["id"] in DROP or re.search(r"(perugia|starbucks|blenz)", s["name"], re.I):
        continue
    code = s.get("buildingCode") or s.get("nearBuildingCode")
    b = buildings.get(code) if code else None
    lat = s.get("lat") if s.get("lat") else (b["lat"] if b else None)
    lng = s.get("lng") if s.get("lng") else (b["lng"] if b else None)
    if lat is None:
        print("skip (no coords):", s["id"])
        continue
    places.append({
        "id": s["id"],
        "kind": "study",
        "name": s["name"],
        "buildingCode": code,
        "building": BUILDING_DISPLAY.get(code, b["name"] if b else None),
        "floor": s.get("floor"),
        "lat": round(lat, 6),
        "lng": round(lng, 6),
        "type": s.get("type"),
        "summary": s.get("summary", ""),
        "pros": s.get("pros", []),
        "cons": s.get("cons", []),
        "bestFor": s.get("bestFor", []),
        "noise": s.get("noise"),
        "crowd": s.get("crowd"),
        "outlets": s.get("outlets"),
        "wifi": s.get("wifi"),
        "seating": s.get("seating"),
        "bookableRooms": bool(s.get("bookableRooms")),
        "bookingUrl": s.get("bookingUrl"),
        "food": s.get("food"),
        "access": s.get("access", "public"),
        "hours": s.get("hours"),
        "open24h": bool(s.get("open24h")),
        "tags": s.get("tags", []),
        "hiddenGem": bool(s.get("hiddenGem")),
        "confidence": s.get("confidence", "partial"),
        "sources": s.get("sources", []),
    })

# ---------------- food & coffee (official UBC POI) ----------------
GENERIC_HOSTS = {"food.ubc.ca", "www.food.ubc.ca", "ams.ubc.ca", "www.ams.ubc.ca", "ubc.catertrax.com",
                 "www.facebook.com", "facebook.com", "blogs.ubc.ca", "moa.ubc.ca", "sage.ubc.ca", "ubcengineers.ca",
                 "www.ubcsprouts.ca", "www.1menu.ca", "orders.unclefatih.com", "ryuuorder.com"}
BRANDS = [  # (name regex, logo domain)
    (r"starbucks", "starbucks.ca"), (r"tim hortons", "timhortons.ca"), (r"subway", "subway.com"),
    (r"booster juice", "boosterjuice.com"), (r"mcdonald", "mcdonalds.com"), (r"\ba&w\b", "aw.ca"),
    (r"chipotle", "chipotle.ca"), (r"triple o", "tripleos.com"), (r"pita pit", "pitapit.ca"),
    (r"firehouse", "firehousesubs.com"), (r"freshii", "freshii.com"), (r"blenz", "blenz.com"),
    (r"jj bean", "jjbeancoffee.com"), (r"chatime", "chatime.com"), (r"share tea", "sharetea.com.tw"),
    (r"osmow", "osmows.com"), (r"kinton", "kintonramen.com"), (r"browns", "brownscrafthouse.com"),
    (r"loafe", "loafe.ca"), (r"great dane", "greatdanecoffee.com"), (r"bean around", "batwcoffee.com"),
    (r"blue chip", "ams.ubc.ca"), (r"sports illustrated", "sportsillustratedeats.com"),
]
DRINK_RE = re.compile(r"coffee|caf[eé]|starbucks|tim hortons|blenz|jj bean|bean|loafe|perugia|tea|chatime|thirst|booster|juice|bakery|beanery|hero coffee", re.I)
SKIP_RE = re.compile(r"^(tbd|irc snack bar)$", re.I)

pois = list(csv.DictReader(open(f"{R}/ubc-geodata/ubcv_poi.csv", encoding="utf-8-sig")))
seen = set()
for p in pois:
    if p["SERVICE_TYPE"] not in ("cafe", "restaurant"):
        continue
    name = re.sub(r"\s+", " ", p["PLACENAME"]).strip()
    if not name or SKIP_RE.match(name) or (p.get("STATUS") and p["STATUS"] not in ("Current", "UEL", "")):
        continue
    try:
        lat, lng = float(p["LAT"]), float(p["LONG"])
    except ValueError:
        continue
    pid = "food-" + re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    if pid in seen:
        pid += f"-{len(seen)}"
    seen.add(pid)
    url = p.get("URL", "").strip()
    host = urlparse(url).netloc.lower() if url.startswith("http") else ""
    logo = None
    for rx, dom in BRANDS:
        if re.search(rx, name, re.I):
            logo = dom
            break
    if not logo and host and host not in GENERIC_HOSTS:
        logo = host[4:] if host.startswith("www.") else host
    b = nearest_building(lat, lng)
    if not b and -123.2452 <= lng <= -123.2398 and 49.2646 <= lat <= 49.2680:
        b = {"code": "UVIL", "name": "University Village"}
    is_drink = bool(DRINK_RE.search(name)) and not re.search(r"food court|kitchen|grill", name, re.I)
    places.append({
        "id": pid,
        "kind": "cafe" if is_drink else "food",
        "name": name,
        "buildingCode": b["code"] if b else None,
        "building": BUILDING_DISPLAY.get(b["code"], b["name"]) if b else None,
        "floor": None,
        "lat": round(lat, 6),
        "lng": round(lng, 6),
        "summary": "",
        "hours": p.get("HOURS") or None,
        "website": url if url.startswith("http") else None,
        "logoDomain": logo,
        "tags": [],
        "pros": [],
        "cons": [],
        "confidence": "sourced",
        "sources": ["https://github.com/UBCGeodata/ubc-geospatial-opendata"],
    })

ids = [p["id"] for p in places]
assert len(ids) == len(set(ids)), "duplicate ids"

# ---------------- rooms (LibCal) ----------------
LID_BUILDING = {2174: "IBLC", 1811: "IBLC", 1788: "KLIB", 1789: "WLIB", 1821: "KLIB"}
LID_NAME = {2174: "IKB Learning Centre", 1811: "Music, Art & Architecture Library", 1788: "Koerner Library",
            1789: "Woodward Library", 1821: "Research Commons (Koerner)"}
rooms = json.load(open(f"{R}/libcal-rooms.json"))
by_building = {}
for r in rooms:
    code = LID_BUILDING[r["lid"]]
    by_building.setdefault(code, [])
    by_building[code].append({
        "id": r["eid"], "lid": r["lid"], "library": LID_NAME[r["lid"]],
        "name": re.sub(r"\s*[-–]\s*", " · ", r["title"]).strip(),
        "group": r["group"].strip(), "capacity": r["capacity"],
        "photo": r.get("thumbnail"), "bookUrl": f"https://libcal.library.ubc.ca/space/{r['eid']}",
    })
for p in places:
    if p["kind"] == "study" and p.get("buildingCode") in by_building:
        p["bookableRooms"] = True

# ---------------- building entrances (for walking directions) ----------------
uid_to_code = {}
for r in csv.DictReader(open(f"{R}/ubc-geodata/ubcv_buildings_simple.csv", encoding="utf-8-sig")):
    uid_to_code[r["BLDG_UID"]] = r["BLDG_CODE"]
used = {p["buildingCode"] for p in places if p.get("buildingCode")}
entrances = {}
for f in json.load(open(f"{R}/ubc-geodata/ubcv_building_entraces.geojson"))["features"]:
    pr = f["properties"]
    code = uid_to_code.get(pr.get("BLDG_UID"))
    if code not in used or pr.get("STATUS") not in (None, "Current"):
        continue
    lng, lat = f["geometry"]["coordinates"][:2]
    entrances.setdefault(code, []).append({
        "lat": round(lat, 6), "lng": round(lng, 6),
        "main": pr.get("ENTRANCE_TYPE") in ("Primary", "Secondary"),
        "accessible": pr.get("ACCESSIBLE") == 1,
        "card": pr.get("CARD_READER") == 1,
    })
json.dump(entrances, open(f"{OUT}/entrances.json", "w"), separators=(",", ":"))
print("entrances for", len(entrances), "of", len(used), "buildings")

json.dump(places, open(f"{OUT}/places.json", "w"), ensure_ascii=False, separators=(",", ":"))
json.dump(by_building, open(f"{OUT}/rooms.json", "w"), ensure_ascii=False, indent=1)
json.dump(json.load(open(f"{R}/campus.json")), open(f"{OUT}/campus.json", "w"), separators=(",", ":"))

from collections import Counter
print(len(places), Counter(p["kind"] for p in places), "logos:", sum(1 for p in places if p.get("logoDomain")),
      "rooms:", {k: len(v) for k, v in by_building.items()})
