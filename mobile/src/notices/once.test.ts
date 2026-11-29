import { describe, expect, it } from "vitest";
import type { KeyValueStore } from "../identity";
import { createNoticeScreen, createOnceNotice } from "./once";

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

    const restarted = { firstWalk: createOnceNotice(store, "first-walk"), firstInteract: createOnceNotice(store, "first-interact") };
    expect(await restarted.firstWalk.pending()).toBe(false);
    expect(await restarted.firstInteract.pending()).toBe(true);
    await restarted.firstInteract.acknowledge();
    expect(await createOnceNotice(store, "first-interact").pending()).toBe(false);
  });
});

describe("one notice screen before the first walk (#291)", () => {
  it("shows the safety notice and the Gemini notice together before the first walk, and its one OK means neither comes back, after a restart or at the first Interact", async () => {
    const store = memoryStore();
    const firstScreen = createNoticeScreen([createOnceNotice(store, "first-walk"), createOnceNotice(store, "first-interact")]);
    expect(await firstScreen.pending()).toEqual(["first-walk", "first-interact"]);

    await firstScreen.acknowledge();
    expect(await firstScreen.pending()).toEqual([]);

    const restarted = createNoticeScreen([createOnceNotice(store, "first-walk"), createOnceNotice(store, "first-interact")]);
    expect(await restarted.pending()).toEqual([]);
    expect(await createOnceNotice(store, "first-interact").pending(), "the Gemini notice before the first Interact").toBe(false);
  });

  it("shows only the notices still pending, so one already OK'd on this phone never comes back", async () => {
    const store = memoryStore();
    await createOnceNotice(store, "first-walk").acknowledge();

    const firstScreen = createNoticeScreen([createOnceNotice(store, "first-walk"), createOnceNotice(store, "first-interact")]);
    expect(await firstScreen.pending()).toEqual(["first-interact"]);
  });
});
