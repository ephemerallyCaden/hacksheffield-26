import { describe, expect, it } from "vitest";
import { Tier, TierStyles } from "../../../contracts/tier";
import stylesJson from "../../../fixtures/tier/styles.v1.json";
import { tier as tierTokens } from "./theme";
import { flatHalo, tierLook } from "./tier";

describe("a Local's tier look (#63)", () => {
  it("gives each tier its border from the TierStyles fixture", () => {
    const styles = TierStyles.parse(stylesJson);
    for (const tier of Tier.options) {
      expect(tierLook(tier).border).toBe(styles.find((style) => style.tier === tier)?.border);
    }
  });

  it("gives rare and legendary Locals a glow (legendary more strongly), uncommon a faint rim and common nothing", () => {
    expect(tierLook("common").halo).toBeNull();
    const [uncommon, rare, legendary] = (["uncommon", "rare", "legendary"] as const).map((tier) => {
      const halo = tierLook(tier).halo;
      expect(halo?.color).toBe(tierTokens[tier].glow);
      return halo!;
    });
    expect(uncommon.size).toBeLessThan(rare.size);
    expect(rare.size).toBeLessThan(legendary.size);
    expect(uncommon.alpha).toBeLessThan(rare.alpha);
    expect(rare.alpha).toBeLessThanOrEqual(legendary.alpha);
  });

  it("gives the flat pop-out a ring behind the sprite in the tier's halo colour and size, centred on the Local, and none for common (#413)", () => {
    const height = 180;
    expect(flatHalo("common", height)).toBeNull();
    expect(flatHalo(undefined, height)).toBeNull();
    for (const tier of ["uncommon", "rare", "legendary"] as const) {
      const halo = tierLook(tier).halo!;
      const ring = flatHalo(tier, height);
      expect(ring).toMatchObject({ position: "absolute", tintColor: halo.color, opacity: halo.alpha });
      expect(ring!.width).toBeCloseTo(halo.size * height);
      expect(ring!.height).toBeCloseTo(halo.size * height);
      expect(ring!.left + ring!.width / 2).toBeCloseTo(height / 2);
      expect(ring!.top + ring!.height / 2).toBeCloseTo(height / 2);
    }
  });
});
