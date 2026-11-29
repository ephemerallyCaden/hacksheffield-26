import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import type { FindResult } from "../../../contracts/find-result";
import type { ApiClient } from "../api/client";
import type { SnapshotFile } from "../api/finds";
import type { KeyValueStore } from "../identity";
import type { Card, QueuedSnapshot, QueueStore } from "../queue/queue";
import type { NetState } from "../queue/triggers";
import { developOrSave, nextPopout } from "./offline";

const BASE = "http://127.0.0.1:3000";
const CONE_ID = "3f2b8c1e-6a4d-4e9b-9c7a-1d2e3f4a5b6c";
const DUCK_ID = "7a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const PLANT_ID = "c4d5e6f7-0a1b-4c2d-9e3f-4a5b6c7d8e9f";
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
    const { client, fetch } = clientWith(async () => Response.json(localCone));

    const screen = await developOrSave(grabbed(), { netState: async () => state, queue, client, snapshotFile: jpegFile, wait: noWait });

    expect(screen).toEqual({ screen: "undeveloped" });
    expect(fetch).not.toHaveBeenCalled();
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

describe("a find that developed off the grid (#60)", () => {
  const cone = localCone.local as NonNullable<FindResult["local"]>;
  const rareDuck: NonNullable<FindResult["local"]> = { ...cone, localId: "rubber-duck", name: "Quackle", tier: "rare" };
  const developedDuck: Card = {
    ...grabbed(),
    offline: true,
    state: "developed",
    result: { status: "local", local: rareDuck },
  };
  const poppedCone: Card = {
    ...grabbed({ clientId: CONE_ID, marker: "traffic-cone" }),
    offline: true,
    state: "developed",
    result: { status: "local", local: { ...cone, tier: "uncommon" } },
    poppedOut: true,
  };
  const waitingPlant: Card = { ...grabbed({ clientId: PLANT_ID, marker: "potted-plant" }), offline: true, state: "undeveloped" };

  it("pops its Local out on its \"!\" with the tier it developed with (offline +1), once, and not while its \"!\" isn't placed", () => {
    const cards = [poppedCone, waitingPlant, developedDuck];

    expect(nextPopout(cards, ["traffic-cone", "potted-plant", "rubber-duck"])).toEqual({
      card: developedDuck,
      local: rareDuck,
    });
    expect(nextPopout(cards, ["traffic-cone", "potted-plant"]), "the duck's \"!\" isn't placed").toBeUndefined();
    expect(nextPopout([poppedCone, waitingPlant], ["traffic-cone", "potted-plant"]), "popped and undeveloped cards").toBeUndefined();
  });
});
