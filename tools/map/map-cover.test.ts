import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cellToLatLng } from "h3-js";
import { expect, test } from "vitest";

const pipeline = fileURLToPath(new URL("../../pipeline/map-cover.mjs", import.meta.url));
const h3 = "8919420c973ffff";
const [lat, lon] = cellToLatLng(h3);
const a = { lat: lat - 0.01, lon: lon - 0.01 };
const b = { lat: lat - 0.01, lon: lon + 0.01 };
const c = { lat: lat + 0.01, lon: lon + 0.01 };
const d = { lat: lat + 0.01, lon: lon - 0.01 };
const outer = (...geometry: (typeof a)[]) => ({ type: "way", role: "outer", geometry });

test("map cover counts split and reversed outer ways, and ignores an unclosed relation (#317)", () => {
  const dir = mkdtempSync(join(tmpdir(), "map-cover-test-"));
  try {
    mkdirSync(join(dir, "fixtures/terrain"), { recursive: true });
    writeFileSync(join(dir, "fixtures/terrain/sample.v1.json"), JSON.stringify([{ h3 }]));
    writeFileSync(join(dir, "overpass.json"), JSON.stringify({ elements: [
      { type: "relation", tags: { leisure: "park" }, members: [outer(a, b), outer(d, c), outer(d, a), outer(b, c)] },
      { type: "relation", tags: { natural: "wood" }, members: [outer(a, b, c), outer(c, d)] },
      { type: "way", tags: { building: "yes" }, geometry: [a, b, c, d, a] },
    ] }));

    execFileSync(process.execPath, [pipeline, "overpass.json"], { cwd: dir });

    const cover = JSON.parse(readFileSync(join(dir, "fixtures/cover/demo.v1.json"), "utf8"));
    expect(cover).toEqual([{ h3, buildings: 1, green: 1, trees: 0, paved: 0, streets: 0 }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
