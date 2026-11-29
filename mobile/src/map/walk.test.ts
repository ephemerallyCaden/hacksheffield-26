import { describe, expect, it } from "vitest";
import { DemoTrack } from "../../../contracts/track";
import walk from "../../../fixtures/tracks/demo-walk.json";
import { simulateWalk, type Clock } from "./walk";

const track = DemoTrack.parse(walk);

describe("Simulate walk (#45, for #16)", () => {
  it("yields the track's positions on the injected clock's schedule and logs \"simulated position\" once per position", async () => {
    const start = 5_000;
    let now = start;
    const clock: Clock = { now: () => now, sleep: async (ms) => void (now += ms) };
    const lines: string[] = [];
    const seen: { at: number; lat: number; lng: number }[] = [];
    for await (const position of simulateWalk(track, clock, (line) => lines.push(line))) {
      seen.push({ at: now - start, lat: position.lat, lng: position.lng });
    }
    expect(seen).toEqual(track.map(({ offsetMs, lat, lng }) => ({ at: offsetMs, lat, lng })));
    expect(lines).toHaveLength(track.length);
    for (const line of lines) expect(line).toContain("simulated position");
  });
});
