import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { FindRequest } from "./find-request";
import { LocalCatalogue } from "./local-catalogue";
import { Marker } from "./marker";

const FIXTURES_DIR = path.join(import.meta.dirname, "..", "fixtures");
const CATALOGUE_FILE = path.join(import.meta.dirname, "..", "catalogue", "locals.v1.json");

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(FIXTURES_DIR, name), "utf8"));
}

const marker = fixture("marker/detected-cone.v1.json");
const findRequest = fixture("find-request/cone.v1.json");
const catalogue = LocalCatalogue.parse(JSON.parse(readFileSync(CATALOGUE_FILE, "utf8")));

describe("only catalogue species ids cross the API", () => {
  test("contracts/marker.ts drops source: \"tapped\" and the unknown label, and FindRequest.marker accepts only species and family ids", () => {
    expect(Marker.safeParse(marker).success).toBe(true);
    expect(Marker.safeParse({ ...marker, source: "tapped" }).success, 'Marker.source "tapped"').toBe(false);
    expect(Marker.safeParse({ ...marker, label: "unknown" }).success, 'Marker.label "unknown"').toBe(false);

    const ids = catalogue.filter((entry) => entry.kind === "species" || entry.kind === "family").map((entry) => entry.id);
    expect(ids).toContain("traffic-cone");
    expect(ids).toContain("church-chapel");
    for (const id of ids) {
      expect(FindRequest.safeParse({ ...findRequest, marker: id }).success, `FindRequest.marker ${id}`).toBe(true);
    }

    for (const raw of ["unknown", "no-such-local", "traffic cone", "Traffic-Cone", "traffic_cone", "-cone", "cone-"]) {
      const requestResult = FindRequest.safeParse({ ...findRequest, marker: raw });
      expect(requestResult.success, `FindRequest.marker ${JSON.stringify(raw)}`).toBe(false);
      expect([...new Set(requestResult.error?.issues.map((issue) => issue.path.join(".")))]).toEqual(["marker"]);
    }
  });
});
