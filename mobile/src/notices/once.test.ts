import { describe, expect, it } from "vitest";
import type { KeyValueStore } from "../identity";
import { createOnceNotice } from "./once";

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
