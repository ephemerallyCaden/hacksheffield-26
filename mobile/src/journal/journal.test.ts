import { describe, expect, it } from "vitest";
import demoCatalogue from "../../../fixtures/local-catalogue/demo.v1.json";
import demoProfile from "../../../fixtures/player-profile/demo.v1.json";
import { LocalCatalogue } from "../../../contracts/local-catalogue";
import { PlayerProfile } from "../../../contracts/player-profile";
import { buildJournal, type JournalProfile } from "./journal";

const catalogue = LocalCatalogue.parse(demoCatalogue);
const demo = PlayerProfile.parse(demoProfile);
const cone = catalogue.find((entry) => entry.id === "traffic-cone")!;

/** A profile that has met the named Locals of the demo catalogue, each on the demo stamp. */
function meeting(...ids: string[]): JournalProfile {
  return {
    locals: ids.map((id) => {
      const entry = catalogue.find((candidate) => candidate.id === id)!;
      return {
        localId: id,
        kind: entry.kind,
        name: entry.name,
        family: entry.family,
        tier: "common",
        stamp: demo.locals[0].stamp,
        timesMet: 1,
      };
    }),
    loot: [],
  };
}

describe("buildJournal", () => {
  it("lists every catalogue Local once, grouped by family, with a silhouette and no name or lore for each one not yet met", () => {
    const journal = buildJournal(catalogue, demo);

    expect(journal.families.map((family) => family.name)).toEqual(["Kerbkin", "Oddling", "Sprigling"]);
    const entries = journal.families.flatMap((family) => family.entries);
    expect(entries.map((entry) => entry.id).sort()).toEqual(catalogue.map((entry) => entry.id).sort());
    expect(journal.families[0].entries.map(({ id, status, name }) => ({ id, status, name }))).toEqual([
      { id: "street-furniture", status: "unmet", name: "???" },
      { id: "traffic-cone", status: "met", name: "Conekin" },
    ]);

    for (const entry of entries.filter((candidate) => candidate.id !== "traffic-cone")) {
      const shipped = catalogue.find((candidate) => candidate.id === entry.id)!;
      expect(entry, entry.id).toEqual({ status: "unmet", id: shipped.id, kind: shipped.kind, sprite: shipped.sprite, name: "???" });
    }
  });

  it("gives a met Local's card its tier, lore, place line and a stamp of date, grid reference and place", () => {
    const profile: JournalProfile = {
      ...demo,
      locals: [
        {
          ...demo.locals[0],
          stamp: { date: "2026-11-28", gridRef: "SK 35 87", place: "Weston Park" },
          tier: "rare",
          placeLore: "Nobody has written this place's story yet.",
        },
      ],
    };

    expect(buildJournal(catalogue, profile).families[0].entries[1]).toEqual({
      status: "met",
      id: "traffic-cone",
      kind: "species",
      sprite: cone.sprite,
      name: "Conekin",
      lore: cone.lore,
      stamp: "28 Nov 2026 · SK 35 87 · Weston Park",
      tier: "rare",
      placeLore: "Nobody has written this place's story yet.",
      count: "×2",
    });
    expect(buildJournal(catalogue, demo).families[0].entries[1]).toEqual({
      status: "met",
      id: "traffic-cone",
      kind: "species",
      sprite: cone.sprite,
      name: "Conekin",
      lore: cone.lore,
      stamp: "28 Nov 2026 · SK 35 87",
      tier: "uncommon",
      placeLore: demo.locals[0].placeLore,
      count: "×2",
    });
  });

  it("shows ×N on a met Local's card when timesMet is more than 1, and no count when it was met once", () => {
    const once = meeting("traffic-cone");
    const thrice: JournalProfile = { ...once, locals: [{ ...once.locals[0], timesMet: 3 }] };
    const card = (profile: JournalProfile) => {
      const entry = buildJournal(catalogue, profile).families[0].entries[1];
      if (entry.status !== "met") throw new Error("the cone's card is not met");
      return entry;
    };

    expect(card(thrice).count).toBe("×3");
    expect(card(once).count).toBeUndefined();
  });

  it("counts each family's met Locals out of its total", () => {
    const journal = buildJournal(catalogue, meeting("street-furniture", "traffic-cone", "rubber-duck"));

    expect(journal.families.map(({ name, met, total }) => ({ name, met, total }))).toEqual([
      { name: "Kerbkin", met: 2, total: 2 },
      { name: "Oddling", met: 1, total: 2 },
      { name: "Sprigling", met: 0, total: 2 },
    ]);
  });

  it("lists the player's badges but no items, and shows the Waypoints balance and owned cosmetics only when the profile has them", () => {
    const plain = buildJournal(catalogue, { locals: demo.locals, loot: demo.loot });
    expect(plain.badges).toEqual([{ id: "street-furniture-badge", name: "Kerbkin Badge" }]);
    expect(plain.waypoints).toBeUndefined();
    expect(plain.cosmetics).toBeUndefined();

    const rich = buildJournal(catalogue, { locals: demo.locals, loot: demo.loot, waypoints: 40, cosmetics: ["miners-lamp"] });
    expect(rich).toMatchObject({ waypoints: 40, cosmetics: ["miners-lamp"] });
  });
});
