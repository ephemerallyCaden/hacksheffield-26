import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import type { ApiClient } from "../api/client";
import type { SnapshotFile } from "../api/finds";
import { collectionCards } from "../collection/cards";
import { createReconnect } from "../find/reconnect";
import { readDeviceId, type KeyValueStore } from "../identity";
import { loadRevealed } from "../map/reveal";
import { clearSavedPrints } from "./clear";
import { createQueue, type QueuedSnapshot } from "./queue";
import { createCardStore } from "./store";

const BASE = "http://127.0.0.1:3000";
const DEVICE_ID = "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f";
const CONE_ID = "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c";
const DUCK_ID = "7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const PLANT_ID = "c4d5e6f7-0a1b-4c2d-9e3f-5a6b7c8d9e0f";
/** Hexes the player has revealed: Weston Park's and Bartolomé House's. */
const REVEALED = ["8919420cbabffff", "8919420cbbbffff"];
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

const uriOf = (clientId: string) => `file:///data/saved-snapshots/find-${clientId}.jpg`;

/** A snapshot Interact saved off the grid (#60). */
function snapshot(clientId: string, marker: string): QueuedSnapshot {
  return {
    clientId,
    snapshotUri: uriOf(clientId),
    marker,
    h3: "8919420cbbbffff",
    takenAt: "2026-11-29T14:05:00Z",
    simulated: true,
    offline: true,
  };
}

/** expo-sqlite's kv-store, in memory: it outlives the store objects built on it, as the database outlives the app. */
function memoryKv(entries: [string, string][] = []): KeyValueStore {
  const backing = new Map(entries);
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

/** The server back on the grid: `/api/ping` answers, and every find develops into the cone's Local. */
const client: ApiClient = {
  baseUrl: BASE,
  fetch: (async (input: RequestInfo | URL) => {
    if (String(input).endsWith("/api/ping")) return new Response(null, { status: 204 });
    return Response.json(localCone);
  }) as typeof fetch,
  store: memoryKv([["locals.deviceId", DEVICE_ID]]),
};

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

describe("Debug's Clear saved prints (#466)", () => {
  it("Clear saved prints removes every queued card and its saved snapshot but keeps locals.deviceId and the revealed hexes; afterwards the \"N prints ready to develop\" sheet doesn't come up and the journal shows no \"Saved off the grid\" section", async () => {
    const kv = memoryKv([
      ["locals.deviceId", DEVICE_ID],
      ["map.revealedHexes", JSON.stringify(REVEALED)],
    ]);
    const store = createCardStore(kv);
    // The duck's snapshot file is gone, so its upload marks it failed.
    const snapshotFile = (uri: string): SnapshotFile | null =>
      uri === uriOf(DUCK_ID) ? null : new File([JPEG], uri.slice(uri.lastIndexOf("/") + 1), { type: "image/jpeg" });
    const queue = createQueue({ store, client, snapshotFile });
    const reconnect = createReconnect(store);
    await queue.add(snapshot(CONE_ID, "traffic-cone"));
    await queue.add(snapshot(DUCK_ID, "rubber-duck"));
    await queue.flush();
    await queue.add(snapshot(PLANT_ID, "potted-plant"));
    expect(reconnect.view()).toMatchObject({ show: "sheet", title: "1 print ready to develop" });
    expect(collectionCards(await store.list()).saved.map((print) => print.title)).toEqual(["Ready to develop", "Couldn't develop", "Undeveloped"]);

    const deleted: string[] = [];
    await clearSavedPrints(store, (uri) => {
      deleted.push(uri);
    });

    expect(deleted.sort(), "each card's saved snapshot").toEqual([CONE_ID, DUCK_ID, PLANT_ID].map(uriOf).sort());
    expect(reconnect.view(), "the sheet goes").toEqual({ show: "none" });
    expect(collectionCards(await store.list()).saved, "no \"Saved off the grid\" section").toEqual([]);
    expect(await readDeviceId(kv), "the device id stays, so the seeded history does").toBe(DEVICE_ID);
    expect([...(await loadRevealed(kv))], "the revealed hexes stay").toEqual(REVEALED);

    // A relaunch: nothing comes back.
    const relaunched = createCardStore(kv);
    const again = createReconnect(relaunched);
    expect(collectionCards(await relaunched.list()).saved).toEqual([]);
    expect(again.view()).toEqual({ show: "none" });
  });

  it("a print whose upload is under way when Clear saved prints runs doesn't come back when the server answers", async () => {
    const kv = memoryKv([["locals.deviceId", DEVICE_ID]]);
    const store = createCardStore(kv);
    let uploading!: () => void;
    let answer!: () => void;
    const started = new Promise<void>((resolve) => {
      uploading = resolve;
    });
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    // The server answers the find only once the test lets it, so Clear runs while the upload is under way.
    const slowServer: ApiClient = {
      ...client,
      fetch: (async (input: RequestInfo | URL) => {
        if (String(input).endsWith("/api/ping")) return new Response(null, { status: 204 });
        uploading();
        await answered;
        return Response.json(localCone);
      }) as typeof fetch,
    };
    const queue = createQueue({
      store,
      client: slowServer,
      snapshotFile: (uri) => new File([JPEG], uri.slice(uri.lastIndexOf("/") + 1), { type: "image/jpeg" }),
    });
    const reconnect = createReconnect(store);
    await queue.add(snapshot(CONE_ID, "traffic-cone"));

    const flushing = queue.flush();
    await started;
    await clearSavedPrints(store, () => {});
    answer();
    await flushing;

    expect(collectionCards(await store.list()).saved, "the cleared card stays gone").toEqual([]);
    expect(reconnect.view(), "no \"1 print ready to develop\" for it").toEqual({ show: "none" });
    expect(collectionCards(await createCardStore(kv).list()).saved, "nor after a relaunch").toEqual([]);
  });
});
