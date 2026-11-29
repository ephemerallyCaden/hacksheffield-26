import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import type { ApiClient } from "../api/client";
import type { KeyValueStore } from "../identity";
import { createQueue, type Card, type QueueStore, type QueuedSnapshot } from "../queue/queue";
import { createCardStore } from "../queue/store";
import { collectionCards, developNow } from "./cards";

function snapshot(clientId: string, marker: string): QueuedSnapshot {
  return {
    clientId,
    snapshotUri: `file:///cache/ImageManipulator/${clientId}.jpg`,
    marker,
    h3: "89195da49b7ffff",
    takenAt: "2026-11-28T14:05:00Z",
    simulated: true,
    offline: true,
  };
}

const failed: Card = { ...snapshot("3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c", "traffic-cone"), state: "failed" };
const waiting: Card = { ...snapshot("7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e", "duck"), state: "undeveloped" };

describe("failed cards in the collection", () => {
  it("a `failed` card is shown in the collection with an error state", () => {
    const { saved } = collectionCards([waiting, failed]);

    expect(saved.find((print) => print.clientId === failed.clientId)).toMatchObject({ title: "Couldn't develop", error: true });
    expect(saved.find((print) => print.clientId === waiting.clientId)).toMatchObject({ error: false });
  });

  it("size() and the undeveloped count don't include failed cards", async () => {
    expect(collectionCards([waiting, failed]).undevelopedCount).toBe(1);

    const store: QueueStore = { save: async () => {}, list: async () => [waiting, failed], remove: async () => {} };
    const client = { baseUrl: "http://127.0.0.1:3000" } as ApiClient;
    expect(await createQueue({ store, client, snapshotFile: () => new Blob() }).size()).toBe(1);
  });
});

describe("undeveloped cards in the journal (#60)", () => {
  it("each undeveloped card shows as a saved print with Develop now; a failed one shows without it, and a revealed one isn't listed", () => {
    const developed: Card = {
      ...snapshot("c4d5e6f7-0a1b-4c2d-9e3f-4a5b6c7d8e9f", "potted-plant"),
      state: "developed",
      result: { status: "miss" },
      poppedOut: true,
    };

    const { saved } = collectionCards([waiting, developed, failed]);

    expect(saved).toEqual([
      expect.objectContaining({ clientId: waiting.clientId, snapshotUri: waiting.snapshotUri, title: "Undeveloped", developNow: true }),
      expect.objectContaining({ clientId: failed.clientId, snapshotUri: failed.snapshotUri, title: "Couldn't develop", developNow: false }),
    ]);
    expect(saved[0].line, "an Off the Grid snapshot carries its bonus").toContain("+1 tier");
  });
});

function memoryKv(): KeyValueStore {
  const backing = new Map([["locals.deviceId", "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f"]]);
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

/** The phone's fetch, answering as `answer` says: no signal (it throws), or the server's status for a find upload. */
function phone(answer: () => "no signal" | number) {
  const finds = vi.fn();
  const fetch = (async (input: RequestInfo | URL) => {
    const status = answer();
    if (status === "no signal") throw new TypeError("Network request failed");
    if (String(input).endsWith("/api/ping")) return Response.json({ ok: "pong" });
    finds();
    return status === 200 ? Response.json(localCone) : Response.json({ error: "unauthorized" }, { status });
  }) as typeof globalThis.fetch;
  const client: ApiClient = { baseUrl: "http://127.0.0.1:3000", fetch, store: memoryKv() };
  return { client, finds };
}

describe("Develop now says what the flush did (#464)", () => {
  beforeEach(() => {
    vi.stubEnv("EXPO_PUBLIC_APP_SECRET", "test-app-secret-9c41");
    for (const method of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation(() => {});
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function journal(answer: () => "no signal" | number) {
    const store = createCardStore(memoryKv());
    const { client, finds } = phone(answer);
    const queue = createQueue({ store, client, snapshotFile: () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])]) });
    await queue.add(snapshot("7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e", "rubber-duck"));
    const [print] = collectionCards(await store.list()).saved;
    if (!print) throw new Error("the journal shows no saved print");
    return { print, queue, finds, reconnect: { develop: vi.fn() } };
  }

  it("given Develop now in the journal, when the flush can't reach the server, the player sees a snackbar saying so; back on the grid it shows none", async () => {
    let signal = false;
    const { print, queue, reconnect } = await journal(() => (signal ? 200 : "no signal"));

    expect(await developNow(print, { queue, reconnect })).toMatchObject({ title: expect.stringMatching(/can.t reach the server/i) });

    signal = true;
    expect(await developNow(print, { queue, reconnect }), "the flush developed it").toBeUndefined();
  });

  it("given Develop now in the journal, when a 401 has stopped the queue, the player sees a snackbar saying the server refused the upload, on every tap", async () => {
    const { print, queue, finds, reconnect } = await journal(() => 401);

    expect(await developNow(print, { queue, reconnect })).toMatchObject({ title: expect.stringMatching(/refused/i) });
    expect(finds, "the first tap reached the server").toHaveBeenCalledTimes(1);
    expect(await developNow(print, { queue, reconnect }), "a later tap").toMatchObject({ title: expect.stringMatching(/refused/i) });
    expect(finds, "a later tap doesn't upload again").toHaveBeenCalledTimes(1);
  });
});
