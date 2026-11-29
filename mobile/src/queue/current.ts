import NetInfo from "@react-native-community/netinfo";
import { File } from "expo-file-system";
import Storage from "expo-sqlite/kv-store";
import { AppState } from "react-native";
import type { ApiClient } from "../api/client";
import { createQueue, scheduleFlush, type Clock, type SnapshotQueue } from "./queue";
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
 * The offline queue (#60), once for the app: its cards live in expo-sqlite's kv-store, so a snapshot saved with no
 * signal survives a restart. Module scope, like `mapSession`: AR mode and the journal both read it. Saving a snapshot
 * flushes at once, which starts the 3 s retries while it waits.
 */
export const savedCards = createCardStore(Storage);
const queue = createQueue({ store: savedCards, client: apiClient, snapshotFile });
export const offlineQueue: SnapshotQueue = {
  ...queue,
  async add(snapshot) {
    await queue.add(snapshot);
    triggers.developNow();
  },
};

/** NetInfo's connectivity state now. */
export const netState = (): Promise<NetState> => NetInfo.fetch();

/** The journal's Develop now: flushes the queue at once. */
export const flushNow = () => triggers.developNow();

/** Flushes on start, when NetInfo regains internet, on resume, every 3 s while cards wait, and on `flushNow`. Returns its stop. */
export function startFlushing(): () => void {
  return scheduleFlush({ queue: offlineQueue, clock, events: triggers });
}
