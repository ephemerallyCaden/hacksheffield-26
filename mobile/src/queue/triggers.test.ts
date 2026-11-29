import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import type { ApiClient } from "../api/client";
import type { SnapshotFile } from "../api/finds";
import type { KeyValueStore } from "../identity";
import { createQueue, scheduleFlush, type Clock, type QueuedSnapshot } from "./queue";
import { createCardStore } from "./store";
import { flushTriggers, type NetState } from "./triggers";

const BASE = "http://127.0.0.1:3000";
const DUCK_ID = "7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function snapshot(overrides: Partial<QueuedSnapshot> = {}): QueuedSnapshot {
  return {
    clientId: DUCK_ID,
    snapshotUri: "file:///cache/ImageManipulator/7a1c2d3e.jpg",
    marker: "rubber-duck",
    h3: "89195da49b7ffff",
    takenAt: "2026-11-29T14:05:00Z",
    simulated: true,
    offline: true,
    ...overrides,
  };
}

function jpegFile(uri: string): SnapshotFile {
  return new File([JPEG], uri.slice(uri.lastIndexOf("/") + 1), { type: "image/jpeg" });
}

/** expo-sqlite's kv-store, in memory. */
function memoryKv(entries: [string, string][] = []): KeyValueStore {
  const backing = new Map(entries);
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

function clientWith(fetchFn: FetchFn) {
  const fetch = vi.fn(fetchFn);
  const client: ApiClient = {
    baseUrl: BASE,
    fetch: fetch as unknown as typeof globalThis.fetch,
    store: memoryKv([["locals.deviceId", "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f"]]),
  };
  return { client, fetch };
}

const isPing = (url: RequestInfo | URL) => String(url).startsWith(`${BASE}/api/ping`);
const pong = async () => Response.json({ ok: "pong" });
const posts = (fetch: ReturnType<typeof clientWith>["fetch"]) => fetch.mock.calls.filter(([url]) => !isPing(url));

/** A clock whose 3 s retry never comes round, so only the trigger under test can flush. */
const stoppedClock: Clock = { setTimeout: () => 0, clearTimeout: () => {} };

/** NetInfo's `addEventListener`, driven by the test. */
function fakeNetInfo() {
  const listeners = new Set<(state: NetState) => void>();
  return {
    listen: (listener: (state: NetState) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    emit: (state: NetState) => listeners.forEach((listener) => listener(state)),
  };
}

const noResume = () => () => {};

/** Lets pending promise chains run; uses the real event loop, never wall-clock time. */
async function drain(rounds = 20) {
  for (let i = 0; i < rounds; i++) await new Promise<void>((resolve) => setImmediate(resolve));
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

describe("the queue's flush triggers (#60)", () => {
  it("when NetInfo regains internet, the queue flushes and the saved snapshot develops", async () => {
    let signal = false;
    const { client, fetch } = clientWith(async (url) => {
      if (!signal) throw new TypeError("Network request failed");
      return isPing(url) ? pong() : Response.json(localCone);
    });
    const store = createCardStore(memoryKv());
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot());
    const netInfo = fakeNetInfo();

    const stop = scheduleFlush({ queue, clock: stoppedClock, events: flushTriggers({ netInfo: netInfo.listen, resume: noResume }) });
    netInfo.emit({ isConnected: false, isInternetReachable: false });
    await drain();
    expect(posts(fetch), "no signal yet").toHaveLength(0);

    signal = true;
    netInfo.emit({ isConnected: true, isInternetReachable: true });
    await drain();

    expect(posts(fetch)).toHaveLength(1);
    expect(await store.list()).toEqual([expect.objectContaining({ clientId: DUCK_ID, state: "developed", result: localCone })]);
    stop();
  });

  it("Develop now starts an upload at once, without waiting for the next retry", async () => {
    const { client, fetch } = clientWith(async (url) => (isPing(url) ? pong() : Response.json(localCone)));
    const store = createCardStore(memoryKv());
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    const triggers = flushTriggers({ netInfo: fakeNetInfo().listen, resume: noResume });
    const stop = scheduleFlush({ queue, clock: stoppedClock, events: triggers });
    await drain();
    await queue.add(snapshot());
    expect(posts(fetch)).toHaveLength(0);

    triggers.developNow();
    await drain();

    expect(posts(fetch)).toHaveLength(1);
    expect(await store.list()).toEqual([expect.objectContaining({ clientId: DUCK_ID, state: "developed" })]);
    stop();
  });
});
