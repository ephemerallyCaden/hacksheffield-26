import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import type { ApiClient } from "../api/client";
import type { SnapshotFile } from "../api/finds";
import type { KeyValueStore } from "../identity";
import { createQueue, type QueuedSnapshot } from "./queue";
import { createCardStore } from "./store";

const BASE = "http://127.0.0.1:3000";
const CONE_ID = "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c";
const DUCK_ID = "7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

function snapshot(clientId: string, marker: string): QueuedSnapshot {
  return {
    clientId,
    snapshotUri: `file:///cache/ImageManipulator/${clientId}.jpg`,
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

describe("the queue's on-device store (#60)", () => {
  it("queued snapshots survive an app restart: a new store over the same kv-store still has them undeveloped, and they develop on the next flush", async () => {
    const kv = memoryKv();
    const device = memoryKv([["locals.deviceId", "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f"]]);
    const before = createCardStore(kv);
    const offlineClient: ApiClient = {
      baseUrl: BASE,
      fetch: (async () => {
        throw new TypeError("Network request failed");
      }) as unknown as typeof fetch,
      store: device,
    };
    const first = createQueue({ store: before, client: offlineClient, snapshotFile: jpegFile });
    await first.add(snapshot(CONE_ID, "traffic-cone"));
    await first.add(snapshot(DUCK_ID, "rubber-duck"));
    await first.flush();

    const after = createCardStore(kv);
    expect(await after.list(), "after the restart").toEqual([
      expect.objectContaining({ clientId: CONE_ID, state: "undeveloped", offline: true }),
      expect.objectContaining({ clientId: DUCK_ID, state: "undeveloped", offline: true }),
    ]);

    const onlineClient: ApiClient = {
      baseUrl: BASE,
      fetch: (async (url: RequestInfo | URL) =>
        String(url).endsWith("/api/ping") ? Response.json({ ok: "pong" }) : Response.json(localCone)) as unknown as typeof fetch,
      store: device,
    };
    await createQueue({ store: after, client: onlineClient, snapshotFile: jpegFile }).flush();

    const restartedAgain = createCardStore(kv);
    expect((await restartedAgain.list()).map((card) => [card.clientId, card.state])).toEqual([
      [CONE_ID, "developed"],
      [DUCK_ID, "developed"],
    ]);
  });
});
