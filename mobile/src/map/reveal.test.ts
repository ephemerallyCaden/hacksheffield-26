import { readFileSync } from "node:fs";
import path from "node:path";
import { latLngToCell } from "h3-js";
import { describe, expect, test } from "vitest";
import { createRevealer, type KeyValueStore, loadRevealed, saveRevealed } from "./reveal";

const DEMO_WALK = path.join(import.meta.dirname, "..", "..", "..", "fixtures", "tracks", "demo-walk.json");
/** The Diamond's hex, where the demo walk ends (contracts/track.test.ts). */
const DEMO_HEX = "8919420cbb7ffff";

type Position = { offsetMs: number; lat: number; lng: number };
const track: Position[] = JSON.parse(readFileSync(DEMO_WALK, "utf8"));

function memoryStore(data: Map<string, string>): KeyValueStore {
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
  };
}

describe("revealing hexes (#45)", () => {
  test("Given the positions in fixtures/tracks/demo-walk.json, when they're fed to createRevealer() in order, then it reports one \"new hex\" event for each res-9 cell entered for the first time, in order, and the last one is the demo hex", () => {
    const firstEntries: string[] = [];
    for (const { lat, lng } of track) {
      const cell = latLngToCell(lat, lng, 9);
      if (!firstEntries.includes(cell)) firstEntries.push(cell);
    }

    const revealer = createRevealer();
    const events = track.map(({ lat, lng }) => revealer.enter({ lat, lng })).filter((h3) => h3 !== null);

    expect(firstEntries.length).toBeGreaterThan(1);
    expect(events).toEqual(firstEntries);
    expect(events[events.length - 1]).toBe(DEMO_HEX);
  });

  test("Given a cell that's already revealed (from a saved set), re-entering it reports nothing", () => {
    const { lat, lng } = track[0];
    const revealer = createRevealer({ revealed: [latLngToCell(lat, lng, 9)] });

    expect(revealer.enter({ lat, lng })).toBeNull();
  });

  test("The revealed set round-trips through an injected key-value store (save, then load, gives the same cells), so it survives an app restart", async () => {
    const before = createRevealer();
    for (const { lat, lng } of track) before.enter({ lat, lng });
    const cells = before.revealed();
    expect(cells).toContain(DEMO_HEX);

    const disk = new Map<string, string>();
    await saveRevealed(memoryStore(disk), cells);
    expect(disk.size).toBeGreaterThan(0);

    const loaded = await loadRevealed(memoryStore(disk));
    expect([...loaded].sort()).toEqual([...cells].sort());

    const after = createRevealer({ revealed: loaded });
    expect(track.map(({ lat, lng }) => after.enter({ lat, lng })).filter((h3) => h3 !== null)).toEqual([]);
  });
});
