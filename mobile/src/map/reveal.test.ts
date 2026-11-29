import { describe, expect, it } from "vitest";
import { DemoTrack } from "../../../contracts/track";
import walk from "../../../fixtures/tracks/demo-walk.json";
import { createRevealer, loadRevealed, saveRevealed, type KeyValueStore } from "./reveal";

const track = DemoTrack.parse(walk);
// design/map/DEMO-AREA.md → Simulated walk: Weston Park → woodland → path → the Diamond, the demo table's hex.
const WALK_CELLS = ["8919420cbabffff", "8919420cbbbffff", "8919420cba3ffff", "8919420cbb7ffff"];
const DIAMOND = "8919420cbb7ffff";

/** The injected store, in memory. */
function memoryStore(): KeyValueStore {
  const items = new Map<string, string>();
  return {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
  };
}

describe("revealing a hex the first time the player enters it (#45, for #16)", () => {
  it("reports one new hex for each res-9 cell the demo walk enters for the first time, in order, ending at the Diamond", () => {
    const revealer = createRevealer();
    const found = track.map((position) => revealer.visit(position)).filter((cell) => cell !== null);
    expect(found).toEqual(WALK_CELLS);
    expect(found.at(-1)).toBe(DIAMOND);
    expect(revealer.current).toBe(DIAMOND);
  });

  it("reports nothing when the player re-enters a cell already revealed in a saved set", () => {
    const revealer = createRevealer([WALK_CELLS[0]]);
    expect(revealer.visit(track[0])).toBeNull();
    expect(revealer.visit(track[4])).toBe(WALK_CELLS[1]);
    expect(revealer.visit(track[0])).toBeNull();
    expect(revealer.visit(track[4])).toBeNull();
  });

  it("round-trips the revealed set through an injected key-value store, so it survives an app restart", async () => {
    const store = memoryStore();
    const before = createRevealer(await loadRevealed(store));
    for (const position of track) before.visit(position);
    await saveRevealed(store, before.revealed);

    const after = createRevealer(await loadRevealed(store));
    expect([...after.revealed].sort()).toEqual([...WALK_CELLS].sort());
    expect(track.map((position) => after.visit(position)).filter((cell) => cell !== null)).toEqual([]);
  });
});
