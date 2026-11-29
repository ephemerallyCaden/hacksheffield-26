import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import missResult from "../../../fixtures/find-result/miss.v1.json";
import type { KeyValueStore } from "../identity";
import type { ApiClient } from "../api/client";
import type { SnapshotFile } from "../api/finds";
import { createReconnect } from "../find/reconnect";
import { createQueue, scheduleFlush, type Card, type Clock, type FlushEvents, type FlushTrigger, type QueueStore, type QueuedSnapshot } from "./queue";
import { createCardStore } from "./store";

const BASE = "http://127.0.0.1:3000";
const DEVICE_ID = "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f";
const SECRET = "test-app-secret-9c41";

const CONE_ID = "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c";
const DUCK_ID = "7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const PLANT_ID = "c4d5e6f7-0a1b-4c2d-9e3f-4a5b6c7d8e9f";

const SNAPSHOT_URI = "file:///cache/ImageManipulator/3f2b8c1e.jpg";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function snapshot(overrides: Partial<QueuedSnapshot> = {}): QueuedSnapshot {
  return {
    clientId: CONE_ID,
    snapshotUri: SNAPSHOT_URI,
    marker: "traffic-cone",
    h3: "89195da49b7ffff",
    takenAt: "2026-11-28T14:05:00Z",
    simulated: true,
    offline: true,
    ...overrides,
  };
}

/** Stands in for expo-file-system's `(uri) => new File(uri)`: a file with `bytes()`, `name` and `type`. */
function jpegFile(uri: string): SnapshotFile {
  return new File([JPEG], uri.slice(uri.lastIndexOf("/") + 1), { type: "image/jpeg" });
}

function memoryStore(log: string[] = []): QueueStore & { cards: Map<string, Card> } {
  const cards = new Map<string, Card>();
  return {
    cards,
    save: async (card) => {
      log.push(`save ${card.clientId}`);
      cards.set(card.clientId, card);
    },
    list: async () => [...cards.values()],
    remove: async (clientId) => void cards.delete(clientId),
  };
}

function deviceStore(): KeyValueStore {
  const backing = new Map([["locals.deviceId", DEVICE_ID]]);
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

function isPing(url: RequestInfo | URL): boolean {
  return String(url).startsWith(`${BASE}/api/ping`);
}

const pong = async () => new Response('{"ok":"pong"}', { status: 200, headers: { "Content-Type": "application/json" } });

async function postedFields(init: RequestInit | undefined) {
  const form = (await new Request(`${BASE}/api/finds`, init).formData()) as unknown as { get(name: string): unknown };
  return { clientId: String(form.get("clientId")), offline: form.get("offline") };
}

/** Lets pending promise chains run; uses the real event loop, never wall-clock time. */
async function drain(rounds = 20) {
  for (let i = 0; i < rounds; i++) await new Promise<void>((resolve) => setImmediate(resolve));
}

beforeEach(() => {
  vi.stubEnv("EXPO_PUBLIC_APP_SECRET", SECRET);
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation(() => {});
  }
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("snapshot queue", () => {
  it("queue.add() saves the snapshot to the injected store with its clientId, hex, marker, time and offline flag before any network call", async () => {
    const log: string[] = [];
    const store = memoryStore(log);
    const { client } = clientWith(async (url) => {
      log.push(`fetch ${String(url)}`);
      return isPing(url) ? pong() : Response.json({ status: "developing" });
    });
    const queue = createQueue({ store, client, snapshotFile: jpegFile });

    await queue.add(snapshot());

    expect(log[0]).toBe(`save ${CONE_ID}`);
    const [card] = await store.list();
    expect(card).toMatchObject({
      clientId: CONE_ID,
      h3: "89195da49b7ffff",
      marker: "traffic-cone",
      takenAt: "2026-11-28T14:05:00Z",
      offline: true,
      state: "undeveloped",
    });
  });

  it("when the ping fails (no answer in 4 s), flush() uploads nothing and every queued card stays undeveloped", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = memoryStore();
    const { client, fetch } = clientWith((url, init) => {
      if (!isPing(url)) return Promise.resolve(Response.json(localCone));
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted", "AbortError")));
      });
    });
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot({ clientId: CONE_ID }));
    await queue.add(snapshot({ clientId: DUCK_ID, marker: "rubber-duck" }));

    let done = false;
    const flushing = queue.flush().then(() => (done = true));
    await vi.advanceTimersByTimeAsync(4_000);
    await flushing;

    expect(done).toBe(true);
    const posts = fetch.mock.calls.filter(([url]) => !isPing(url));
    expect(posts).toHaveLength(0);
    expect(fetch.mock.calls.some(([url]) => isPing(url))).toBe(true);
    const cards = await store.list();
    expect(cards).toHaveLength(2);
    expect(cards.every((card) => card.state === "undeveloped")).toBe(true);
  });

  it("when the ping succeeds, flush() uploads each queued snapshot once with offline: true for those taken offline, updates each card from its FindResult, and leaves a developing answer queued", async () => {
    const store = memoryStore();
    const answers: Record<string, unknown> = {
      [CONE_ID]: localCone,
      [DUCK_ID]: missResult,
      [PLANT_ID]: { status: "developing" },
    };
    const { client, fetch } = clientWith(async (url, init) => {
      if (isPing(url)) return pong();
      const { clientId } = await postedFields(init);
      return Response.json(answers[clientId]);
    });
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot({ clientId: CONE_ID, offline: true }));
    await queue.add(snapshot({ clientId: DUCK_ID, marker: "rubber-duck", offline: false }));
    await queue.add(snapshot({ clientId: PLANT_ID, marker: "potted-plant", offline: true }));

    await queue.flush();

    const posts = await Promise.all(fetch.mock.calls.filter(([url]) => !isPing(url)).map(([, init]) => postedFields(init)));
    expect(posts.map((p) => p.clientId).sort()).toEqual([CONE_ID, DUCK_ID, PLANT_ID].sort());
    const byId = Object.fromEntries(posts.map((p) => [p.clientId, p.offline]));
    expect(byId[CONE_ID]).toBe("true");
    expect(byId[PLANT_ID]).toBe("true");
    expect(byId[DUCK_ID]).not.toBe("true");

    const cards = Object.fromEntries((await store.list()).map((card) => [card.clientId, card]));
    expect(cards[CONE_ID]).toMatchObject({ state: "developed", result: { status: "local", local: { localId: "traffic-cone", name: "Conekin" } } });
    expect(cards[DUCK_ID]).toMatchObject({ state: "developed", result: { status: "miss" } });
    expect(cards[PLANT_ID]).toMatchObject({ state: "undeveloped" });
    expect(await queue.size()).toBe(1);
  });

  it("with a flush already running, a second trigger never posts the same clientId twice at once", async () => {
    const store = memoryStore();
    const inFlight = new Map<string, number>();
    const posted: string[] = [];
    let maxConcurrent = 0;
    const releases: (() => void)[] = [];
    const { client } = clientWith(async (url, init) => {
      if (isPing(url)) return pong();
      const { clientId } = await postedFields(init);
      posted.push(clientId);
      inFlight.set(clientId, (inFlight.get(clientId) ?? 0) + 1);
      maxConcurrent = Math.max(maxConcurrent, inFlight.get(clientId) ?? 0);
      await new Promise<void>((resolve) => releases.push(resolve));
      inFlight.set(clientId, (inFlight.get(clientId) ?? 0) - 1);
      return Response.json(localCone);
    });
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot({ clientId: CONE_ID }));
    await queue.add(snapshot({ clientId: DUCK_ID, marker: "rubber-duck" }));

    let settled = 0;
    const first = queue.flush().then(() => settled++);
    await drain();
    expect(posted.length).toBeGreaterThan(0);
    const second = queue.flush().then(() => settled++);
    await drain();

    for (let round = 0; round < 20 && settled < 2; round++) {
      releases.splice(0).forEach((release) => release());
      await drain();
    }
    await Promise.all([first, second]);

    expect(maxConcurrent).toBe(1);
    expect(posted.filter((id) => id === CONE_ID)).toHaveLength(1);
    expect(posted.filter((id) => id === DUCK_ID)).toHaveLength(1);
  });
});

function findPosts(fetch: ReturnType<typeof clientWith>["fetch"]) {
  return fetch.mock.calls.filter(([url]) => !isPing(url));
}

function logged(): string[] {
  return (["log", "info", "warn", "error", "debug"] as const).flatMap((method) =>
    vi.mocked(console[method]).mock.calls.map((args) => args.map(String).join(" ")),
  );
}

describe("snapshot queue after a 4xx upload error", () => {
  it.each([400, 413])("given an upload answered %i, the card is marked failed and flush() no longer posts it", async (status) => {
    const store = memoryStore();
    const { client, fetch } = clientWith(async (url) =>
      isPing(url) ? pong() : Response.json({ error: "snapshot rejected" }, { status }),
    );
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot({ clientId: CONE_ID }));

    await queue.flush();
    expect(findPosts(fetch)).toHaveLength(1);
    const [card] = await store.list();
    expect(card).toMatchObject({ clientId: CONE_ID, state: "failed" });

    await queue.flush();
    await queue.flush();
    expect(findPosts(fetch)).toHaveLength(1);
  });

  it('given a 401, the queue stops flushing and logs "rejected: check APP_SHARED_SECRET"', async () => {
    const store = memoryStore();
    const { client, fetch } = clientWith(async (url) =>
      isPing(url) ? pong() : Response.json({ error: "unauthorized" }, { status: 401 }),
    );
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot({ clientId: CONE_ID }));
    await queue.add(snapshot({ clientId: DUCK_ID, marker: "rubber-duck" }));

    await queue.flush();
    const postsAfterFirst = findPosts(fetch).length;
    expect(postsAfterFirst).toBeGreaterThan(0);
    expect(logged().some((line) => line.includes("rejected: check APP_SHARED_SECRET"))).toBe(true);

    await queue.add(snapshot({ clientId: PLANT_ID, marker: "potted-plant" }));
    await queue.flush();
    await queue.flush();
    expect(findPosts(fetch)).toHaveLength(postsAfterFirst);
  });
});

describe("snapshot queue with a lost snapshot file (#60)", () => {
  it("a queued snapshot whose file is gone is marked failed and never uploaded, instead of retrying for ever", async () => {
    const store = memoryStore();
    const { client, fetch } = clientWith(async (url) => (isPing(url) ? pong() : Response.json(localCone)));
    const queue = createQueue({ store, client, snapshotFile: () => null });
    await queue.add(snapshot({ clientId: CONE_ID }));

    await queue.flush();
    await queue.flush();

    expect(findPosts(fetch)).toHaveLength(0);
    expect(await store.list()).toEqual([expect.objectContaining({ clientId: CONE_ID, state: "failed" })]);
    expect(await queue.size()).toBe(0);
  });
});

describe("snapshot queue upload body (#304)", () => {
  it("the multipart body flush() hands to fetch has a File-like snapshot part with bytes, name and type, never a bare { uri }", async () => {
    const store = memoryStore();
    const { client, fetch } = clientWith(async (url) => (isPing(url) ? pong() : Response.json(localCone)));
    const snapshotFile = vi.fn(jpegFile);
    const queue = createQueue({ store, client, snapshotFile });
    await queue.add(snapshot({ clientId: CONE_ID, snapshotUri: SNAPSHOT_URI }));

    await queue.flush();

    expect(snapshotFile).toHaveBeenCalledWith(SNAPSHOT_URI);
    const posts = findPosts(fetch);
    expect(posts).toHaveLength(1);
    const body = posts[0][1]?.body;
    expect(body).toBeInstanceOf(FormData);
    const part = (body as FormData).get("snapshot") as unknown as { name?: unknown; type?: unknown; bytes?: () => Promise<Uint8Array> };
    expect(typeof part, "a file part, not a stringified { uri }").toBe("object");
    expect(part.name).toMatch(/\.jpg$/);
    expect(part.type).toBe("image/jpeg");
    expect(typeof part.bytes).toBe("function");
    expect(await part.bytes?.()).toEqual(JPEG);
  });
});

describe("snapshot queue, one upload at a time (#464)", () => {
  it("given two saved prints, when the queue flushes, they upload one at a time, never concurrently", async () => {
    const store = memoryStore();
    const posted: string[] = [];
    let uploading = 0;
    let mostAtOnce = 0;
    const releases: (() => void)[] = [];
    const { client } = clientWith(async (url, init) => {
      if (isPing(url)) return pong();
      const { clientId } = await postedFields(init);
      posted.push(clientId);
      uploading++;
      mostAtOnce = Math.max(mostAtOnce, uploading);
      await new Promise<void>((resolve) => releases.push(resolve));
      uploading--;
      return Response.json(localCone);
    });
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot({ clientId: CONE_ID }));
    await queue.add(snapshot({ clientId: DUCK_ID, marker: "rubber-duck" }));

    let done = false;
    const flushing = queue.flush().then(() => (done = true));
    for (let round = 0; round < 20 && !done; round++) {
      await drain();
      releases.splice(0).forEach((release) => release());
    }
    await flushing;

    expect([...posted].sort()).toEqual([CONE_ID, DUCK_ID].sort());
    expect(mostAtOnce, "uploads in flight at once").toBe(1);
  });

  it("given two overlapping flushes, when the second one's ping returns after the first uploaded a card and the player revealed it, the second doesn't upload it again or overwrite its poppedOut", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const store = createCardStore(deviceStore());
    const pings: (() => void)[] = [];
    const { client, fetch } = clientWith((url) => {
      if (!isPing(url)) return Promise.resolve(Response.json(localCone));
      return new Promise<Response>((resolve) => pings.push(() => void pong().then(resolve)));
    });
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot({ clientId: CONE_ID }));
    const reconnect = createReconnect(store);

    const first = queue.flush();
    const second = queue.flush();
    await drain();
    expect(pings, "both flushes wait on their ping").toHaveLength(2);

    pings[0]?.();
    await first;
    expect(await store.list()).toEqual([expect.objectContaining({ clientId: CONE_ID, state: "developed" })]);
    reconnect.develop(CONE_ID);
    expect(await reconnect.reveal(), "the player reveals its Local").toBe(true);
    reconnect.done();

    pings[1]?.();
    await second;

    expect(findPosts(fetch), "the server got the find once").toHaveLength(1);
    expect(await store.list()).toEqual([expect.objectContaining({ clientId: CONE_ID, state: "developed", poppedOut: true })]);
  });
});

function fakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const clock: Clock = {
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout: (handle) => {
      timers.delete(handle as number);
    },
  };
  async function advance(ms: number) {
    const target = now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      now = due[1].at;
      due[1].fn();
      await drain();
    }
    now = target;
    await drain();
  }
  return { clock, advance };
}

function fakeEvents() {
  const listeners = new Map<FlushTrigger, Set<() => void>>();
  const events: FlushEvents = {
    on: (trigger, listener) => {
      const set = listeners.get(trigger) ?? new Set();
      set.add(listener);
      listeners.set(trigger, set);
      return () => set.delete(listener);
    },
  };
  const emit = (trigger: FlushTrigger) => listeners.get(trigger)?.forEach((listener) => listener());
  return { events, emit };
}

describe("scheduleFlush", () => {
  it("flushes on start, on a connectivity change, on resume, every 3 s while the queue isn't empty, and on Develop now", async () => {
    const { clock, advance } = fakeClock();
    const { events, emit } = fakeEvents();
    let pending = 0;
    const flush = vi.fn(async () => {});
    const queue = { flush, size: async () => pending };

    const stop = scheduleFlush({ queue, clock, events });
    await drain();
    expect(flush, "on start").toHaveBeenCalledTimes(1);

    emit("connectivity");
    await drain();
    expect(flush, "on a connectivity change").toHaveBeenCalledTimes(2);

    emit("resume");
    await drain();
    expect(flush, "on resume").toHaveBeenCalledTimes(3);

    emit("developNow");
    await drain();
    expect(flush, "on Develop now").toHaveBeenCalledTimes(4);

    await advance(9_000);
    expect(flush, "no periodic flush while the queue is empty").toHaveBeenCalledTimes(4);

    pending = 2;
    emit("developNow");
    await drain();
    expect(flush).toHaveBeenCalledTimes(5);
    await advance(3_000);
    expect(flush, "3 s later, with the queue not empty").toHaveBeenCalledTimes(6);
    await advance(3_000);
    expect(flush, "another 3 s later").toHaveBeenCalledTimes(7);

    pending = 0;
    await advance(3_000);
    const afterEmptied = flush.mock.calls.length;
    await advance(9_000);
    expect(flush, "stops once the queue is empty").toHaveBeenCalledTimes(afterEmptied);

    stop();
  });

  it("After a 401, advancing the injected clock by 9 s causes no more flush() calls", async () => {
    const { clock, advance } = fakeClock();
    const { events } = fakeEvents();
    const store = memoryStore();
    const { client, fetch } = clientWith(async (url) =>
      isPing(url) ? pong() : Response.json({ error: "unauthorized" }, { status: 401 }),
    );
    const queue = createQueue({ store, client, snapshotFile: jpegFile });
    await queue.add(snapshot({ clientId: CONE_ID }));
    await queue.add(snapshot({ clientId: DUCK_ID, marker: "rubber-duck" }));
    const flush = vi.spyOn(queue, "flush");

    const stop = scheduleFlush({ queue, clock, events });
    await drain();
    expect(findPosts(fetch).length, "the first flush got its 401").toBeGreaterThan(0);
    const afterRejected = flush.mock.calls.length;

    await advance(9_000);
    expect(flush).toHaveBeenCalledTimes(afterRejected);

    stop();
  });
});
