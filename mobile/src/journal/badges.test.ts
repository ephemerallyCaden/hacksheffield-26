import { describe, expect, it } from "vitest";
import demoCatalogue from "../../../fixtures/local-catalogue/demo.v1.json";
import demoProfile from "../../../fixtures/player-profile/demo.v1.json";
import { LocalCatalogue } from "../../../contracts/local-catalogue";
import { PlayerProfile, type MetLocal } from "../../../contracts/player-profile";
import { buildBadges } from "./badges";

const catalogue = LocalCatalogue.parse(demoCatalogue);
const demo = PlayerProfile.parse(demoProfile);

/** A Local of the demo catalogue, met on the given day and grid reference. */
function met(id: string, date: string, gridRef: string, place?: string): MetLocal {
  const entry = catalogue.find((candidate) => candidate.id === id)!;
  return {
    localId: id,
    kind: entry.kind,
    name: entry.name,
    family: entry.family,
    tier: "common",
    stamp: { date, gridRef, ...(place ? { place } : {}) },
    timesMet: 1,
  };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe("buildBadges", () => {
  it("shows every badge the catalogue can award, earned or empty, and an empty one says how to earn it and the player's progress towards it", () => {
    const shelf = buildBadges(catalogue, demo);

    expect(shelf.map(({ id, name, status }) => ({ id, name, status }))).toEqual([
      { id: "street-furniture-badge", name: "Kerbkin Badge", status: "earned" },
      { id: "oddity-badge", name: "Oddling Badge", status: "empty" },
      { id: "flower-plant-badge", name: "Sprigling Badge", status: "empty" },
    ]);
    expect(shelf[2]).toEqual({
      status: "empty",
      id: "flower-plant-badge",
      name: "Sprigling Badge",
      hint: "Meet any Sprigling. They live in flowers, potted plants and greenery.",
      progress: "0 of 1 Sprigling met",
    });
  });

  it("says when and where an earned badge was earned", () => {
    const profile = {
      locals: [
        met("traffic-cone", "2026-11-28", "SK 35 87", "Weston Park"),
        met("street-furniture", "2026-11-29", "SK 34 87"),
        met("rubber-duck", "2026-11-29", "SK 35 86"),
      ],
      loot: [
        { kind: "badge" as const, id: "street-furniture-badge", name: "Kerbkin Badge" },
        { kind: "badge" as const, id: "place-weston-park", name: "Weston Park Badge" },
        { kind: "badge" as const, id: "oddity-badge", name: "Oddling Badge" },
        { kind: "badge" as const, id: "place-krynkl", name: "Krynkl Badge" },
      ],
    };

    expect(buildBadges(catalogue, profile)).toEqual([
      {
        status: "earned",
        id: "street-furniture-badge",
        name: "Kerbkin Badge",
        earned: "Earned when you met Conekin.",
        stamp: "28 Nov 2026 · SK 35 87 · Weston Park",
      },
      {
        status: "earned",
        id: "oddity-badge",
        name: "Oddling Badge",
        earned: "Earned when you met Quackle.",
        stamp: "29 Nov 2026 · SK 35 86",
      },
      expect.objectContaining({ id: "flower-plant-badge", status: "empty" }),
      {
        status: "earned",
        id: "place-weston-park",
        name: "Weston Park Badge",
        earned: "Earned for your first Local in Weston Park.",
        stamp: "28 Nov 2026 · SK 35 87 · Weston Park",
      },
      { status: "earned", id: "place-krynkl", name: "Krynkl Badge", earned: "Earned for your first Local in Krynkl." },
    ]);
  });

  it("takes the hint from the catalogue and the progress from the profile, without changing either", () => {
    const renamed = deepFreeze(
      LocalCatalogue.parse(
        catalogue.map((entry) => (entry.id === "oddity" ? { ...entry, name: "Oddbod", matchHint: "lost gloves and odd socks" } : entry)),
      ),
    );
    const profile = deepFreeze({ locals: [met("traffic-cone", "2026-11-28", "SK 35 87")], loot: [] });

    const shelf = buildBadges(renamed, profile);
    expect(shelf.find((badge) => badge.id === "oddity-badge")).toEqual({
      status: "empty",
      id: "oddity-badge",
      name: "Oddbod Badge",
      hint: "Meet any Oddbod. They live in lost gloves and odd socks.",
      progress: "0 of 1 Oddbod met",
    });
    expect(shelf.find((badge) => badge.id === "street-furniture-badge")).toMatchObject({ progress: "1 of 1 Kerbkin met" });
  });
});
