"""Derive each demo hex's terrain from open data (#100). Human-run; nothing here runs in the gate.

    python pipeline/terrain.py [--bbox S,W,N,E] [--refresh]

Hexes: the demo board from design/map/DEMO-AREA.md: every H3 res-9 cell overlapping the bbox (default: Weston Park →
the Diamond → Sheffield Cathedral, 21 cells) plus one ring around them (43 cells).
Writes:
  data/terrain.json               every hex (gitignored)
  fixtures/terrain/sample.v1.json the same records, validated by the HexTerrain contract
  data/terrain-preview.png        a quick colour preview for the visual check (gitignored)
Downloads are cached in data/raw/ (gitignored); --refresh re-downloads them.
Rules: design/map/MAP-STYLE.md → "Terrain types → data". Sources and licences: ATTRIBUTION.md.
Install: pip install -r pipeline/requirements-terrain.txt (use a short venv path on Windows).
"""
import argparse
import gzip
import json
import os
import shutil
import sys
from collections import Counter, defaultdict
from pathlib import Path

import duckdb
import h3
import numpy as np
import rasterio
import requests
import shapely
from PIL import Image, ImageDraw
from pyproj import Transformer
from rasterio.windows import from_bounds
from shapely import STRtree
from shapely.geometry import Polygon

os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")  # COG reads over HTTP without directory listings

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
# design/map/DEMO-AREA.md: the bbox (south, west, north, east) and the Diamond, the demo start.
DEMO_BBOX = (53.37967, -1.49498, 53.38516, -1.46667)
DIAMOND = (53.38162, -1.48214)
RES = 9

OVERTURE = "s3://overturemaps-us-west-2/release/2026-11-18.0"
WORLDCOVER = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N51W003_Map.tif"
DEM = "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N53_00_W002_00_DEM/Copernicus_DSM_COG_10_N53_00_W002_00_DEM.tif"
KONTUR = "https://geodata-eu-central-1-kontur-public.s3.eu-central-1.amazonaws.com/kontur_datasets/kontur_population_GB_20231101.gpkg.gz"
OVERPASS = os.environ.get("OVERPASS_URL", "https://overpass-api.de/api/interpreter")

# ESA WorldCover 2021 classes → tile type (MAP-STYLE.md).
WORLDCOVER_TERRAIN = {10: "woodland", 20: "moor", 30: "grass", 40: "field", 50: "town", 60: "moor", 70: "moor",
                      80: "water", 90: "grass", 95: "woodland", 100: "moor"}
WC_BUILT, WC_WATER = 50, 80

# Overture land_use (subtype, class) → tile type. Private gardens and flowerbeds are left out on purpose: they cover
# most residential back gardens and would turn every suburb into grass.
def land_use_group(subtype, cls):
    if cls in ("forest", "wood"):
        return "woodland"
    if subtype in ("park", "recreation", "cemetery", "protected") or (subtype, cls) == ("managed", "grass"):
        return "grass"
    if subtype == "agriculture" or cls == "allotments":
        return "field"
    return None

PATH_CLASSES = {"footway", "path", "steps", "pedestrian", "cycleway", "bridleway", "track"}

# Thresholds (fractions of a hex, metres of path per hex). A res-9 hex is ~105,000 m².
WATER_FRAC = 0.35
BUILT_FRAC = 0.5
LAND_USE_FRAC = 0.35
PATH_METRES = 1500
PATH_MAX_BUILDING_FRAC = 0.12

# OSM landmarks → type, most notable first.
LANDMARK_PRIORITY = ["peak", "viewpoint", "trig", "church", "ruins", "heritage", "memorial"]
MINOR_HISTORIC = {"street_lamp", "milestone", "measurements", "boundary_stone", "police_call_box"}

def landmark_type(tags):
    if tags.get("natural") == "peak":
        return "peak"
    if tags.get("tourism") == "viewpoint":
        return "viewpoint"
    if tags.get("man_made") == "survey_point":
        return "trig"
    if tags.get("amenity") == "place_of_worship":
        return "church"
    h = tags.get("historic")
    if h in ("ruins", "archaeological_site", "castle"):
        return "ruins"
    if h in ("memorial", "monument"):
        return "memorial"
    if h and h not in MINOR_HISTORIC:
        return "heritage"
    return None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bbox", default=",".join(str(v) for v in DEMO_BBOX), help="south,west,north,east")
    ap.add_argument("--refresh", action="store_true")
    args = ap.parse_args()
    s, w, n, e = (float(v) for v in args.bbox.split(","))
    RAW.mkdir(parents=True, exist_ok=True)

    overlapping = h3.h3shape_to_cells_experimental(h3.LatLngPoly([(s, w), (s, e), (n, e), (n, w)]), RES, contain="overlap")
    cells = sorted({cell for o in overlapping for cell in h3.grid_disk(o, 1)})
    cellset = set(cells)
    centre = h3.latlng_to_cell(*DIAMOND, RES)
    boundary = {c: h3.cell_to_boundary(c) for c in cells}
    lats = [p[0] for b in boundary.values() for p in b]
    lngs = [p[1] for b in boundary.values() for p in b]
    bbox = (min(lngs), min(lats), max(lngs), max(lats))
    print(f"{len(overlapping)} cells overlap the bbox, {len(cells)} on the board; data bbox {tuple(round(v, 4) for v in bbox)}")

    to_bng = Transformer.from_crs(4326, 27700, always_xy=True)
    project = lambda g: shapely.transform(g, lambda xy: np.column_stack(to_bng.transform(xy[:, 0], xy[:, 1])))
    hexes = {c: project(Polygon([(p[1], p[0]) for p in boundary[c]])) for c in cells}

    landcover = raster_by_cell(WORLDCOVER, bbox, cellset, "classes")
    elevation = raster_by_cell(DEM, bbox, cellset, "mean")
    land_use = vector_by_cell("base", "land_use", bbox, hexes, project, args.refresh, "area_by_group")
    water = vector_by_cell("base", "water", bbox, hexes, project, args.refresh, "area")
    buildings = vector_by_cell("buildings", "building", bbox, hexes, project, args.refresh, "area")
    paths = vector_by_cell("transportation", "segment", bbox, hexes, project, args.refresh, "path_length")
    landmarks = landmarks_by_cell(bbox, cellset, args.refresh)
    density = density_by_cell(cells, args.refresh)

    records, paths_seen = [], []
    for c in cells:
        area = hexes[c].area
        counts = landcover.get(c, Counter())
        total = sum(counts.values()) or 1
        share = lambda k: counts.get(k, 0) / total
        groups = land_use.get(c, {})
        top_group, top_area = max(groups.items(), key=lambda kv: kv[1], default=(None, 0.0))
        water_frac = water.get(c, 0.0) / area
        building_frac = buildings.get(c, 0.0) / area
        path_m = paths.get(c, 0.0)
        paths_seen.append(path_m)

        if water_frac >= WATER_FRAC or share(WC_WATER) >= WATER_FRAC:
            terrain = "water"
        elif share(WC_BUILT) >= BUILT_FRAC:
            terrain = "path" if path_m >= PATH_METRES and building_frac < PATH_MAX_BUILDING_FRAC else "town"
        elif top_group and top_area / area >= LAND_USE_FRAC:
            terrain = top_group
        elif path_m >= PATH_METRES and building_frac < PATH_MAX_BUILDING_FRAC:
            terrain = "path"
        else:
            modal = counts.most_common(1)[0][0] if counts else 30
            terrain = WORLDCOVER_TERRAIN.get(modal, "grass")

        record = {"h3": c, "terrain": terrain, "elevation": round(elevation.get(c, 0.0), 1),
                  "density": round(density.get(c, 0.0), 3)}
        if c in landmarks:
            record["landmark"] = landmarks[c]
        records.append(record)

    out = ROOT / "data" / "terrain.json"
    out.write_text(json.dumps(records, indent=1) + "\n", encoding="utf-8")
    sample = ROOT / "fixtures" / "terrain" / "sample.v1.json"
    sample.parent.mkdir(parents=True, exist_ok=True)
    sample.write_text(json.dumps(records, indent=1) + "\n", encoding="utf-8")
    preview(records, boundary, centre, ROOT / "data" / "terrain-preview.png")

    print("terrain:", dict(Counter(r["terrain"] for r in records).most_common()))
    print("landmarks:", dict(Counter(r["landmark"] for r in records if "landmark" in r).most_common()))
    elev = [r["elevation"] for r in records]
    print(f"elevation {min(elev)}–{max(elev)} m; path metres per hex p50={np.percentile(paths_seen, 50):.0f} "
          f"p90={np.percentile(paths_seen, 90):.0f} max={max(paths_seen):.0f}")
    print(f"wrote {out.relative_to(ROOT)}, {sample.relative_to(ROOT)} and data/terrain-preview.png")


def raster_by_cell(url, bbox, cellset, mode):
    """Assigns every raster pixel centre in the bbox to its H3 cell: class counts or the mean value per cell."""
    with rasterio.open(f"/vsicurl/{url}") as src:
        b = src.bounds
        if not (b.left <= bbox[0] and b.right >= bbox[2] and b.bottom <= bbox[1] and b.top >= bbox[3]):
            sys.exit(f"{url.rsplit('/', 1)[-1]} doesn't cover the demo bbox; pick the tile for this area")
        win = from_bounds(*bbox, transform=src.transform).round_offsets().round_lengths()
        arr = src.read(1, window=win)
        t = src.window_transform(win)
    acc = defaultdict(Counter) if mode == "classes" else defaultdict(list)
    for row in range(arr.shape[0]):
        lat = t.f + (row + 0.5) * t.e
        for col in range(arr.shape[1]):
            cell = h3.latlng_to_cell(lat, t.c + (col + 0.5) * t.a, RES)
            if cell in cellset:
                v = arr[row, col]
                if mode == "classes":
                    acc[cell][int(v)] += 1
                else:
                    acc[cell].append(float(v))
    return dict(acc) if mode == "classes" else {c: float(np.mean(v)) for c, v in acc.items()}


def bbox_key(bbox):
    """A data bbox's part of a cache file name, so a cache made for one area is never read for another (#399)."""
    return "_".join(f"{v:.4f}" for v in bbox)


def overture(theme, typ, bbox, refresh):
    """Overture features in the bbox as (subtype, class, shapely geometry), cached as parquet in data/raw/."""
    cache = RAW / f"overture-{typ}-{bbox_key(bbox)}.parquet"
    con = duckdb.connect()
    con.execute("INSTALL spatial; LOAD spatial;")
    if refresh or not cache.exists():
        con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
        print(f"downloading Overture {typ} …")
        con.execute(f"""
            COPY (SELECT subtype, class, ST_AsWKB(geometry) AS wkb
                  FROM read_parquet('{OVERTURE}/theme={theme}/type={typ}/*', hive_partitioning=1)
                  WHERE bbox.xmin < {bbox[2]} AND bbox.xmax > {bbox[0]} AND bbox.ymin < {bbox[3]} AND bbox.ymax > {bbox[1]})
            TO '{cache.as_posix()}' (FORMAT parquet)""")
    rows = con.execute(f"SELECT subtype, class, wkb FROM read_parquet('{cache.as_posix()}')").fetchall()
    return [(s, k, shapely.from_wkb(bytes(w))) for s, k, w in rows]


def vector_by_cell(theme, typ, bbox, hexes, project, refresh, mode):
    feats = overture(theme, typ, bbox, refresh)
    if mode == "path_length":
        feats = [f for f in feats if f[0] == "road" and f[1] in PATH_CLASSES]
    elif mode in ("area", "area_by_group"):
        feats = [f for f in feats if f[2].geom_type in ("Polygon", "MultiPolygon")]
    if mode == "area_by_group":
        feats = [(s, land_use_group(s, k), g) for s, k, g in feats]
        feats = [f for f in feats if f[1]]
    geoms = project(np.array([f[2] for f in feats], dtype=object)) if feats else np.array([], dtype=object)
    tree = STRtree(geoms)
    result = {}
    for cell, hx in hexes.items():
        idx = tree.query(hx, predicate="intersects")
        if len(idx) == 0:
            continue
        parts = shapely.intersection(geoms[idx], hx)
        if mode == "path_length":
            result[cell] = float(shapely.length(parts).sum())
        elif mode == "area":
            result[cell] = float(shapely.area(shapely.union_all(parts)))
        else:
            by_group = defaultdict(list)
            for i, part in zip(idx, parts):
                by_group[feats[i][1]].append(part)
            result[cell] = {g: float(shapely.area(shapely.union_all(ps))) for g, ps in by_group.items()}
    return result


def landmarks_by_cell(bbox, cellset, refresh):
    cache = RAW / f"osm-landmarks-{bbox_key(bbox)}.json"
    if refresh or not cache.exists():
        print("downloading OSM landmarks …")
        s, w, n, e = bbox[1], bbox[0], bbox[3], bbox[2]
        q = f"""[out:json][timeout:90];(
          nwr["historic"]({s},{w},{n},{e}); nwr["amenity"="place_of_worship"]({s},{w},{n},{e});
          nwr["tourism"="viewpoint"]({s},{w},{n},{e}); nwr["natural"="peak"]({s},{w},{n},{e});
          nwr["man_made"="survey_point"]({s},{w},{n},{e}););out center tags;"""
        r = requests.post(OVERPASS, data={"data": q}, timeout=180, headers={"User-Agent": "hackathon-terrain-pipeline"})
        r.raise_for_status()
        cache.write_text(r.text, encoding="utf-8")
    best = {}
    for el in json.loads(cache.read_text(encoding="utf-8"))["elements"]:
        kind = landmark_type(el.get("tags", {}))
        lat, lng = (el["lat"], el["lon"]) if "lat" in el else (el.get("center", {}).get("lat"), el.get("center", {}).get("lon"))
        if not kind or lat is None:
            continue
        cell = h3.latlng_to_cell(lat, lng, RES)
        if cell in cellset and (cell not in best or LANDMARK_PRIORITY.index(kind) < LANDMARK_PRIORITY.index(best[cell])):
            best[cell] = kind
    return best


def density_by_cell(cells, refresh):
    """Kontur population of each hex's res-8 parent, scaled 0–1 against the demo area's 95th percentile."""
    gz, gpkg = RAW / "kontur_population_GB.gpkg.gz", RAW / "kontur_population_GB.gpkg"
    if refresh or not gpkg.exists():
        print("downloading Kontur population (GB) …")
        with requests.get(KONTUR, stream=True, timeout=300) as r:
            r.raise_for_status()
            with open(gz, "wb") as f:
                shutil.copyfileobj(r.raw, f)
        with gzip.open(gz, "rb") as fin, open(gpkg, "wb") as fout:
            shutil.copyfileobj(fin, fout)
        gz.unlink()
    parents = {c: h3.cell_to_parent(c, 8) for c in cells}
    con = duckdb.connect()
    con.execute("INSTALL spatial; LOAD spatial;")
    wanted = ",".join(f"'{p}'" for p in set(parents.values()))
    pop = dict(con.execute(f"SELECT h3, population FROM ST_Read('{gpkg.as_posix()}') WHERE h3 IN ({wanted})").fetchall())
    values = [pop.get(p, 0.0) for p in parents.values()]
    top = float(np.percentile(values, 95)) or 1.0
    return {c: min(1.0, pop.get(p, 0.0) / top) for c, p in parents.items()}


COLOURS = {"grass": (128, 140, 74), "field": (196, 160, 82), "woodland": (64, 92, 52), "moor": (176, 128, 128),
           "water": (40, 92, 96), "path": (184, 112, 80), "town": (196, 184, 160)}


def preview(records, boundary, centre, path):
    lats = [p[0] for b in boundary.values() for p in b]
    lngs = [p[1] for b in boundary.values() for p in b]
    k = np.cos(np.radians(np.mean(lats)))
    scale = 1000 / ((max(lngs) - min(lngs)) * k)
    size = (1000 + 20, int((max(lats) - min(lats)) * scale) + 20)
    xy = lambda lat, lng: (10 + (lng - min(lngs)) * k * scale, 10 + (max(lats) - lat) * scale)
    img = Image.new("RGB", size, (245, 238, 220))
    d = ImageDraw.Draw(img)
    for r in records:
        pts = [xy(lat, lng) for lat, lng in boundary[r["h3"]]]
        d.polygon(pts, fill=COLOURS[r["terrain"]], outline=(40, 32, 24))
        if "landmark" in r:
            cx, cy = np.mean([p[0] for p in pts]), np.mean([p[1] for p in pts])
            d.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=(20, 16, 12))
    d.polygon([xy(lat, lng) for lat, lng in boundary[centre]], outline=(250, 210, 60), width=3)
    for i, (name, col) in enumerate(COLOURS.items()):
        d.rectangle([12, 12 + i * 18, 26, 26 + i * 18], fill=col, outline=(40, 32, 24))
        d.text((32, 13 + i * 18), name, fill=(20, 16, 12))
    img.save(path)


if __name__ == "__main__":
    main()
