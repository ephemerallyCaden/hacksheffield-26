import NetInfo from "@react-native-community/netinfo";
import { Directory, File, Paths } from "expo-file-system";
import Storage from "expo-sqlite/kv-store";
import { AppState } from "react-native";
import type { ApiClient } from "../api/client";
import { createReconnect } from "../find/reconnect";
import { clearSavedPrints } from "./clear";
import { createQueue, scheduleFlush, type Clock, type QueuedSnapshot, type SnapshotQueue } from "./queue";
import { createCardStore } from "./store";
import { flushTriggers, type NetState } from "./triggers";

/** The API client finds go through, from Interact and from the queue. */
export const apiClient: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

/** Expo's fetch uploads a form part only as a Blob or an object with `bytes()`, such as expo-file-system's File. */
export const snapshotFile = (uri: string) => new File(uri);

/** Deletes a saved snapshot's file, if it's still there. */
function deleteSnapshot(uri: string) {
  const file = snapshotFile(uri);
  if (file.exists) file.delete();
}

/** Queued snapshots live in the document directory: Android may clear the cache directory the grab is saved in. */
const SAVED_SNAPSHOTS = new Directory(Paths.document, "saved-snapshots");

/** Copies a snapshot being queued into the document directory; if that fails it stays where it is, with a log line (C2). */
async function keepSnapshot(snapshot: QueuedSnapshot): Promise<QueuedSnapshot> {
  try {
    SAVED_SNAPSHOTS.create({ idempotent: true });
    const source = new File(snapshot.snapshotUri);
    const kept = new File(SAVED_SNAPSHOTS, source.name);
    await source.copy(kept);
    return { ...snapshot, snapshotUri: kept.uri };
  } catch (error) {
    console.warn(`queue: could not copy the snapshot for find ${snapshot.clientId} out of the cache (${String(error)}); keeping it there`);
    return snapshot;
  }
}

const triggers = flushTriggers({
  netInfo: (listener) => NetInfo.addEventListener(listener),
  resume: (listener) => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") listener();
    });
    return () => subscription.remove();
  },
});

const clock: Clock = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * The offline queue (#60), once for the app: its cards live in expo-sqlite's kv-store and its snapshots in the document
 * directory, so a snapshot saved with no signal survives a restart. Module scope, like `mapSession`: AR mode, the
 * journal and the reconnect sheet all read it. Releasing a snapshot Interact held (#481) flushes at once, which starts
 * the 3 s retries while it waits; one whose file is gone is marked failed.
 */
export const savedCards = createCardStore(Storage);
const queue = createQueue({
  store: savedCards,
  client: apiClient,
  snapshotFile: (uri) => {
    const file = snapshotFile(uri);
    return file.exists ? file : null;
  },
  keepSnapshot,
});
export const offlineQueue: SnapshotQueue = {
  ...queue,
  async hold(snapshot) {
    const held = await queue.hold(snapshot);
    return {
      ...held,
      async drop() {
        await held.drop();
        deleteSnapshot(held.snapshot.snapshotUri);
      },
      release() {
        held.release();
        triggers.developNow();
      },
    };
  },
};

/**
 * The saved prints that come back with signal, to develop wherever the player is (#443): the app shell, AR mode and the
 * journal share it. Its Later is remembered in the same kv-store (#466).
 */
export const reconnect = createReconnect(savedCards, Storage);

/** Debug's Clear saved prints (#466): every queued card and its snapshot file go; the device id and the map stay. */
export const clearPrints = () => clearSavedPrints(savedCards, deleteSnapshot);

/** NetInfo's connectivity state now. */
export const netState = (): Promise<NetState> => NetInfo.fetch();

/** Flushes on start, when NetInfo regains internet, on resume, every 3 s while cards wait, and when a snapshot is saved. Returns its stop. */
export function startFlushing(): () => void {
  return scheduleFlush({ queue: offlineQueue, clock, events: triggers });
}
