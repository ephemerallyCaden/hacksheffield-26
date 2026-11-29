import { readFileSync } from "node:fs";
import path from "node:path";
import { cellToLatLng, gridDisk, gridDistance } from "h3-js";
import { describe, expect, test } from "vitest";
import { HexInfoSample } from "../../../../contracts/hex-info";
import { MapLayers } from "../../../../contracts/map-layers";
import * as route from "@/app/api/map/route";
import { handleGetMap } from "@/server/map";

const DEMO_ENV = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000" };
const OPTIONS = { env: DEMO_ENV, root: process.cwd() };

const SAMPLE = HexInfoSample.parse(
  JSON.parse(readFileSync(path.join(process.cwd(), "fixtures/rarity/sample.v1.json"), "utf8")),
);
const GEMS = SAMPLE.filter((hex) => hex.gem).map((hex) => hex.h3);
const DEAD_ZONES = SAMPLE.filter((hex) => hex.deadZoneHint).map((hex) => hex.h3);

const centres = SAMPLE.map((hex) => cellToLatLng(hex.h3));
const PAD = 0.002;
const DEMO_BBOX = {
  w: Math.min(...centres.map(([, lng]) => lng)) - PAD,
  s: Math.min(...centres.map(([lat]) => lat)) - PAD,
  e: Math.max(...centres.map(([, lng]) => lng)) + PAD,
  n: Math.max(...centres.map(([lat]) => lat)) + PAD,
};

function mapUrl(bbox: string | null): string {
  const base = "http://127.0.0.1:3000/api/map";
  return bbox === null ? base : `${base}?bbox=${bbox}`;
}

const DEMO_URL = mapUrl([DEMO_BBOX.w, DEMO_BBOX.s, DEMO_BBOX.e, DEMO_BBOX.n].join(","));

function inside(cell: string): boolean {
  const [lat, lng] = cellToLatLng(cell);
  return lng >= DEMO_BBOX.w && lng <= DEMO_BBOX.e && lat >= DEMO_BBOX.s && lat <= DEMO_BBOX.n;
}

describe("GET /api/map", () => {
  test("Given a bbox covering the demo area, GET /api/map?bbox=w,s,e,n returns a MapLayers with the hint hexes and dead-zone hexes inside it", async () => {
    const res = await handleGetMap(new Request(DEMO_URL), OPTIONS);
    expect(res.status).toBe(200);
    const layers = MapLayers.parse(await res.json());

    expect(layers.hints.length).toBeGreaterThan(0);
    expect(layers.hints.every(inside)).toBe(true);
    for (const gem of GEMS) {
      expect(layers.hints.some((hint) => gridDistance(hint, gem) <= 2)).toBe(true);
    }
    expect(new Set(layers.deadZones)).toEqual(new Set(DEAD_ZONES));
  });

  test("No response contains rarity, items, gem, uniques or a gem's own hex; the hint is an offset disk that never centres on the gem", async () => {
    const res = await handleGetMap(new Request(DEMO_URL), OPTIONS);
    expect(res.status).toBe(200);
    const body = await res.text();

    for (const word of ["rarity", "items", "gem", "uniques"]) {
      expect(body.toLowerCase()).not.toContain(word);
    }
    for (const gem of GEMS) expect(body).not.toContain(gem);

    const layers = MapLayers.parse(JSON.parse(body));
    const hints = new Set(layers.hints);
    for (const gem of GEMS) {
      const holeAtGem = gridDisk(gem, 1)
        .filter((cell) => cell !== gem)
        .filter((centre) => gridDisk(centre, 1).every((cell) => cell === gem || hints.has(cell)));
      expect(holeAtGem, `a hint disk with a hole at ${gem}`).toEqual([]);
      const near = layers.hints.filter((hint) => gridDistance(hint, gem) <= 4);
      expect(near.length).toBeGreaterThan(0);
      for (const k of [1, 2, 3, 4]) {
        const centredOnGem = gridDisk(gem, k).filter((cell) => cell !== gem);
        const isCentredDisk = centredOnGem.every((cell) => hints.has(cell)) && near.every((cell) => gridDistance(cell, gem) <= k);
        expect(isCentredDisk).toBe(false);
      }
    }
  });

  test("A gem's hint cells are the same whatever bbox they are read through, so a small bbox can't single out a gem", async () => {
    const EPS = 1e-6;
    const around = (cells: string[], pad: number) => {
      const points = cells.map((cell) => cellToLatLng(cell));
      return {
        w: Math.min(...points.map(([, lng]) => lng)) - pad,
        s: Math.min(...points.map(([lat]) => lat)) - pad,
        e: Math.max(...points.map(([, lng]) => lng)) + pad,
        n: Math.max(...points.map(([lat]) => lat)) + pad,
      };
    };
    const fetchHints = async (box: { w: number; s: number; e: number; n: number }) => {
      const res = await handleGetMap(new Request(mapUrl([box.w, box.s, box.e, box.n].join(","))), OPTIONS);
      expect(res.status).toBe(200);
      return MapLayers.parse(await res.json()).hints;
    };
    const within = (cell: string, box: { w: number; s: number; e: number; n: number }) => {
      const [lat, lng] = cellToLatLng(cell);
      return lng >= box.w && lng <= box.e && lat >= box.s && lat <= box.n;
    };

    for (const gem of GEMS) {
      const wide = await fetchHints(around([gem], 0.02));
      for (const neighbour of gridDisk(gem, 1).filter((cell) => cell !== gem)) {
        const tiny = around([gem, neighbour], EPS);
        const seen = await fetchHints(tiny);
        expect(new Set(seen), `${gem} via ${neighbour}`).toEqual(new Set(wide.filter((cell) => within(cell, tiny))));
      }
    }
  });

  test("A missing or malformed bbox, or one more than 5 km across, returns 400", async () => {
    const missing = await route.GET(new Request(mapUrl(null)));
    expect(missing.status).toBe(400);

    for (const bad of ["abc", "-1.47,53.37,-1.46", "-1.47,53.37,-1.46,north"]) {
      const res = await route.GET(new Request(mapUrl(bad)));
      expect(res.status, bad).toBe(400);
    }

    const tooWide = await route.GET(new Request(mapUrl("-1.53,53.37,-1.44,53.39")));
    expect(tooWide.status).toBe(400);
  });
});
