import { describe, expect, it } from "vitest";
import shippedCatalogue from "../../../catalogue/locals.v1.json";
import demoProfile from "../../../fixtures/player-profile/demo.v1.json";
import { LocalCatalogue } from "../../../contracts/local-catalogue";
import { PlayerProfile } from "../../../contracts/player-profile";
import type { ProfileError } from "../api/me";
import { collectionReducer, initialCollection } from "./collection";

const demo = PlayerProfile.parse(demoProfile);
const catalogue = LocalCatalogue.parse(shippedCatalogue);

describe("collectionReducer", () => {
  it("opens loading and shows the field journal of the shipped catalogue once the profile arrives", () => {
    expect(initialCollection).toEqual({ status: "loading" });
    const state = collectionReducer(initialCollection, { type: "settled", result: { kind: "profile", profile: demo } });

    expect(state).toMatchObject({ status: "ready", journal: { badges: [{ id: "street-furniture-badge", name: "Kerbkin Badge" }] } });
    if (state.status !== "ready") return;
    const entries = state.journal.families.flatMap((family) => family.entries);
    expect(entries.map((entry) => entry.id).sort()).toEqual(catalogue.map((entry) => entry.id).sort());
    expect(entries.find((entry) => entry.id === "traffic-cone")).toMatchObject({ status: "met", name: "Conekin", stamp: "28 Nov 2026 · SK 35 87" });
  });

  it("shows the empty state, over a journal of silhouettes, when no Locals and no badges have been collected", () => {
    const empty = PlayerProfile.parse({ ...demoProfile, locals: [], loot: [] });
    const state = collectionReducer(initialCollection, { type: "settled", result: { kind: "profile", profile: empty } });

    expect(state).toMatchObject({ status: "empty", journal: { badges: [] } });
    if (state.status !== "empty") return;
    const entries = state.journal.families.flatMap((family) => family.entries);
    expect(entries).toHaveLength(catalogue.length);
    expect(entries.every((entry) => entry.status === "unmet")).toBe(true);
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
