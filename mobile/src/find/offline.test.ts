import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import type { ApiClient } from "../api/client";
import type { SnapshotFile } from "../api/finds";
import { collectionCards } from "../collection/cards";
import type { KeyValueStore } from "../identity";
import { createQueue, type Card, type QueuedSnapshot, type QueueStore } from "../queue/queue";
import { createCardStore } from "../queue/store";
import type { NetState } from "../queue/triggers";
import { developOrSave } from "./offline";
import { createReconnect } from "./reconnect";

const BASE = "http://127.0.0.1:3000";
const CONE_ID = "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c";
const DUCK_ID = "7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const SNAPSHOT_URI = "file:///cache/ImageManipulator/7a1c2d3e.jpg";
/** Where the queue keeps the snapshot: the document directory, which Android doesn't clear. */
const KEPT_URI = "file:///data/files/saved-snapshots/7a1c2d3e.jpg";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

const ONLINE: NetState = { isConnected: true, isInternetReachable: true };
const NO_INTERNET: NetState = { isConnected: false, isInternetReachable: false };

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

/** The app's queue over an in-memory store, its snapshots saved where they are; these tests never flush it. */
function memoryQueue() {
  const cards = new Map<string, Card>();
  const store: QueueStore = {
    save: async (card) => {
      cards.set(card.clientId, card);
    },
    list: async () => [...cards.values()],
    remove: async (clientId) => void cards.delete(clientId),
  };
  return { store, ...createQueue({ store, client: clientWith(noSignal).client, snapshotFile: jpegFile }) };
}

/** expo-sqlite's kv-store, in memory: it outlives the stores built on it, as the database outlives the app. */
function memoryKv(entries: [string, string][] = []): KeyValueStore {
  const backing = new Map(entries);
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

function deviceStore(): KeyValueStore {
  return memoryKv([["locals.deviceId", "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f"]]);
}

/**
 * The phone's files: the grab lands in the cache (`SNAPSHOT_URI`), which Android may clear, and the queue's
 * `keepSnapshot` copies it into the document directory (`KEPT_URI`), as current.ts's does.
 */
function phoneFiles() {
  const files = new Set([SNAPSHOT_URI]);
  return {
    keepSnapshot: async (snapshot: QueuedSnapshot): Promise<QueuedSnapshot> => {
      files.add(KEPT_URI);
      return { ...snapshot, snapshotUri: KEPT_URI };
    },
    /** The queue's `snapshotFile`: `null` once the file is gone. */
    snapshotFile: (uri: string) => (files.has(uri) ? jpegFile(uri) : null),
    /** The queue's `deleteSnapshot`, for a dropped card. */
    deleteSnapshot: (uri: string) => void files.delete(uri),
    /** What a restart can do: Android clears the cache. */
    clearCache: () => void files.delete(SNAPSHOT_URI),
  };
}

/** The app as current.ts builds it over `kv`: the card store, the queue over it, and the reconnect sheet (#443) over the same cards. */
async function startApp(kv: KeyValueStore, client: ApiClient, files: ReturnType<typeof phoneFiles>) {
  const store = createCardStore(kv);
  const queue = createQueue({
    store,
    client,
    snapshotFile: files.snapshotFile,
    keepSnapshot: files.keepSnapshot,
    deleteSnapshot: files.deleteSnapshot,
  });
  const reconnect = createReconnect(store);
  await store.list();
  return { store, queue, reconnect };
}

/** A promise the test settles by hand. */
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

/** Lets pending promise chains run; uses the real event loop, never wall-clock time. */
async function drain(rounds = 20) {
  for (let i = 0; i < rounds; i++) await new Promise<void>((resolve) => setImmediate(resolve));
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

const isPing = (url: RequestInfo | URL) => String(url) === `${BASE}/api/ping`;

/** The server back on the grid: the ping answers, and every find develops into the cone's Local. */
const server: FetchFn = async (url) => (isPing(url) ? Response.json({ ok: "pong" }) : Response.json(localCone));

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
    await queue.revealed(CONE_ID);
    expect(collectionCards(await queue.store.list()).saved, "nothing waits in the queue").toEqual([]);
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
    await queue.revealed(CONE_ID);
    expect(collectionCards(await queue.store.list()).saved, "nothing saved off the grid").toEqual([]);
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

describe("Interact saves the snapshot to the queue before any network call (#481)", () => {
  /** A request that never gets an answer: the app is killed while it waits. */
  const hang: FetchFn = () => new Promise<Response>(() => {});
  const stillDeveloping: FetchFn = async () => Response.json({ status: "developing" });

  it('given Interact on a "!", the snapshot file is copied to the document directory and its card written to the queue store before the NetInfo check, the ping or the upload starts', async () => {
    const files = phoneFiles();
    const store = createCardStore(memoryKv());
    const order: string[] = [];
    const { client } = clientWith(async (url, init) => {
      order.push(isPing(url) ? "ping" : "upload");
      return server(url, init);
    });
    const queue = createQueue({
      store,
      client,
      snapshotFile: files.snapshotFile,
      keepSnapshot: (snapshot) => {
        order.push("copy");
        return files.keepSnapshot(snapshot);
      },
    });
    let atNetInfo: Card[] = [];

    const screen = await developOrSave(grabbed({ clientId: CONE_ID, marker: "traffic-cone" }), {
      netState: async () => {
        order.push("NetInfo");
        atNetInfo = await store.list();
        return NO_INTERNET;
      },
      queue,
      client,
      snapshotFile: jpegFile,
      wait: noWait,
    });

    expect(order).toEqual(["copy", "NetInfo", "ping", "upload"]);
    expect(atNetInfo, "the card, with the kept snapshot, is saved when NetInfo is asked").toEqual([
      expect.objectContaining({ clientId: CONE_ID, snapshotUri: KEPT_URI, state: "undeveloped" }),
    ]);
    expect(screen).toMatchObject({ screen: "popout", local: { name: "Conekin" } });
  });

  it("a successful live upload then marks that same card developed: one card, and a queue flush during the upload doesn't upload it a second time", async () => {
    const answer = deferred();
    let uploads = 0;
    const { client, fetch } = clientWith(async (url, init) => {
      if (!isPing(url) && uploads++ === 0) await answer.promise;
      return server(url, init);
    });
    const { store, queue } = await startApp(memoryKv(), client, phoneFiles());

    const developing = developOrSave(grabbed({ clientId: CONE_ID, marker: "traffic-cone" }), {
      netState: async () => ONLINE,
      queue,
      client,
      snapshotFile: jpegFile,
      wait: noWait,
    });
    await drain();
    expect(findPosts(fetch), "the live upload is under way").toHaveLength(1);
    await queue.flush();
    answer.resolve();

    expect(await developing).toMatchObject({ screen: "popout", local: { name: "Conekin" } });
    await queue.flush();
    expect(findPosts(fetch), "the server got the find once").toHaveLength(1);
    expect(await store.list()).toEqual([
      expect.objectContaining({ clientId: CONE_ID, state: "developed", offline: false, result: expect.objectContaining({ status: "local" }) }),
    ]);
  });

  it.each([
    { during: "the ping, which the server then answers", netInfo: NO_INTERNET, answer: () => Response.json({ ok: "pong" }) },
    { during: "the upload, which the server answers `developing`", netInfo: ONLINE, answer: () => Response.json({ status: "developing" }) },
    { during: "the upload, which the server answers with the Local", netInfo: ONLINE, answer: () => Response.json(localCone) },
  ])("given the player leaves AR during $during, the card and its snapshot stay on the phone, and back online it comes up on the reconnect sheet", async ({ netInfo, answer }) => {
    const first = deferred();
    let requests = 0;
    const { client, fetch } = clientWith(async (url, init) => {
      if (requests++ > 0) return server(url, init);
      await first.promise;
      return answer();
    });
    const { store, queue, reconnect } = await startApp(memoryKv(), client, phoneFiles());
    const leaving = new AbortController();

    const developing = developOrSave(grabbed(), {
      netState: async () => netInfo,
      queue,
      client,
      snapshotFile: jpegFile,
      wait: noWait,
      signal: leaving.signal,
    });
    await drain();
    expect(fetch, "the ping or the upload is under way").toHaveBeenCalledTimes(1);
    leaving.abort();
    first.resolve();
    await developing;

    expect(await store.list(), "the server answered, so no Off the Grid bonus").toEqual([
      expect.objectContaining({ clientId: DUCK_ID, snapshotUri: KEPT_URI, offline: false }),
    ]);
    await queue.flush();
    expect(reconnect.view()).toMatchObject({
      show: "sheet",
      title: "1 print ready to develop",
      prints: [{ clientId: DUCK_ID, state: "developed" }],
    });
  });

  it.each([
    { during: "the ping", netInfo: NO_INTERNET, live: hang, offline: true },
    { during: "the upload", netInfo: ONLINE, live: hang, offline: true },
    { during: "the develop step", netInfo: ONLINE, live: stillDeveloping, offline: false },
  ])("given the app is killed during $during, when it next runs the card and its snapshot file are still there, and back online it comes up on the reconnect sheet", async ({ during, netInfo, live, offline }) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const kv = memoryKv();
      const files = phoneFiles();
      const killed = clientWith(live);
      const app = await startApp(kv, killed.client, files);
      void developOrSave(grabbed(), {
        netState: async () => netInfo,
        queue: app.queue,
        client: killed.client,
        snapshotFile: jpegFile,
        wait: () => new Promise<void>(() => {}),
      });
      await drain();
      expect(killed.fetch, `the app is killed during ${during}`).toHaveBeenCalledTimes(1);

      // Nothing in memory survives the kill, and Android has cleared the cache.
      files.clearCache();
      const { client } = clientWith(server);
      const restarted = await startApp(kv, client, files);

      expect(await restarted.store.list()).toEqual([
        expect.objectContaining({ clientId: DUCK_ID, snapshotUri: KEPT_URI, state: "undeveloped", offline }),
      ]);
      expect(files.snapshotFile(KEPT_URI), "its snapshot file").not.toBeNull();
      await restarted.queue.flush();
      expect(restarted.reconnect.view()).toMatchObject({
        show: "sheet",
        title: "1 print ready to develop",
        prints: [{ clientId: DUCK_ID, offline }],
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('given a live online find that develops and pops out in AR, its card is marked revealed, so it never shows on the reconnect sheet or in "Saved off the grid" afterwards', async () => {
    const kv = memoryKv();
    const files = phoneFiles();
    const { client, fetch } = clientWith(server);
    const app = await startApp(kv, client, files);

    const screen = await developOrSave(grabbed({ clientId: CONE_ID, marker: "traffic-cone" }), {
      netState: async () => ONLINE,
      queue: app.queue,
      client,
      snapshotFile: jpegFile,
      wait: noWait,
      signal: new AbortController().signal,
    });

    expect(screen).toMatchObject({ screen: "popout", local: { name: "Conekin" } });
    await app.queue.revealed(CONE_ID);
    expect(await app.store.list(), "the card is marked revealed").toEqual([
      expect.objectContaining({ clientId: CONE_ID, state: "developed", poppedOut: true }),
    ]);
    await app.queue.flush();
    expect(app.reconnect.view()).toEqual({ show: "none" });
    expect(collectionCards(await app.store.list()).saved).toEqual([]);

    const restarted = await startApp(kv, client, files);
    await restarted.queue.flush();
    expect(restarted.reconnect.view(), "after a restart").toEqual({ show: "none" });
    expect(collectionCards(await restarted.store.list()).saved).toEqual([]);
    expect(findPosts(fetch), "and it's never uploaded again").toHaveLength(1);
  });

  it("given a live find the server answers with a Local, when the player leaves AR or the app is killed before the Local pops out, its card comes up on the reconnect sheet", async () => {
    const kv = memoryKv();
    const files = phoneFiles();
    const { client } = clientWith(server);
    const app = await startApp(kv, client, files);
    const leaving = new AbortController();
    app.reconnect.setBusy(true);

    const screen = await developOrSave(grabbed({ clientId: CONE_ID, marker: "traffic-cone" }), {
      netState: async () => ONLINE,
      queue: app.queue,
      client,
      snapshotFile: jpegFile,
      wait: noWait,
      signal: leaving.signal,
    });
    expect(screen).toMatchObject({ screen: "popout", local: { name: "Conekin" } });
    expect(app.reconnect.view(), "the sheet waits while AR mode runs the find").toEqual({ show: "none" });

    // The print is still developing on screen, so the Local hasn't popped out, when AR mode closes.
    leaving.abort();
    app.reconnect.setBusy(false);
    const sheet = { show: "sheet", title: "1 print ready to develop", prints: [{ clientId: CONE_ID }] };
    expect(app.reconnect.view()).toMatchObject(sheet);

    const restarted = await startApp(kv, client, files);
    expect(restarted.reconnect.view(), "or the app is killed and relaunched").toMatchObject(sheet);
  });

  it.each([400, 413])('given the server refuses a find live (%i), its card is dropped: it never shows on the reconnect sheet or in "Saved off the grid", and the queue doesn\'t upload it again', async (status) => {
    const { client, fetch } = clientWith(async (url) =>
      isPing(url) ? Response.json({ ok: "pong" }) : Response.json({ error: "snapshot refused" }, { status }),
    );
    const files = phoneFiles();
    const app = await startApp(memoryKv(), client, files);

    const screen = await developOrSave(grabbed(), { netState: async () => ONLINE, queue: app.queue, client, snapshotFile: jpegFile, wait: noWait });
    expect(screen).toMatchObject({ screen: "unreachable" });

    await app.queue.flush();
    expect(findPosts(fetch), "only the live upload").toHaveLength(1);
    expect(collectionCards(await app.store.list()).saved).toEqual([]);
    expect(app.reconnect.view()).toEqual({ show: "none" });
    expect(files.snapshotFile(KEPT_URI), "its kept snapshot is deleted").toBeNull();
  });

  it("given the server rejects a find live (401: the app's shared secret is wrong), its card and its kept snapshot stay saved for the queue, which keeps it through its own 401", async () => {
    const { client, fetch } = clientWith(async (url) =>
      isPing(url) ? Response.json({ ok: "pong" }) : Response.json({ error: "Missing or wrong X-App-Secret" }, { status: 401 }),
    );
    const files = phoneFiles();
    const app = await startApp(memoryKv(), client, files);

    const screen = await developOrSave(grabbed(), { netState: async () => ONLINE, queue: app.queue, client, snapshotFile: jpegFile, wait: noWait });
    expect(screen).toMatchObject({ screen: "unreachable" });

    expect(await app.queue.flush(), "the queue's own upload gets the 401 and stops").toBe("rejected");
    expect(findPosts(fetch)).toHaveLength(2);
    expect(await app.store.list(), "the server answered, so no Off the Grid bonus").toEqual([
      expect.objectContaining({ clientId: DUCK_ID, snapshotUri: KEPT_URI, state: "undeveloped", offline: false }),
    ]);
    expect(files.snapshotFile(KEPT_URI), "its kept snapshot").not.toBeNull();
  });
});

describe("A Local the server answered is revealed only when AR pops it out (#481, review r1.1)", () => {
  it.each([
    { before: "the player leaves AR", restart: false },
    { before: "the app is killed", restart: true },
  ])("given the server answers with the Local while AR is open, but $before before it pops out, the print still comes up on the reconnect sheet", async ({ restart }) => {
    const kv = memoryKv();
    const files = phoneFiles();
    const { client, fetch } = clientWith(server);
    const app = await startApp(kv, client, files);
    const leaving = new AbortController();
    app.reconnect.setBusy(true);

    const screen = await developOrSave(grabbed({ clientId: CONE_ID, marker: "traffic-cone" }), {
      netState: async () => ONLINE,
      queue: app.queue,
      client,
      snapshotFile: jpegFile,
      wait: noWait,
      signal: leaving.signal,
    });
    expect(screen, "AR still shows the print developing").toMatchObject({ screen: "popout", local: { name: "Conekin" } });
    expect(app.reconnect.view(), "the sheet waits while AR runs the find").toEqual({ show: "none" });

    // Leaving AR aborts its signal and frees the sheet (ArScreen's unmount); a kill keeps only what's in the kv-store.
    leaving.abort();
    app.reconnect.setBusy(false);
    const after = restart ? await startApp(kv, client, files) : app;
    await after.queue.flush();

    expect(after.reconnect.view()).toMatchObject({
      show: "sheet",
      title: "1 print ready to develop",
      prints: [{ clientId: CONE_ID, state: "developed", result: { status: "local" } }],
    });
    expect(findPosts(fetch), "the server got the find once").toHaveLength(1);
  });
});
