import { describe, expect, it } from "vitest";
import { Tier, TierStyles } from "../../../contracts/tier";
import stylesJson from "../../../fixtures/tier/styles.v1.json";
import { tier as tierTokens } from "./theme";
import { tierLook } from "./tier";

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
});
