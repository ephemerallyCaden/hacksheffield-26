// `npm run map:seed` (#396): writes mobile/assets/map/explored-seed.json, the hexes a fresh install starts with revealed;
// design/map/README.md says what it holds. Run it from the project root. The hint and dead-zone hexes are the ones the
// server (src/server/map.ts, in demo mode) gives the phone for DEMO_BOUNDS, imported through Node's type stripping.
import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { cellToParent, gridDisk, latLngToCell, uncompactCells } from "h3-js";
import { readJson } from "../creatures/style.mjs";

/** The share of the city's res-9 cells the seed reveals. */
const SHARE = 0.22;
/** Where the neighbourhoods grow from, a ring at a time. */
const PLACES = [
  { name: "the University (St George's)", lat: 53.3806, lng: -1.4807 },
  { name: "the city centre", lat: 53.3801, lng: -1.4701 },
  { name: "Division Street", lat: 53.3796, lng: -1.4791 },
  { name: "Kelham Island", lat: 53.3893, lng: -1.4727 },
  { name: "Broomhill", lat: 53.3811, lng: -1.4993 },
  { name: "Ecclesall Road", lat: 53.3712, lng: -1.4885 },
  { name: "Crookes", lat: 53.3853, lng: -1.5082 },
  { name: "Walkley", lat: 53.3926, lng: -1.5006 },
  { name: "Hillsborough", lat: 53.4073, lng: -1.5014 },
  { name: "Neepsend", lat: 53.3927, lng: -1.4747 },
  { name: "Sharrow", lat: 53.3672, lng: -1.4888 },
  { name: "Nether Edge", lat: 53.3597, lng: -1.4875 },
  { name: "Hunters Bar", lat: 53.3686, lng: -1.5018 },
  { name: "Endcliffe Park", lat: 53.3684, lng: -1.5085 },
  { name: "the Botanical Gardens", lat: 53.372, lng: -1.498 },
  { name: "Park Hill", lat: 53.38, lng: -1.4582 },
  { name: "Heeley", lat: 53.3594, lng: -1.4638 },
];
const FILES = {
  city: "fixtures/city/sheffield.v1.json",
  walk: "fixtures/tracks/cathedral-walk.json",
  board: "mobile/assets/map/demo-board.json",
  out: "mobile/assets/map/explored-seed.json",
};

// Node resolves neither tsconfig's `@/` alias (https://nodejs.org/api/typescript.html#paths-aliases) nor the
// extensionless imports the app and the server use (https://nodejs.org/api/esm.html#mandatory-file-extensions).
const src = pathToFileURL(path.resolve("src") + path.sep).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    const aliased = specifier.startsWith("@/") ? new URL(specifier.slice(2), src).href : specifier;
    const typescript = context.parentURL?.endsWith(".ts") && /^(\.|file:)/.test(aliased) && !path.extname(aliased);
    return nextResolve(typescript ? `${aliased}.ts` : aliased, context);
  },
});
const { handleGetMap } = await import(pathToFileURL(path.resolve("src/server/map.ts")).href);
const { DEMO_BOUNDS } = await import(pathToFileURL(path.resolve("mobile/src/map/board.ts")).href);
const { DISTRICT_RESOLUTION } = await import(pathToFileURL(path.resolve("mobile/src/map/districts.ts")).href);
const { HEX_RESOLUTION } = await import(pathToFileURL(path.resolve("mobile/src/map/reveal.ts")).href);

const sheffield = readJson(FILES.city);
const city = new Set(uncompactCells(sheffield.cells, HEX_RESOLUTION));
const board = readJson(FILES.board).hexes.map((hex) => hex.h3);
/** The walk's hexes after the Diamond, where it starts (#492): left fogged, so the walk reveals them. */
const walk = [...new Set(readJson(FILES.walk).map(({ lat, lng }) => latLngToCell(lat, lng, HEX_RESOLUTION)))].slice(1);

const request = new Request(`http://127.0.0.1:3000/api/map?bbox=${DEMO_BOUNDS.join(",")}`);
const env = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000" };
const { hints, deadZones } = await (await handleGetMap(request, { env, root: process.cwd() })).json();
const unexplored = new Set([...walk, ...hints, ...deadZones]);
const open = (cell) => city.has(cell) && !unexplored.has(cell);

/** How many rings from a place's own hex its neighbourhood may start, at the nearest open cell: a gem's hint or a dead zone can cover the hex on a bigger board (#399). */
const NEAREST_RINGS = 3;
const centres = PLACES.map(({ name, lat, lng }) => {
  const own = latLngToCell(lat, lng, HEX_RESOLUTION);
  for (let k = 0; k <= NEAREST_RINGS; k++) {
    const nearest = gridDisk(own, k).filter(open).sort()[0];
    if (nearest) return nearest;
  }
  throw new Error(`${name}'s hex ${own} and the ${NEAREST_RINGS} rings round it are outside Sheffield or on the walk, a hint or a dead zone`);
});
const seed = new Set(board.filter((cell) => !unexplored.has(cell)));
const target = Math.ceil(sheffield.total * SHARE);
const reached = new Set(centres);
for (let ring = [...reached]; seed.size < target; ) {
  if (ring.length === 0) throw new Error(`the neighbourhoods filled up at ${seed.size} cells, short of ${target}`);
  for (const cell of ring) if (seed.size < target) seed.add(cell);
  ring = [...new Set(ring.flatMap((cell) => gridDisk(cell, 1)))].filter((cell) => open(cell) && !reached.has(cell)).sort();
  for (const cell of ring) reached.add(cell);
}

writeFileSync(FILES.out, `${JSON.stringify([...seed].sort(), null, 2)}\n`);
const districts = new Set([...seed].map((cell) => cellToParent(cell, DISTRICT_RESOLUTION))).size;
const percent = ((seed.size * 100) / sheffield.total).toFixed(1);
console.log(`wrote ${FILES.out}: ${seed.size} cells, ${percent}% of ${sheffield.name}, in ${districts} res-7 districts`);
