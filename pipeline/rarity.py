"""Score how undocumented each demo hex is (#54). Human-run; nothing here runs in the gate.

    python pipeline/rarity.py [--refresh]

Hexes: the demo board from design/map/DEMO-AREA.md, the same 43 cells as pipeline/terrain.py.
Per hex, three documentation signals: Geograph photos (counted through their Wikimedia Commons copies, since
Geograph's own API returns at most 15 photos per query), geotagged English Wikipedia articles, and named OSM
features. Each is log-normalised against its p99 and the three are averaged; rarity is the percentile rank of that
score, reversed, so the most documented hex is 0 and the least documented is 100.
Writes data/hexes.json (gitignored), fixtures/rarity/sample.v1.json (the HexInfoSample fixture) and
data/rarity-preview.png (gitignored). API responses are cached in data/raw/ (gitignored); --refresh re-fetches.
Needs fixtures/terrain/sample.v1.json (pipeline/terrain.py) for elevation and terrain.
Place facts (#73) are hand-written in pipeline/place-facts.json (h3 → up to 3 sourced facts) and copied into the
matching hexes' placeFacts; every source there must be listed in ATTRIBUTION.md.
Install: pip install -r pipeline/requirements-terrain.txt (use a short venv path on Windows).
"""
import argparse
import json
import math
import time
from collections import Counter
from pathlib import Path

import h3
import numpy as np
import requests
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
RES = 9
# design/map/DEMO-AREA.md: the bbox (south, west, north, east), the Diamond and the simulated walk's cells. The walk
# starts two hexes west of Weston Park, at the hidden gem the data finds there (team decision on #54), then follows
# DEMO-AREA.md's route.
DEMO_BBOX = (53.37967, -1.49498, 53.38516, -1.46667)
DIAMOND = (53.38162, -1.48214)
WALK = ["8919420cb03ffff", "8919420cb07ffff", "8919420cbabffff", "8919420cbbbffff", "8919420cba3ffff",
        "8919420cbb7ffff", "8919420c96bffff", "8919420c97bffff", "8919420c973ffff"]

UA = {"User-Agent": "hackathon-rarity-pipeline/0.1 (HackSheffield demo)"}
OVERPASS = "https://overpass-api.de/api/interpreter"

# Tiers by rarity (contracts/tier.ts); the same bands the placeholder sample used.
TIER_BANDS = [(90, "legendary"), (70, "rare"), (40, "uncommon"), (0, "common")]
GEM_MIN_RARITY = 90
GEM_SPACING_M = 1000
# At least this many dead-zone hints, and one per 25 hexes on a bigger board (#399).
DEAD_ZONE_HINTS = 4
# The walk's first hex is its hidden gem, pinned at least this rare (#399).
WALK_GEM = WALK[0]
PINNED_RARITY = 96
# The bbox a run's caches belong to (its --bbox), so no answer for one area is reused for another (#399).
AREA = "_".join(str(v) for v in DEMO_BBOX)

# Named OSM feature → the hex's placeName, most specific first. Streets are left out on purpose: almost every hex
# has one, and "met on Leopold Street" says less than "met at Weston Park".
PLACE_PRIORITY = [
    lambda t: t.get("leisure") in ("park", "garden", "nature_reserve"),
    lambda t: t.get("amenity") == "place_of_worship",
    lambda t: t.get("tourism") in ("museum", "gallery", "attraction", "viewpoint"),
    lambda t: "building" in t and t.get("building") not in ("yes", "house", "residential", "apartments"),
    lambda t: "historic" in t,
    lambda t: "tourism" in t,
    lambda t: "place" in t,
    lambda t: "amenity" in t,
]

# OSM tags → ItemCategory (contracts/item-category.ts): what a player could photograph in the hex.
def item_categories(t):
    cats = []
    if t.get("amenity") == "place_of_worship":
        cats.append("church-chapel")
    if t.get("historic") in ("memorial", "monument"):
        cats.append("plaque" if t.get("memorial") == "plaque" else "statue-monument")
    elif t.get("historic"):
        cats.append("industrial-relic" if t.get("historic") in ("crucible", "machine", "industrial") else "heritage-building")
    if t.get("tourism") == "artwork":
        cats.append("street-art-mural" if t.get("artwork_type") in ("mural", "graffiti") else "public-sculpture-mosaic")
    if t.get("tourism") == "viewpoint":
        cats.append("viewpoint")
    if t.get("shop"):
        cats.append("independent-shopfront")
    if t.get("leisure") in ("park", "garden") or t.get("natural") in ("tree", "wood"):
        cats.append("tree")
    if t.get("natural") == "water" or t.get("waterway") or t.get("amenity") == "fountain":
        cats.append("water")
    if t.get("bridge") == "yes" or t.get("man_made") == "bridge":
        cats.append("bridge")
    if t.get("amenity") in ("bench", "post_box", "waste_basket", "telephone", "bicycle_parking"):
        cats.append("street-furniture")
    if t.get("tourism") == "information" or t.get("information") == "guidepost":
        cats.append("signposts")
    if t.get("amenity") == "piano" or t.get("musical_instrument") == "piano":
        cats.append("street-piano")
    if t.get("building") in ("university", "civic", "public", "commercial", "office", "retail", "church", "cathedral"):
        cats.append("buildings")
    return cats


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bbox", default=",".join(str(v) for v in DEMO_BBOX), help="south,west,north,east (as pipeline/terrain.py's)")
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()
    RAW.mkdir(parents=True, exist_ok=True)
    global AREA
    AREA = args.bbox.replace(",", "_")

    s, w, n, e = (float(v) for v in args.bbox.split(","))
    overlapping = h3.h3shape_to_cells_experimental(h3.LatLngPoly([(s, w), (s, e), (n, e), (n, w)]), RES, contain="overlap")
    cells = sorted({cell for o in overlapping for cell in h3.grid_disk(o, 1)})
    cellset = set(cells)
    terrain = {t["h3"]: t for t in json.loads((ROOT / "fixtures" / "terrain" / "sample.v1.json").read_text(encoding="utf-8"))}
    missing = cellset - terrain.keys()
    if missing:
        raise SystemExit(f"fixtures/terrain/sample.v1.json lacks {len(missing)} board hexes; run pipeline/terrain.py first")
    print(f"{len(cells)} hexes on the demo board")

    geograph = per_hex_geosearch("commons.wikimedia.org", 6, cells, cellset, args.refresh,
                                 keep=lambda title: "geograph.org.uk" in title.lower())
    wikipedia = per_hex_geosearch("en.wikipedia.org", 0, cells, cellset, args.refresh)
    named, place_names, items = osm_named(cellset, args.refresh)

    signals = {"geograph": geograph, "wikipedia": wikipedia, "osm_named": named}
    norm = {}
    for name, counts in signals.items():
        values = [counts.get(c, 0) for c in cells]
        top = np.percentile(values, 99) or 1
        norm[name] = {c: min(1.0, math.log1p(counts.get(c, 0)) / math.log1p(top)) for c in cells}
    documentation = {c: sum(norm[k][c] for k in signals) / len(signals) for c in cells}
    order = sorted(cells, key=lambda c: (documentation[c], c))  # least documented first; hex id breaks ties
    rarity = {c: round(100 * (1 - i / (len(cells) - 1))) for i, c in enumerate(order)}
    # The walk starts at its hidden gem (#54); rarity is a percentile within the run, so a bigger board re-ranks every
    # hex. Pin it, so the demo's gem stays legendary however large the board (#399).
    rarity[WALK_GEM] = max(rarity[WALK_GEM], PINNED_RARITY)

    gems = [WALK_GEM]
    for c in sorted(cells, key=lambda c: -rarity[c]):
        if c == WALK_GEM:
            continue
        if rarity[c] < GEM_MIN_RARITY:
            break
        if terrain[c]["terrain"] != "water" and all(h3.great_circle_distance(h3.cell_to_latlng(c), h3.cell_to_latlng(g), "m") >= GEM_SPACING_M for g in gems):
            gems.append(c)
    # Dead-zone hints are hand-picked (no mast data at this scale): the lowest-lying hexes, the valley floors where
    # signal is worst, off the walk so the demo's own path keeps signal.
    dead_zones = sorted((c for c in cells if c not in WALK), key=lambda c: terrain[c]["elevation"])[:max(DEAD_ZONE_HINTS, round(len(cells) / 25))]

    place_facts = json.loads((ROOT / "pipeline" / "place-facts.json").read_text(encoding="utf-8"))
    off_board = sorted(set(place_facts) - set(cells))
    if off_board:
        raise SystemExit(f"pipeline/place-facts.json has hexes off the board: {off_board}")

    records = []
    for c in cells:
        cats = [k for k, _ in items.get(c, Counter()).most_common(6)]
        for filler in ("buildings", "street-furniture"):
            if len(cats) < 2 and filler not in cats:
                cats.append(filler)
        records.append({
            "h3": c,
            "rarity": rarity[c],
            "tier": next(tier for floor, tier in TIER_BANDS if rarity[c] >= floor),
            "items": cats,
            "placeName": place_names.get(c),
            "gem": c in gems,
            "deadZoneHint": c in dead_zones,
        })
        if c in place_facts:
            records[-1]["placeFacts"] = place_facts[c]["facts"]

    for path in (ROOT / "data" / "hexes.json", ROOT / "fixtures" / "rarity" / "sample.v1.json"):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(records, indent=1) + "\n", encoding="utf-8")
    preview(records, ROOT / "data" / "rarity-preview.png")

    print("tiers:", dict(Counter(r["tier"] for r in records).most_common()))
    print("gems:", [(g, rarity[g], place_names.get(g)) for g in gems], "| on the walk:", [g for g in gems if g in WALK])
    print("dead-zone hints:", dead_zones)
    print("walk rarities:", [(c, rarity[c], place_names.get(c)) for c in WALK])
    print("signals (total):", {k: sum(v.values()) for k, v in signals.items()})
    print("wrote data/hexes.json, fixtures/rarity/sample.v1.json and data/rarity-preview.png")


def polite_get(url, params, attempts=6):
    """One request a second, waiting out a 429 (Wikimedia's API etiquette: honour Retry-After)."""
    for attempt in range(attempts):
        time.sleep(1.0)
        r = requests.get(url, params=params, headers=UA, timeout=60)
        if r.status_code != 429:
            r.raise_for_status()
            return r
        wait = int(r.headers.get("Retry-After", 0)) or 5 * (attempt + 1)
        print(f"  rate-limited, waiting {wait}s")
        time.sleep(wait)
    r.raise_for_status()
    return r


def per_hex_geosearch(host, namespace, cells, cellset, refresh, keep=lambda title: True):
    """Geotagged pages over the board, deduplicated and assigned to hexes by their own coordinates.

    One query per tile of the board's bbox (#399), not one per hex: a tile that fills the 500-result limit splits in
    four, so a 150-hex board takes tens of requests, not hundreds, and stays within Wikimedia's rate limits."""
    cache = RAW / f"geosearch-{host.split('.')[0]}-{namespace}-{AREA}.json"
    if refresh or not cache.exists():
        corners = [p for c in cells for p in h3.cell_to_boundary(c)]
        bbox = (max(p[0] for p in corners), min(p[1] for p in corners), min(p[0] for p in corners), max(p[1] for p in corners))
        print(f"querying {host} geosearch over the board's bbox …")
        pages = {}
        tiles, asked = [bbox], 0
        while tiles:
            top, left, bottom, right = tiles.pop()
            p = {"action": "query", "list": "geosearch", "gsbbox": f"{top}|{left}|{bottom}|{right}", "gslimit": 500,
                 "gsnamespace": namespace, "format": "json"}
            found = polite_get(f"https://{host}/w/api.php", p).json().get("query", {}).get("geosearch", [])
            asked += 1
            if len(found) >= 500:
                mid_lat, mid_lng = (top + bottom) / 2, (left + right) / 2
                tiles += [(top, left, mid_lat, mid_lng), (top, mid_lng, mid_lat, right), (mid_lat, left, bottom, mid_lng), (mid_lat, mid_lng, bottom, right)]
                continue
            for page in found:
                pages[page["pageid"]] = {"title": page["title"], "lat": page["lat"], "lon": page["lon"]}
        print(f"  {asked} requests, {len(pages)} pages")
        cache.write_text(json.dumps(pages), encoding="utf-8")
    counts = Counter()
    for page in json.loads(cache.read_text(encoding="utf-8")).values():
        cell = h3.latlng_to_cell(page["lat"], page["lon"], RES)
        if cell in cellset and keep(page["title"]):
            counts[cell] += 1
    return counts


def osm_named(cellset, refresh):
    """Named OSM features per hex (not streets): counts, the most specific name, and the item categories seen."""
    cache = RAW / f"osm-named-{AREA}.json"
    boundary = [p for c in cellset for p in h3.cell_to_boundary(c)]
    s, w = min(p[0] for p in boundary), min(p[1] for p in boundary)
    n, e = max(p[0] for p in boundary), max(p[1] for p in boundary)
    if refresh or not cache.exists():
        print("querying OSM named features …")
        q = f"""[out:json][timeout:120];(
          nwr["name"][!"highway"][!"route"][!"boundary"][!"railway"]({s},{w},{n},{e});
          nwr["tourism"="artwork"]({s},{w},{n},{e}); nwr["amenity"~"^(bench|post_box|fountain|telephone|piano)$"]({s},{w},{n},{e});
          nwr["natural"="tree"]({s},{w},{n},{e}););out center tags;"""
        r = requests.post(OVERPASS, data={"data": q}, timeout=240, headers=UA)
        r.raise_for_status()
        cache.write_text(r.text, encoding="utf-8")
    counts, names, items = Counter(), {}, {}
    best_rank = {}
    for el in json.loads(cache.read_text(encoding="utf-8"))["elements"]:
        t = el.get("tags", {})
        lat, lng = (el["lat"], el["lon"]) if "lat" in el else (el.get("center", {}).get("lat"), el.get("center", {}).get("lon"))
        if lat is None:
            continue
        cell = h3.latlng_to_cell(lat, lng, RES)
        if cell not in cellset:
            continue
        items.setdefault(cell, Counter()).update(item_categories(t))
        if "name" not in t:
            continue
        counts[cell] += 1
        rank = next((i for i, rule in enumerate(PLACE_PRIORITY) if rule(t)), None)
        if rank is not None and rank < best_rank.get(cell, len(PLACE_PRIORITY)):
            best_rank[cell], names[cell] = rank, t["name"]
    return counts, names, items


TIER_COLOURS = {"common": (200, 200, 200), "uncommon": (80, 140, 220), "rare": (150, 90, 200), "legendary": (240, 170, 40)}


def preview(records, path):
    boundary = {r["h3"]: h3.cell_to_boundary(r["h3"]) for r in records}
    lats = [p[0] for b in boundary.values() for p in b]
    lngs = [p[1] for b in boundary.values() for p in b]
    k = np.cos(np.radians(np.mean(lats)))
    scale = 1000 / ((max(lngs) - min(lngs)) * k)
    xy = lambda lat, lng: (10 + (lng - min(lngs)) * k * scale, 10 + (max(lats) - lat) * scale)
    img = Image.new("RGB", (1020, int((max(lats) - min(lats)) * scale) + 20), (245, 238, 220))
    d = ImageDraw.Draw(img)
    for r in records:
        pts = [xy(lat, lng) for lat, lng in boundary[r["h3"]]]
        d.polygon(pts, fill=TIER_COLOURS[r["tier"]], outline=(40, 32, 24))
        cx, cy = np.mean([p[0] for p in pts]), np.mean([p[1] for p in pts])
        d.text((cx - 8, cy - 6), str(r["rarity"]), fill=(20, 16, 12))
        if r["gem"]:
            d.polygon(pts, outline=(255, 215, 0), width=5)
        if r["deadZoneHint"]:
            d.line([pts[0], pts[3]], fill=(20, 16, 12), width=2)
        if r["h3"] in WALK:
            d.ellipse([cx - 3, cy + 8, cx + 3, cy + 14], fill=(200, 30, 30))
    img.save(path)


if __name__ == "__main__":
    main()
