// The City of Sheffield's H3 res-9 cells (#298), for the map's "% explored": its OpenStreetMap administrative boundary
// (the metropolitan borough), from one Overpass API query, filled to res 9 (a cell counts when its centre is inside),
// and written as a compacted H3 set to fixtures/city/sheffield.v1.json, which the app loads. Run from the repository root:
//   node pipeline/city-cells.mjs [cache.json]   (an optional file that keeps the Overpass answer for reruns)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { compactCells, polygonToCells } from "h3-js";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "fixtures/city/sheffield.v1.json");
const OVERPASS = process.env.OVERPASS_URL ?? "https://overpass-api.de/api/interpreter";
const RESOLUTION = 9;
// The City of Sheffield's ONS code (E08000039 since its 2023 boundary change): one relation, unlike its name, which
// towns in the US share.
const QUERY = `[out:json][timeout:120];
relation["boundary"="administrative"]["ref:gss"="E08000039"];
out geom;`;

/** The Overpass answer, read from `cache` (a file path, the first argument) once it has been saved there. */
async function overpass(cache) {
  if (cache && existsSync(cache)) return JSON.parse(readFileSync(cache, "utf8"));
  const response = await fetch(OVERPASS, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "off-the-grid-city-cells/1.0 (HackSheffield; one-off boundary query)" },
    body: new URLSearchParams({ data: QUERY }),
  });
  if (!response.ok) throw new Error(`Overpass answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const text = await response.text();
  if (cache) writeFileSync(cache, text);
  return JSON.parse(text);
}

const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** Joins boundary ways, each a run of [lng, lat] points, end to end into closed rings. */
function rings(ways) {
  const pool = [...ways];
  const out = [];
  while (pool.length) {
    let ring = pool.pop();
    while (!same(ring[0], ring.at(-1))) {
      const end = ring.at(-1);
      const i = pool.findIndex((way) => same(way[0], end) || same(way.at(-1), end));
      if (i < 0) throw new Error(`the boundary doesn't close: no way continues from ${end}`);
      const [next] = pool.splice(i, 1);
      ring = ring.concat((same(next[0], end) ? next : next.reverse()).slice(1));
    }
    out.push(ring);
  }
  return out;
}

const { elements, osm3s } = await overpass(process.argv[2]);
if (elements.length !== 1) throw new Error(`expected one boundary relation, got ${elements.length}`);
const [city] = elements;
const ways = (role) => city.members.filter((m) => m.type === "way" && m.role === role).map((m) => m.geometry.map((p) => [p.lon, p.lat]));
const [outer, inner] = [rings(ways("outer")), rings(ways("inner"))];
console.log(`${city.tags.name}, relation ${city.id}: ${outer.length} outer and ${inner.length} inner rings`);

// Holes are subtracted cell by cell, which is the same centre test as filling the outer ring with them as holes.
const fill = (list) => new Set(list.flatMap((ring) => polygonToCells([ring], RESOLUTION, true)));
const holes = fill(inner);
const cells = [...fill(outer)].filter((cell) => !holes.has(cell));

const pack = {
  name: city.tags.name,
  osmRelation: city.id,
  queried: osm3s.timestamp_osm_base.slice(0, 10),
  total: cells.length,
  cells: compactCells(cells).sort(),
};
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(pack, null, 1)}\n`);
console.log(`${pack.total} res-${RESOLUTION} cells, ${pack.cells.length} compacted; wrote ${path.relative(ROOT, OUT)}`);
