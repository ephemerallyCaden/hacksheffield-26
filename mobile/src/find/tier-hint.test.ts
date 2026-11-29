import { describe, expect, it } from "vitest";
import type { Tier } from "../../../contracts/tier";
import tokens from "../../../design/ui/tokens.json";
import { BEATS } from "../feel/beats";
import { createFeel } from "../feel/feel";
import { answer, DEVELOP_START, isDeveloped, sense, type Develop } from "./shake";
import { glowBleed, tierHint } from "./tier-hint";

const TIERS: readonly Tier[] = ["common", "uncommon", "rare", "legendary"];

/** One stroke of a Polaroid shake, about 2.25 g. */
const STROKE = { x: 1.6, y: 0.9, z: 1.3 };

/** The first ms from `from` at which the print finishes developing. */
function resolvesAt(d: Develop, from: number): number {
  let at = from;
  while (!isDeveloped(d, at) && at < from + 60_000) at++;
  return at;
}

/** How many buzzes an Android vibration waveform (wait, buzz, wait, buzz…) has. */
const buzzes = (pattern: readonly number[]) => pattern.filter((ms, i) => i % 2 === 1 && ms > 0).length;

describe("the develop hints at the tier (#290)", () => {
  it("once the find's tier is known (the server's answer), the developing print bleeds that tier's glow colour into its silver stage before the full reveal", () => {
    expect(tierHint("rare").glow).toBe(tokens.tier.rare.glow);

    // Before the answer the tier isn't known: no glow, however far the print has come up.
    expect(glowBleed(0.6, undefined, 0)).toBe(0);
    // After the answer the glow comes up with the silver stage...
    expect(glowBleed(0.6, 1_000, 0)).toBeGreaterThan(0);
    expect(glowBleed(0.6, 1_000, 0)).toBeGreaterThan(glowBleed(0.1, 1_000, 0));
    // ...and drains away as the print runs to colour: none is left at the full reveal.
    expect(glowBleed(0.6, 1_000, 0.5)).toBeLessThan(glowBleed(0.6, 1_000, 0));
    expect(glowBleed(1, 1_000, 1)).toBe(0);
  });

  it("the resolve haptic pulses once per tier step (common 1, uncommon 2, rare 3, legendary 4), and a legendary holds the latent stage 400 ms longer before it resolves", () => {
    // The pulses: one thump, its buzz repeated per tier step.
    const pulses = TIERS.map((tier) => {
      const vibrated: (readonly number[])[] = [];
      const played: string[] = [];
      const feel = createFeel({
        vibrate: (pattern) => void vibrated.push(pattern),
        playSound: async (sound) => {
          played.push(sound);
          return true;
        },
        log: () => {},
      });
      feel.resolve(tierHint(tier).pulses);
      expect(played, tier).toEqual([BEATS.resolve.sound]);
      expect(vibrated, tier).toHaveLength(1);
      return buzzes(vibrated[0]!);
    });
    expect(pulses).toEqual([1, 2, 3, 4]);

    // The hold, when nobody shakes: a common resolves 2.5 s after the answer, a legendary 400 ms after that.
    const still = (tier: Tier) => resolvesAt(answer(DEVELOP_START, 1_000, tierHint(tier).holdMs), 1_000);
    expect(still("common")).toBe(3_500);
    expect(still("rare")).toBe(3_500);
    expect(still("legendary")).toBe(3_900);

    // And when the print was shaken full before the answer: a common resolves on the answer, a legendary 400 ms later.
    let shaken = DEVELOP_START;
    for (let at = 0; at < 6_000; at += 300) shaken = sense(shaken, STROKE, at);
    const full = (tier: Tier) => resolvesAt(answer(shaken, 8_000, tierHint(tier).holdMs), 8_000);
    expect(full("common")).toBe(8_000);
    expect(full("legendary")).toBe(8_400);
  });

  it("maps each tier to its hint as pure data: the theme's glow colour, a pulse count and an extra hold; a Local with no tier is common", () => {
    expect(TIERS.map((tier) => tierHint(tier))).toEqual([
      { glow: tokens.tier.common.glow, pulses: 1, holdMs: 0 },
      { glow: tokens.tier.uncommon.glow, pulses: 2, holdMs: 0 },
      { glow: tokens.tier.rare.glow, pulses: 3, holdMs: 0 },
      { glow: tokens.tier.legendary.glow, pulses: 4, holdMs: 400 },
    ]);
    expect(tierHint(undefined)).toEqual(tierHint("common"));
  });
});
