import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import type { ApiClient } from "../api/client";
import type { SnapshotFile } from "../api/finds";
import { collectionCards } from "../collection/cards";
import type { KeyValueStore } from "../identity";
import { createQueue, type QueuedSnapshot } from "../queue/queue";
import { createCardStore } from "../queue/store";
import { createReconnect } from "./reconnect";

const BASE = "http://127.0.0.1:3000";
const CONE_ID = "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c";
const DUCK_ID = "7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

/** A snapshot Interact saved off the grid (#60). */
function snapshot(clientId: string, marker: string): QueuedSnapshot {
  return {
    clientId,
    snapshotUri: `file:///data/saved-snapshots/find-${clientId}.jpg`,
    marker,
    h3: "89195da49b7ffff",
    takenAt: "2026-11-29T14:05:00Z",
    simulated: true,
    offline: true,
  };
}

function jpegFile(uri: string): SnapshotFile {
  return new File([JPEG], uri.slice(uri.lastIndexOf("/") + 1), { type: "image/jpeg" });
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
function serverClient() {
  let finds = 0;
  const client: ApiClient = {
    baseUrl: BASE,
    fetch: (async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/ping")) return new Response(null, { status: 204 });
      finds++;
      return Response.json(localCone);
    }) as typeof fetch,
    store: memoryKv([["locals.deviceId", "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f"]]),
  };
  return { client, finds: () => finds };
}

/** Two snapshots saved off the grid, a queue to flush them, and the reconnect flow over the same cards. */
async function twoSaved() {
  const store = createCardStore(memoryKv());
  const { client } = serverClient();
  const queue = createQueue({ store, client, snapshotFile: jpegFile });
  await queue.add(snapshot(CONE_ID, "traffic-cone"));
  await queue.add(snapshot(DUCK_ID, "rubber-duck"));
  const reconnect = createReconnect(store);
  await store.list();
  return { store, queue, reconnect };
}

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

describe("back on the grid, the saved prints come up to develop (#443)", () => {
  it("when the phone regains internet, the app brings up the saved prints wherever the player is: a sheet, \"N prints ready to develop\", that waits while an AR find runs", async () => {
    const { queue, reconnect } = await twoSaved();
    const changed = vi.fn();
    reconnect.subscribe(changed);
    expect(reconnect.view(), "off the grid, nothing has come back yet").toEqual({ show: "none" });

    // NetInfo regains internet: #60's connectivity trigger flushes the queue.
    await queue.flush();

    expect(changed, "the app-level sheet re-renders").toHaveBeenCalled();
    expect(reconnect.view()).toEqual({
      show: "sheet",
      title: "2 prints ready to develop",
      prints: [expect.objectContaining({ clientId: CONE_ID }), expect.objectContaining({ clientId: DUCK_ID })],
    });
    reconnect.setBusy(true);
    expect(reconnect.view(), "an AR find is running").toEqual({ show: "none" });
    reconnect.setBusy(false);
    expect(reconnect.view()).toMatchObject({ show: "sheet", title: "2 prints ready to develop" });
  });

  it("developing one opens the develop step with its Local, its loot and the Off the Grid bonus; Later keeps the rest in the journal's \"Saved off the grid\" section with Develop now, which opens the same develop step", async () => {
    const { store, queue, reconnect } = await twoSaved();
    await queue.flush();

    reconnect.develop();
    expect(reconnect.view()).toMatchObject({
      show: "develop",
      print: {
        clientId: CONE_ID,
        offline: true,
        result: { status: "local", local: { name: "Conekin", loot: [{ kind: "badge", name: "Kerbkin Badge" }] } },
      },
    });
    expect(await reconnect.reveal()).toBe(true);
    reconnect.done();
    expect(reconnect.view()).toMatchObject({ show: "sheet", title: "1 print ready to develop", prints: [{ clientId: DUCK_ID }] });

    reconnect.dismiss();
    expect(reconnect.view()).toEqual({ show: "none" });
    expect(collectionCards(await store.list()).saved).toEqual([
      expect.objectContaining({ clientId: DUCK_ID, title: "Ready to develop", developNow: true, ready: true }),
    ]);

    reconnect.develop(DUCK_ID);
    expect(reconnect.view()).toMatchObject({ show: "develop", print: { clientId: DUCK_ID } });
  });

  it("a saved print is developed and revealed exactly once, and survives an app restart", async () => {
    const kv = memoryKv();
    const { client, finds } = serverClient();
    await createQueue({ store: createCardStore(kv), client, snapshotFile: jpegFile }).add(snapshot(CONE_ID, "traffic-cone"));

    // A restart, back on the grid: the queue develops it.
    const store = createCardStore(kv);
    await createQueue({ store, client, snapshotFile: jpegFile }).flush();

    // Another restart before the player develops it: it still comes up.
    const restarted = createCardStore(kv);
    const reconnect = createReconnect(restarted);
    await restarted.list();
    expect(reconnect.view()).toMatchObject({ show: "sheet", title: "1 print ready to develop" });

    reconnect.develop();
    expect(await reconnect.reveal()).toBe(true);
    expect(await reconnect.reveal(), "a second reveal of the same print").toBe(false);
    reconnect.done();
    reconnect.develop(CONE_ID);
    expect(reconnect.view(), "a revealed print doesn't develop again").toEqual({ show: "none" });

    // A restart after the reveal: it doesn't come up again, and it isn't uploaded again.
    const later = createCardStore(kv);
    const again = createReconnect(later);
    await later.list();
    expect(again.view()).toEqual({ show: "none" });
    expect(collectionCards(await later.list()).saved).toEqual([]);
    await createQueue({ store: later, client, snapshotFile: jpegFile }).flush();
    expect(finds(), "the server developed it once").toBe(1);
  });

  it("a print whose snapshot is missing shows as failed, not stuck", async () => {
    const store = createCardStore(memoryKv());
    const { client } = serverClient();
    const queue = createQueue({ store, client, snapshotFile: () => null });
    await queue.add(snapshot(CONE_ID, "traffic-cone"));
    const reconnect = createReconnect(store);

    await queue.flush();

    expect(collectionCards(await store.list()).saved).toEqual([
      expect.objectContaining({ clientId: CONE_ID, title: "Couldn't develop", developNow: false, ready: false }),
    ]);
    expect(await queue.size(), "nothing is left waiting to upload").toBe(0);
    reconnect.develop(CONE_ID);
    expect(reconnect.view(), "it never comes up to develop").toEqual({ show: "none" });
  });
});

describe("Later is remembered (#466)", () => {
  it("Later on the reconnect sheet is remembered across a relaunch: the sheet doesn't come back for the same prints until a new print becomes ready", async () => {
    const PLANT_ID = "c4d5e6f7-0a1b-4c2d-9e3f-5a6b7c8d9e0f";
    const kv = memoryKv();
    const { client } = serverClient();
    const store = createCardStore(kv);
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot(CONE_ID, "traffic-cone"));
    await queue.add(snapshot(DUCK_ID, "rubber-duck"));
    const reconnect = createReconnect(store, kv);
    await reconnect.load();
    await queue.flush();
    expect(reconnect.view()).toMatchObject({ show: "sheet", title: "2 prints ready to develop" });
    reconnect.dismiss();
    expect(reconnect.view()).toEqual({ show: "none" });

    // A relaunch: the cards are read again at app start.
    const relaunched = createCardStore(kv);
    const again = createReconnect(relaunched, kv);
    await again.load();
    await relaunched.list();
    expect(again.view(), "the same prints don't bring the sheet back").toEqual({ show: "none" });
    expect(collectionCards(await relaunched.list()).saved, "they still wait in the journal").toEqual([
      expect.objectContaining({ clientId: CONE_ID, ready: true }),
      expect.objectContaining({ clientId: DUCK_ID, ready: true }),
    ]);

    // A new print becomes ready.
    const later = createQueue({ store: relaunched, client, snapshotFile: jpegFile });
    await later.add(snapshot(PLANT_ID, "potted-plant"));
    await later.flush();
    expect(again.view()).toMatchObject({ show: "sheet", title: "3 prints ready to develop" });
  });
});
