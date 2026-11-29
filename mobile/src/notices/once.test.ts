import { describe, expect, it } from "vitest";
import type { KeyValueStore } from "../identity";
import { createFirstScreen, createOnceNotice } from "./once";

function memoryStore(data = new Map<string, string>()): KeyValueStore {
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
  };
}

describe("the show-once notices (#64)", () => {
  it("shows each notice until its OK, then never again, even after a restart, with an injected store", async () => {
    const store = memoryStore();
    const firstWalk = createOnceNotice(store, "first-walk");
    expect(await firstWalk.pending()).toBe(true);
    expect(await firstWalk.pending()).toBe(true);

    await firstWalk.acknowledge();
    expect(await firstWalk.pending()).toBe(false);
    expect(await createOnceNotice(store, "first-walk").pending(), "after a restart").toBe(false);
  });
});

describe("the notice screen before the first walk (#291)", () => {
  it("shows only the safety notice, and its OK means it doesn't come back, even after a restart", async () => {
    const store = memoryStore();
    const firstScreen = createFirstScreen(store);
    expect(await firstScreen.pending()).toEqual(["first-walk"]);

    await firstScreen.acknowledge();
    expect(await firstScreen.pending()).toEqual([]);
    expect(await createFirstScreen(store).pending(), "after a restart").toEqual([]);
  });

  it("stays away on a phone that already OK'd the safety notice", async () => {
    const store = memoryStore();
    await createOnceNotice(store, "first-walk").acknowledge();

    expect(await createFirstScreen(store).pending()).toEqual([]);
  });
});
