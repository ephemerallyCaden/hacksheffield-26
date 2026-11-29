// The demo board's real streets, from OpenStreetMap (#312): every highway way over the terrain pack's H3 res-9 cells
// (primary down to footways, paths and steps; no sidewalks, crossings or areas), kept only where it runs through a cell
// of the board. Writes fixtures/streets/demo.v1.json, which `npm run map:demo` draws into the fog's street mask, from
// one Overpass API query over the board's bounding box. Run from the repository root:
//   node pipeline/map-streets.mjs [cache.json]   (default data/raw/overpass-streets-<bbox>.json, which keeps the answer)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cellToBoundary, latLngToCell } from "h3-js";

const ROOT = process.cwd();
const PACK = path.join(ROOT, "fixtures/terrain/sample.v1.json");
const OUT = path.join(ROOT, "fixtures/streets/demo.v1.json");
// The cache is named by the board's bbox, so an answer for one area is never reused for another (#399).
const area = () => bbox.map((v) => v.toFixed(4)).join("_");
const OVERPASS = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
const KINDS = ["primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "pedestrian", "footway", "path", "steps"];
// Points kept to 5 decimal places: about a metre, finer than a board pixel.
const round = (value) => Math.round(value * 1e5) / 1e5;

const cells = new Set(JSON.parse(readFileSync(PACK, "utf8")).map((hex) => hex.h3));
const corners = [...cells].flatMap((cell) => cellToBoundary(cell));
const bbox = [Math.min(...corners.map(([lat]) => lat)), Math.min(...corners.map(([, lng]) => lng)), Math.max(...corners.map(([lat]) => lat)), Math.max(...corners.map(([, lng]) => lng))];
const CACHE = path.join(ROOT, process.argv[2] ?? `data/raw/overpass-streets-${area()}.json`);

/** The Overpass answer, read from CACHE once it has been saved there. */
async function overpass() {
  if (existsSync(CACHE)) return JSON.parse(readFileSync(CACHE, "utf8"));
  console.log(`querying Overpass over ${bbox.map((v) => v.toFixed(5)).join(",")}`);
  const query = `[out:json][timeout:60];
way["highway"~"^(${KINDS.join("|")})$"](${bbox.join(",")});
out geom;`;
  const response = await fetch(OVERPASS, {
    method: "POST",
    headers: { "User-Agent": "off-the-grid/1.0 (HackSheffield demo map)" },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(100_000),
  });
  if (!response.ok) throw new Error(`Overpass answered ${response.status}`);
  const text = await response.text();
  mkdirSync(path.dirname(CACHE), { recursive: true });
  writeFileSync(CACHE, text);
  return JSON.parse(text);
}

const { elements } = await overpass();
const ways = [];
for (const { tags = {}, geometry } of elements) {
  const named = Boolean(tags.name);
  if (!geometry || !KINDS.includes(tags.highway) || tags.area === "yes" || ["sidewalk", "crossing"].includes(tags.footway)) continue;
  // Each run of the way through the board's cells, with one point either side so it runs on to the edge.
  const on = geometry.map(({ lat, lon }) => cells.has(latLngToCell(lat, lon, 9)));
  let run = [];
  geometry.forEach(({ lat, lon }, i) => {
    if (on[i] || on[i - 1] || on[i + 1]) run.push([round(lat), round(lon)]);
    else if (run.length) (run.length > 1 && ways.push({ kind: tags.highway, named, points: run }), (run = []));
  });
  if (run.length > 1) ways.push({ kind: tags.highway, named, points: run });
}
const queried = existsSync(CACHE) ? new Date(JSON.parse(readFileSync(CACHE, "utf8")).osm3s?.timestamp_osm_base ?? Date.now()).toISOString().slice(0, 10) : "";
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify({ source: "© OpenStreetMap contributors, ODbL", queried, ways })}\n`);
const counts = Object.fromEntries(KINDS.map((kind) => [kind, ways.filter((way) => way.kind === kind).length]));
console.log(`wrote ${path.relative(ROOT, OUT)}: ${ways.length} ways`, counts);
