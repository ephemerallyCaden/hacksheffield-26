import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import type { ApiClient } from "../api/client";
import type { SnapshotFile } from "../api/finds";
import type { KeyValueStore } from "../identity";
import type { Card, QueuedSnapshot, QueueStore } from "../queue/queue";
import type { NetState } from "../queue/triggers";
import { developOrSave } from "./offline";

const BASE = "http://127.0.0.1:3000";
const CONE_ID = "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c";
const DUCK_ID = "7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const SNAPSHOT_URI = "file:///cache/ImageManipulator/7a1c2d3e.jpg";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

const ONLINE: NetState = { isConnected: true, isInternetReachable: true };

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** What Interact grabbed: the snapshot's URI and its find fields, before the offline decision. */
function grabbed(overrides: Partial<QueuedSnapshot> = {}): Omit<QueuedSnapshot, "offline"> {
  return {
    clientId: DUCK_ID,
    snapshotUri: SNAPSHOT_URI,
    marker: "rubber-duck",
    h3: "89195da49b7ffff",
    takenAt: "2026-11-29T14:05:00Z",
    simulated: true,
    ...overrides,
  };
}

/** Stands in for expo-file-system's `(uri) => new File(uri)`. */
function jpegFile(uri: string): SnapshotFile {
  return new File([JPEG], uri.slice(uri.lastIndexOf("/") + 1), { type: "image/jpeg" });
}

function memoryQueue() {
  const cards = new Map<string, Card>();
  const store: QueueStore = {
    save: async (card) => {
      cards.set(card.clientId, card);
    },
    list: async () => [...cards.values()],
  };
  return { store, add: async (snapshot: QueuedSnapshot) => store.save({ ...snapshot, state: "undeveloped" }) };
}

function deviceStore(): KeyValueStore {
  const backing = new Map([["locals.deviceId", "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f"]]);
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

function clientWith(fetchFn: FetchFn) {
  const fetch = vi.fn(fetchFn);
  const client: ApiClient = { baseUrl: BASE, fetch: fetch as unknown as typeof globalThis.fetch, store: deviceStore() };
  return { client, fetch };
}

/** A phone with no signal: every request fails at once, the ping included. */
const noSignal: FetchFn = async () => {
  throw new TypeError("Network request failed");
};

/** The uploads to `POST /api/finds`, leaving out the `/api/ping` check. */
function findPosts(fetch: ReturnType<typeof clientWith>["fetch"]) {
  return fetch.mock.calls.filter(([url]) => String(url) === `${BASE}/api/finds`);
}

const noWait = vi.fn(async (ms: number) => void ms);

beforeEach(() => {
  vi.stubEnv("EXPO_PUBLIC_APP_SECRET", "test-app-secret-9c41");
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation(() => {});
  }
  noWait.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Interact with no signal (#60)", () => {
  it.each<NetState>([
    { isConnected: false, isInternetReachable: false },
    { isConnected: true, isInternetReachable: false },
  ])("when NetInfo says there's no internet (%o), Interact saves the snapshot in the queue with offline: true, uploads nothing, and the print shows it undeveloped", async (state) => {
    const queue = memoryQueue();
    const { client, fetch } = clientWith(noSignal);

    const screen = await developOrSave(grabbed(), { netState: async () => state, queue, client, snapshotFile: jpegFile, wait: noWait });

    expect(screen).toEqual({ screen: "undeveloped" });
    expect(findPosts(fetch)).toHaveLength(0);
    expect(await queue.store.list()).toEqual([
      expect.objectContaining({ clientId: DUCK_ID, snapshotUri: SNAPSHOT_URI, marker: "rubber-duck", offline: true, state: "undeveloped" }),
    ]);
  });

  it("when the upload fails at the network level, Interact saves the snapshot with offline: true instead of retrying, and the print shows it undeveloped", async () => {
    const queue = memoryQueue();
    const { client, fetch } = clientWith(async () => {
      throw new TypeError("Network request failed");
    });

    const screen = await developOrSave(grabbed(), { netState: async () => ONLINE, queue, client, snapshotFile: jpegFile, wait: noWait });

    expect(screen).toEqual({ screen: "undeveloped" });
    expect(fetch, "one upload, no retries").toHaveBeenCalledTimes(1);
    expect(noWait).not.toHaveBeenCalled();
    expect(await queue.store.list()).toEqual([expect.objectContaining({ clientId: DUCK_ID, offline: true, state: "undeveloped" })]);
  });

  it("a find the server answered `developing` that then loses signal on a retry is saved undeveloped without the Off the Grid bonus", async () => {
    const queue = memoryQueue();
    let answered = false;
    const { client, fetch } = clientWith(async () => {
      if (answered) throw new TypeError("Network request failed");
      answered = true;
      return Response.json({ status: "developing" });
    });

    const screen = await developOrSave(grabbed(), { netState: async () => ONLINE, queue, client, snapshotFile: jpegFile, wait: noWait });

    expect(screen).toEqual({ screen: "undeveloped" });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await queue.store.list()).toEqual([expect.objectContaining({ clientId: DUCK_ID, offline: false, state: "undeveloped" })]);
  });

  it("with internet and an answer from the server, the find develops as before and nothing is queued", async () => {
    const queue = memoryQueue();
    const { client, fetch } = clientWith(async () => Response.json(localCone));

    const screen = await developOrSave(grabbed({ clientId: CONE_ID, marker: "traffic-cone" }), {
      netState: async () => ONLINE,
      queue,
      client,
      snapshotFile: jpegFile,
      wait: noWait,
    });

    expect(screen).toMatchObject({ screen: "popout", local: { localId: "traffic-cone", name: "Conekin" } });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await queue.store.list()).toEqual([]);
  });
});

describe("Off the grid, Interact saves without developing (#443)", () => {
  it("with no internet (NetInfo not connected or not reachable), Interact doesn't start the develop step and saves the snapshot as an off-the-grid print, with no upload; with internet the develop step starts before the upload", async () => {
    for (const state of [
      { isConnected: false, isInternetReachable: false },
      { isConnected: true, isInternetReachable: false },
    ] satisfies NetState[]) {
      const queue = memoryQueue();
      const onDevelop = vi.fn();
      const { client, fetch } = clientWith(noSignal);

      const screen = await developOrSave(grabbed(), { netState: async () => state, queue, client, snapshotFile: jpegFile, wait: noWait, onDevelop });

      expect(onDevelop, `no develop step with ${JSON.stringify(state)}`).not.toHaveBeenCalled();
      expect(findPosts(fetch)).toHaveLength(0);
      expect(screen).toEqual({ screen: "undeveloped" });
      expect(await queue.store.list()).toEqual([expect.objectContaining({ clientId: DUCK_ID, offline: true, state: "undeveloped" })]);
    }

    const order: string[] = [];
    const { client } = clientWith(async () => {
      order.push("upload");
      return Response.json(localCone);
    });
    const screen = await developOrSave(grabbed({ clientId: CONE_ID, marker: "traffic-cone" }), {
      netState: async () => ONLINE,
      queue: memoryQueue(),
      client,
      snapshotFile: jpegFile,
      wait: noWait,
      onDevelop: () => order.push("develop step"),
    });

    expect(order).toEqual(["develop step", "upload"]);
    expect(screen).toMatchObject({ screen: "popout", local: { name: "Conekin" } });
  });

  it("when the upload starts online but gets no answer (a timeout), the find is saved the same way instead of showing \"can't reach the server\"", async () => {
    vi.useFakeTimers();
    try {
      const queue = memoryQueue();
      const onDevelop = vi.fn();
      const { client, fetch } = clientWith(
        (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted.", "AbortError")));
          }),
      );

      const developing = developOrSave(grabbed(), { netState: async () => ONLINE, queue, client, snapshotFile: jpegFile, wait: noWait, onDevelop });
      await vi.advanceTimersByTimeAsync(20_000);
      const screen = await developing;

      expect(onDevelop, "the develop step started: NetInfo said there was internet").toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(screen).toEqual({ screen: "undeveloped" });
      expect(await queue.store.list()).toEqual([expect.objectContaining({ clientId: DUCK_ID, offline: true, state: "undeveloped" })]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("NetInfo is only a hint at Interact (#464)", () => {
  it.each<NetState>([
    { isConnected: false, isInternetReachable: false },
    { isConnected: true, isInternetReachable: false },
  ])("given NetInfo reports no internet (%o) but /api/ping on the client's baseUrl answers within 4 s, Interact uploads and develops the find live, not saved off the grid and not offline: true", async (state) => {
    const queue = memoryQueue();
    const onDevelop = vi.fn();
    const { client, fetch } = clientWith(async (url) =>
      String(url) === `${BASE}/api/ping` ? Response.json({ ok: "pong" }) : Response.json(localCone),
    );

    const screen = await developOrSave(grabbed({ clientId: CONE_ID, marker: "traffic-cone" }), {
      netState: async () => state,
      queue,
      client,
      snapshotFile: jpegFile,
      wait: noWait,
      onDevelop,
    });

    expect(screen).toMatchObject({ screen: "popout", local: { localId: "traffic-cone", name: "Conekin" } });
    expect(onDevelop, "the develop step started").toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]?.[0]), "it asked the server first").toBe(`${BASE}/api/ping`);
    const posts = findPosts(fetch);
    expect(posts).toHaveLength(1);
    expect((posts[0]?.[1]?.body as FormData).get("offline")).not.toBe("true");
    expect(await queue.store.list(), "nothing saved off the grid").toEqual([]);
  });

  it("given NetInfo reports no internet and the ping gets no answer, Interact saves the find off the grid with offline: true after 4 s", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const queue = memoryQueue();
      const { client, fetch } = clientWith(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted.", "AbortError")));
          }),
      );

      let screen: unknown;
      const saving = developOrSave(grabbed(), {
        netState: async () => ({ isConnected: false, isInternetReachable: false }),
        queue,
        client,
        snapshotFile: jpegFile,
        wait: noWait,
      }).then((s) => (screen = s));
      await vi.advanceTimersByTimeAsync(4_000);
      await saving;

      expect(screen).toEqual({ screen: "undeveloped" });
      expect(findPosts(fetch)).toHaveLength(0);
      expect(await queue.store.list()).toEqual([expect.objectContaining({ clientId: DUCK_ID, offline: true, state: "undeveloped" })]);
    } finally {
      vi.useRealTimers();
    }
  });
});
