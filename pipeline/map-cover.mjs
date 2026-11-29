// The demo board's ground cover per hex, from OpenStreetMap (#16): the share of each H3 res-9 cell of the terrain pack
// under buildings, green space, trees and paved open space, and its metres of street. Writes fixtures/cover/demo.v1.json
// from one Overpass API query over the board's bounding box. Run from the repository root:
//   node pipeline/map-cover.mjs [cache.json]   (an optional file that keeps the Overpass answer for reruns)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cellToBoundary, latLngToCell } from "h3-js";

const ROOT = process.cwd();
const PACK = path.join(ROOT, "fixtures/terrain/sample.v1.json");
const OUT = path.join(ROOT, "fixtures/cover/demo.v1.json");
const OVERPASS = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
// Sample points this many metres apart, and street pieces at most this long.
const [SPACING, PIECE] = [6, 4];
const METRES_PER_DEGREE = 111_320;

const GREEN = {
  leisure: /^(park|garden|pitch|playground|common|nature_reserve)$/,
  landuse: /^(grass|recreation_ground|cemetery|meadow|village_green|allotments|forest)$/,
  natural: /^(wood|scrub|grassland|heath)$/,
  amenity: /^grave_yard$/,
};
const TREES = { natural: /^wood$/, landuse: /^forest$/ };
const PAVED = { place: /^square$/, amenity: /^parking$/, highway: /^pedestrian$/ };
const STREETS = /^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)$/;

const matches = (tags, rules) => Object.entries(rules).some(([key, pattern]) => pattern.test(tags[key] ?? ""));
const samePoint = (a, b) => a.lat === b.lat && a.lon === b.lon;
const closed = (ring) => ring.length > 3 && samePoint(ring[0], ring.at(-1));

function query([south, west, north, east]) {
  const box = `${south},${west},${north},${east}`;
  return `[out:json][timeout:120];
(
  nwr["building"](${box});
  nwr["leisure"~"^(park|garden|pitch|playground|common|nature_reserve)$"](${box});
  nwr["landuse"~"^(grass|recreation_ground|cemetery|meadow|village_green|allotments|forest)$"](${box});
  nwr["natural"~"^(wood|scrub|grassland|heath)$"](${box});
  nwr["amenity"~"^(grave_yard|parking)$"](${box});
  nwr["place"="square"](${box});
  way["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)$"](${box});
);
out geom;`;
}

/** Closed outer rings of a way or relation, joining member ways end to end as with city boundaries. */
function rings(element) {
  if (element.type === "way") return element.geometry && closed(element.geometry) ? [element.geometry] : [];
  const ways = (element.members ?? [])
    .filter((member) => member.type === "way" && member.role === "outer" && member.geometry?.length > 1)
    .map((member) => member.geometry);
  const complete = ways.filter(closed);
  const open = ways.filter((way) => !samePoint(way[0], way.at(-1)));
  while (open.length) {
    let ring = open.pop();
    while (!samePoint(ring[0], ring.at(-1))) {
      const end = ring.at(-1);
      const index = open.findIndex((way) => samePoint(way[0], end) || samePoint(way.at(-1), end));
      if (index === -1) break;
      const [next] = open.splice(index, 1);
      const oriented = samePoint(next[0], end) ? next : next.toReversed();
      ring = ring.concat(oriented.slice(1));
    }
    if (closed(ring)) complete.push(ring);
  }
  return complete;
}

function inside([x, y], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]];
    if (a.lat > y !== b.lat > y && x < ((b.lon - a.lon) * (y - a.lat)) / (b.lat - a.lat) + a.lon) hit = !hit;
  }
  return hit;
}

const pack = JSON.parse(readFileSync(PACK, "utf8"));
const cells = new Set(pack.map((hex) => hex.h3));
const corners = pack.flatMap((hex) => cellToBoundary(hex.h3));
const bbox = [Math.min(...corners.map(([lat]) => lat)), Math.min(...corners.map(([, lng]) => lng)), Math.max(...corners.map(([lat]) => lat)), Math.max(...corners.map(([, lng]) => lng))];
console.log(`${cells.size} cells; querying Overpass over ${bbox.map((v) => v.toFixed(5)).join(",")}`);

/** The Overpass answer, read from `cache` (a file path, the first argument) once it has been saved there. */
async function overpass(cache) {
  if (cache && existsSync(cache)) return JSON.parse(readFileSync(cache, "utf8"));
  const response = await fetch(OVERPASS, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "off-the-grid-demo-map/1.0 (HackSheffield; one-off demo-area query)" },
    body: new URLSearchParams({ data: query(bbox) }),
  });
  if (!response.ok) throw new Error(`Overpass answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const text = await response.text();
  if (cache) writeFileSync(cache, text);
  return JSON.parse(text);
}
const { elements } = await overpass(process.argv[2]);
console.log(`${elements.length} OSM elements`);

// Areas by kind, each ring with its bounding box.
const areas = { buildings: [], green: [], trees: [], paved: [] };
const streets = [];
for (const element of elements) {
  const tags = element.tags ?? {};
  if (element.type === "way" && STREETS.test(tags.highway ?? "") && tags.area !== "yes") streets.push(element.geometry);
  const kinds = [];
  if (tags.building) kinds.push("buildings");
  if (matches(tags, GREEN)) kinds.push("green");
  if (matches(tags, TREES)) kinds.push("trees");
  if (matches(tags, PAVED) && (tags.highway !== "pedestrian" || tags.area === "yes")) kinds.push("paved");
  for (const ring of kinds.length ? rings(element) : []) {
    const box = [Math.min(...ring.map((p) => p.lon)), Math.min(...ring.map((p) => p.lat)), Math.max(...ring.map((p) => p.lon)), Math.max(...ring.map((p) => p.lat))];
    for (const kind of kinds) areas[kind].push({ ring, box });
  }
}

// A grid of sample points over the bounding box, each counted towards its cell and the kinds of area it lies in.
const [dLat, dLng] = [SPACING / METRES_PER_DEGREE, SPACING / (METRES_PER_DEGREE * Math.cos((bbox[0] * Math.PI) / 180))];
const counts = new Map([...cells].map((cell) => [cell, { points: 0, buildings: 0, green: 0, trees: 0, paved: 0, streets: 0 }]));
for (let lat = bbox[0] + dLat / 2; lat < bbox[2]; lat += dLat) {
  const row = Object.fromEntries(Object.entries(areas).map(([kind, list]) => [kind, list.filter(({ box }) => box[1] <= lat && lat <= box[3])]));
  for (let lng = bbox[1] + dLng / 2; lng < bbox[3]; lng += dLng) {
    const count = counts.get(latLngToCell(lat, lng, 9));
    if (!count) continue;
    count.points++;
    for (const [kind, list] of Object.entries(row)) {
      if (list.some(({ ring, box }) => box[0] <= lng && lng <= box[2] && inside([lng, lat], ring))) count[kind]++;
    }
  }
}
for (const line of streets) {
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const metres = Math.hypot((b.lat - a.lat) * METRES_PER_DEGREE, (b.lon - a.lon) * METRES_PER_DEGREE * Math.cos((a.lat * Math.PI) / 180));
    const pieces = Math.max(1, Math.ceil(metres / PIECE));
    for (let k = 0; k < pieces; k++) {
      const t = (k + 0.5) / pieces;
      const count = counts.get(latLngToCell(a.lat + (b.lat - a.lat) * t, a.lon + (b.lon - a.lon) * t, 9));
      if (count) count.streets += metres / pieces;
    }
  }
}

const share = (n, total) => Number((n / total).toFixed(3));
const cover = [...counts].map(([h3, c]) => ({
  h3,
  buildings: share(c.buildings, c.points),
  green: share(c.green, c.points),
  trees: share(c.trees, c.points),
  paved: share(c.paved, c.points),
  streets: Math.round(c.streets),
}));
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(cover, null, 1)}\n`);
console.log(`wrote ${path.relative(ROOT, OUT)}`);
