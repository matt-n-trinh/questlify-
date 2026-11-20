"""Merge research/study-spots.json + research/businesses.json into web/src/data/places.json."""
import json, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
s = json.load(open(f"{root}/research/study-spots.json"))
b = json.load(open(f"{root}/research/businesses.json"))
# [latMax, lngMin, latMin, lngMax] rectangles from research notes
ZONES = [("north",49.2730,-123.2680,49.2690,-123.2420),("central",49.2690,-123.2570,49.2635,-123.2490),
         ("east",49.2690,-123.2490,49.2625,-123.2420),("west",49.2690,-123.2670,49.2540,-123.2570),
         ("south",49.2635,-123.2570,49.2575,-123.2300),("far-south",49.2575,-123.2570,49.2440,-123.2300)]
def zone_of(lat,lng):
    for z,la1,lo1,la2,lo2 in ZONES:
        if la2<=lat<=la1 and lo1<=lng<=lo2: return z
    return "south" if lat < 49.2635 else "central"
out=[]
for x in s:
    kind = "landmark" if x.get("landmark") else "study"
    out.append({"id":x["id"],"kind":kind,"name":x["name"],"category":x["category"],"building":x.get("building"),
        "buildingCode":x.get("buildingCode"),"floor":x.get("floor"),"lat":x["lat"],"lng":x["lng"],
        "zone":zone_of(x["lat"],x["lng"]),"rarity":x.get("rarity","common"),"description":x.get("vibe",""),
        "hours":(x.get("hours") or {}).get("note") if isinstance(x.get("hours"),dict) else x.get("hours"),
        "noiseLevel":x.get("noiseLevel"),"outlets":x.get("outlets"),"seating":x.get("seating"),"wifi":x.get("wifi"),
        "groupRooms":x.get("groupRooms"),"bookable":x.get("bookable"),"food":x.get("food"),"accessible":x.get("accessible"),
        "tags":x.get("tags",[]),"coordsConfidence":x.get("coordsConfidence","medium"),"sources":x.get("sources",[])})
for x in b:
    out.append({"id":"biz-"+x["id"],"kind":"food" if x["type"] in("cafe","pub","restaurant") else "shop",
        "name":x["name"],"category":x["type"],"building":x.get("building"),"floor":x.get("floor"),
        "lat":x["lat"],"lng":x["lng"],"zone":zone_of(x["lat"],x["lng"]),"rarity":"common",
        "description":", ".join(filter(None,[x.get("cuisine"),x.get("area")])) or x["type"],
        "hours":x.get("hours"),"priceLevel":x.get("priceLevel"),"cuisine":x.get("cuisine"),
        "acceptsMealPlan":x.get("acceptsMealPlan"),"studyFriendly":x.get("studyFriendly"),
        "website":x.get("website"),"tags":x.get("tags",[]),"coordsConfidence":x.get("coordsConfidence","low"),
        "sources":x.get("sources",[])})
ids=[p["id"] for p in out]; assert len(ids)==len(set(ids)), "duplicate ids"
json.dump(out, open(f"{root}/web/src/data/places.json","w"), indent=1, ensure_ascii=False)
from collections import Counter
print(len(out), Counter(p["kind"] for p in out), Counter(p["zone"] for p in out))
