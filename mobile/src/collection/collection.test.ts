import { describe, expect, it } from "vitest";
import demoProfile from "../../../fixtures/player-profile/demo.v1.json";
import { PlayerProfile } from "../../../contracts/player-profile";
import type { ProfileError } from "../api/me";
import { collectionReducer, collectionView, initialCollection } from "./collection";

const demo = PlayerProfile.parse(demoProfile);

describe("collectionView", () => {
  it("lists each met Local with its name, its family's name and a stamp line of date and grid reference", () => {
    const profile = PlayerProfile.parse({
      ...demoProfile,
      locals: [
        ...demoProfile.locals,
        {
          localId: "rubber-duck",
          kind: "species",
          name: "Quackle",
          family: "oddity",
          stamp: { date: "2026-12-01", gridRef: "SK 34 88" },
        },
      ],
    });

    expect(collectionView(profile).locals).toMatchObject([
      { name: "Conekin", family: "Kerbkin", stamp: "28 Nov 2026 · SK 35 87" },
      { name: "Quackle", family: "Oddling", stamp: "1 Dec 2026 · SK 34 88" },
    ]);
  });

  it("lists every badge and every item, a repeated drop once with its count, in the order they first dropped", () => {
    const profile = PlayerProfile.parse({
      ...demoProfile,
      loot: [
        { kind: "item", id: "hi-vis-sash", name: "Hi-Vis Sash" },
        { kind: "badge", id: "street-furniture-badge", name: "Kerbkin Badge" },
        { kind: "item", id: "lamp-oil", name: "Lamp Oil" },
        { kind: "item", id: "hi-vis-sash", name: "Hi-Vis Sash" },
      ],
    });

    const view = collectionView(profile);
    expect(view.badges).toMatchObject([{ name: "Kerbkin Badge", count: 1 }]);
    expect(view.items).toMatchObject([
      { name: "Hi-Vis Sash", count: 2 },
      { name: "Lamp Oil", count: 1 },
    ]);
  });
});

describe("collectionReducer", () => {
  it("opens loading and shows the collection once the profile arrives", () => {
    expect(initialCollection).toEqual({ status: "loading" });
    expect(collectionReducer(initialCollection, { type: "settled", result: { kind: "profile", profile: demo } })).toMatchObject({
      status: "ready",
      view: {
        locals: [{ name: "Conekin", family: "Kerbkin", stamp: "28 Nov 2026 · SK 35 87" }],
        badges: [{ name: "Kerbkin Badge", count: 1 }],
        items: [{ name: "Hi-Vis Sash", count: 1 }],
      },
    });
  });

  it("shows the empty state when no Locals and no loot have been collected", () => {
    const empty = PlayerProfile.parse({ ...demoProfile, locals: [], loot: [] });
    expect(collectionReducer(initialCollection, { type: "settled", result: { kind: "profile", profile: empty } })).toEqual({
      status: "empty",
    });
  });

  it("shows an error with a message for every failure, and Retry goes back to loading", () => {
    const failures: ProfileError[] = [
      { kind: "unauthorized" },
      { kind: "server", status: 503 },
      { kind: "timeout" },
      { kind: "network" },
      { kind: "invalid" },
    ];
    for (const result of failures) {
      expect(collectionReducer(initialCollection, { type: "settled", result })).toEqual({
        status: "error",
        message: expect.stringMatching(/\S/),
      });
    }
    const offline = collectionReducer(initialCollection, { type: "settled", result: { kind: "network" } });
    expect(offline).toEqual({ status: "error", message: "Couldn't reach the server." });

    expect(collectionReducer(offline, { type: "retry" })).toEqual({ status: "loading" });
  });
});
