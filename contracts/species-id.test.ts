import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { FindRequest } from "./find-request";
import { Marker } from "./marker";

const FIXTURES_DIR = path.join(import.meta.dirname, "..", "fixtures");

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(FIXTURES_DIR, name), "utf8"));
}

const marker = fixture("marker/detected-cone.v1.json");
const findRequest = fixture("find-request/cone.v1.json");

describe("only catalogue species ids cross the API", () => {
  test("Marker.label and FindRequest.marker accept only kebab-case ids (e.g. traffic-cone, or unknown for a tapped marker), and \"traffic cone\" fails validation", () => {
    for (const id of ["traffic-cone", "unknown", "duck", "plant-2"]) {
      expect(Marker.safeParse({ ...marker, label: id }).success, `Marker.label ${id}`).toBe(true);
      expect(FindRequest.safeParse({ ...findRequest, marker: id }).success, `FindRequest.marker ${id}`).toBe(true);
    }
    expect(Marker.safeParse({ ...marker, source: "tapped", label: "unknown" }).success).toBe(true);

    for (const raw of ["traffic cone", "Traffic-Cone", "traffic_cone", "-cone", "cone-", "traffic--cone"]) {
      const markerResult = Marker.safeParse({ ...marker, label: raw });
      expect(markerResult.success, `Marker.label ${JSON.stringify(raw)}`).toBe(false);
      expect(markerResult.error?.issues.map((issue) => issue.path.join("."))).toEqual(["label"]);

      const requestResult = FindRequest.safeParse({ ...findRequest, marker: raw });
      expect(requestResult.success, `FindRequest.marker ${JSON.stringify(raw)}`).toBe(false);
      expect(requestResult.error?.issues.map((issue) => issue.path.join("."))).toEqual(["marker"]);
    }
  });
});
