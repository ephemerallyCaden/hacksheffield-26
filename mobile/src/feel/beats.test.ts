import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BEATS, POPOUT_CUES, type Beat } from "./beats";

const SFX_DIR = path.join(import.meta.dirname, "..", "..", "assets", "sfx");

/** The five beats of a find; the pop-out's is two hits, the squeak at its overshoot and the bump on landing. */
const FIND_BEATS: readonly Beat[] = ["wake", "interact", "resolve", "overshoot", "land", "loot"];

describe("the beats of a find (#288)", () => {
  it("gives each of the five beats a haptic pattern and a sound file that exists under mobile/assets/sfx/", () => {
    expect(Object.keys(BEATS).sort()).toEqual([...FIND_BEATS].sort());
    for (const beat of FIND_BEATS) {
      const { haptic, sound } = BEATS[beat];
      // An Android vibration waveform: wait, buzz, wait, buzz… in whole ms, with at least one buzz.
      expect(haptic.length, `${beat}: pattern`).toBeGreaterThanOrEqual(2);
      expect(haptic.every((ms) => Number.isInteger(ms) && ms >= 0), `${beat}: pattern ${haptic.join(",")}`).toBe(true);
      expect(haptic.some((ms, i) => i % 2 === 1 && ms > 0), `${beat}: the pattern buzzes`).toBe(true);
      expect(existsSync(path.join(SFX_DIR, sound)), `${beat}: mobile/assets/sfx/${sound}`).toBe(true);
    }
  });

  it("squeaks at the pop-out's overshoot and bumps as the Local lands (motion.md §3: f14 and f20)", () => {
    expect(POPOUT_CUES).toEqual([
      { beat: "overshoot", at: 467 },
      { beat: "land", at: 667 },
    ]);
  });
});
