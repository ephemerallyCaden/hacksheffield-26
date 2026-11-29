import { describe, expect, test } from "vitest";
import demoProfile from "../fixtures/player-profile/demo.v1.json";
import { MetLocal, PlayerProfile } from "./player-profile";
import { Tier } from "./tier";

const CONE = {
  localId: "traffic-cone",
  kind: "species",
  name: "Conekin",
  family: "street-furniture",
  stamp: { date: "2026-11-28", gridRef: "SK 35 87" },
  timesMet: 1,
};

describe("MetLocal tier and place line (#245)", () => {
  test("PlayerProfile.locals[] (MetLocal) gains tier (the Tier it was met at) and optional placeLore (the same fields FindResult.local carries), and the player-profile fixture is updated and validates", () => {
    expect(MetLocal.safeParse(CONE).success, "tier is required").toBe(false);
    for (const tier of Tier.options) {
      expect(MetLocal.safeParse({ ...CONE, tier }).success, `tier ${tier}`).toBe(true);
    }
    expect(MetLocal.safeParse({ ...CONE, tier: "mythic" }).success, "tier is a Tier").toBe(false);
    const lore = "The Diamond stands on Leavygreave Road, between the Jessop Wing and St George's Church.";
    expect(MetLocal.parse({ ...CONE, tier: "rare", placeLore: lore })).toMatchObject({ tier: "rare", placeLore: lore });
    expect(MetLocal.safeParse({ ...CONE, tier: "rare", placeLore: "" }).success, "placeLore is non-empty").toBe(false);

    const profile = PlayerProfile.safeParse(demoProfile);
    expect(profile.error).toBeUndefined();
    expect(profile.data?.locals.length).toBeGreaterThan(0);
    for (const local of profile.data?.locals ?? []) expect(Tier.options).toContain(local.tier);
    expect(profile.data?.locals.some((local) => local.placeLore)).toBe(true);
  });
});
