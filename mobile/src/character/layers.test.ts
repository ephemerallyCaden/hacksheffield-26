import { describe, expect, it } from "vitest";
import economy from "../../../catalogue/economy.v1.json";
import demoProfile from "../../../fixtures/player-profile/demo.v1.json";
import { PlayerProfile } from "../../../contracts/player-profile";
import { characterLayers } from "./layers";

/** The sprites the app ships: one for every cosmetic in the catalogue (#237). */
const DRAWN = new Set(economy.cosmetics.map(({ sprite }) => sprite));
const BASE = { slot: "base", sprite: "player" };
const COAT = { slot: "outfit", cosmeticId: "diamond-lab-coat", sprite: "diamond-lab-coat" };

describe("characterLayers (#235)", () => {
  it("turns equipped into the ordered sprite layers: the base character, then the outfit, the accessory and the hat", () => {
    const demo = PlayerProfile.parse(demoProfile);
    expect(characterLayers(demo.equipped, DRAWN)).toEqual([
      BASE,
      { slot: "hat", cosmeticId: "weston-park-bobble-hat", sprite: "weston-park-bobble-hat" },
    ]);
    expect(characterLayers({ hat: "gargoyle-hood", accessory: "bell-charm", outfit: "diamond-lab-coat" }, DRAWN)).toEqual([
      BASE,
      COAT,
      { slot: "accessory", cosmeticId: "bell-charm", sprite: "bell-charm" },
      { slot: "hat", cosmeticId: "gargoyle-hood", sprite: "gargoyle-hood" },
    ]);
  });

  it("falls back to the base character for an unknown or missing cosmetic", () => {
    expect(characterLayers(undefined, DRAWN)).toEqual([BASE]);
    expect(characterLayers({}, DRAWN)).toEqual([BASE]);
    expect(characterLayers({ hat: "a-hat-no-shop-sells", outfit: "diamond-lab-coat" }, DRAWN)).toEqual([BASE, COAT]);
    expect(characterLayers({ hat: "diamond-lab-coat" }, DRAWN)).toEqual([BASE]);
    expect(characterLayers({ hat: "curators-cap", outfit: "diamond-lab-coat" }, new Set(["diamond-lab-coat"]))).toEqual([BASE, COAT]);
  });
});
