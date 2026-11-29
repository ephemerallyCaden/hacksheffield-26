import type { FindResult } from "../../../contracts/find-result";
import type { ApiClient } from "../api/client";
import { uploadFind, type FindInput, type SnapshotFile } from "../api/finds";

/**
 * A snapshot as the queue keeps it: everything `uploadFind` sends, with the snapshot as its `file://` URI
 * (a string the on-device store keeps across restarts), plus whether it was taken with no signal.
 */
export type QueuedSnapshot = Omit<FindInput, "snapshot"> & { snapshotUri: string; offline: boolean };

/**
 * A card in the collection: `undeveloped` until the server answers with anything but `developing`,
 * or `failed` once the server refuses the snapshot (400/413) or its file is gone, and it will never be uploaded again.
 * A developed card comes up to develop back on the grid; its Local is revealed once, and it is then `poppedOut` (#443).
 */
export type Card =
  | (QueuedSnapshot & { state: "undeveloped" })
  | (QueuedSnapshot & { state: "developed"; result: FindResult; poppedOut?: boolean })
  | (QueuedSnapshot & { state: "failed" });

/** The on-device store (SQLite on the phone, #60). `save` inserts or replaces the card with the same `clientId`. */
export type QueueStore = {
  save(card: Card): Promise<void>;
  list(): Promise<Card[]>;
};

export type SnapshotQueue = {
  /** Saves the snapshot as an `undeveloped` card before any network call. */
  add(snapshot: QueuedSnapshot): Promise<void>;
  /**
   * Pings `/api/ping` (4 s timeout); if it answers, uploads each undeveloped card once.
   * A 400/413 marks that card `failed`; a 401 stops every later flush until the app restarts.
   */
  flush(): Promise<void>;
  /** How many cards are still undeveloped. */
  size(): Promise<number>;
  /** True once a 401 has stopped every later flush. */
  isRejected(): boolean;
};

const PING_TIMEOUT_MS = 4_000;
const FLUSH_EVERY_MS = 3_000;

/** The live online check (SPEC.md → Offline mechanics): the OS's connectivity flag is only a hint. */
async function ping(client: ApiClient): Promise<boolean> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(false);
    }, PING_TIMEOUT_MS);
  });
  const request = client
    .fetch(`${client.baseUrl}/api/ping`, { method: "GET", signal: controller.signal })
    .then((res) => res.ok)
    .catch(() => false);
  try {
    return await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function createQueue(deps: {
  store: QueueStore;
  client: ApiClient;
  /**
   * Opens a queued snapshot's URI as a file Expo's fetch can upload (expo-file-system's `new File(uri)`), or `null`
   * when the file is gone.
   */
  snapshotFile: (uri: string) => SnapshotFile | null;
}): SnapshotQueue {
  const { store, client, snapshotFile } = deps;
  const inFlight = new Set<string>();
  let rejected = false;

  async function upload(card: QueuedSnapshot): Promise<void> {
    const snapshot = snapshotFile(card.snapshotUri);
    if (!snapshot) {
      console.warn(`queue: the snapshot for find ${card.clientId} is gone (${card.snapshotUri}); marking it failed`);
      await store.save({ ...card, state: "failed" });
      return;
    }
    const outcome = await uploadFind({ ...card, snapshot }, client);
    if (outcome.kind === "error") {
      if (outcome.reason === "rejected") {
        rejected = true;
        return;
      }
      await store.save({ ...card, state: "failed" });
      return;
    }
    if (outcome.kind !== "result" || outcome.result.status === "developing") return;
    await store.save({ ...card, state: "developed", result: outcome.result });
  }

  return {
    async add(snapshot) {
      await store.save({ ...snapshot, state: "undeveloped" });
    },

    async flush() {
      if (rejected) return;
      const waiting = (await store.list()).filter((card) => card.state === "undeveloped" && !inFlight.has(card.clientId));
      if (waiting.length === 0) return;
      if (!(await ping(client))) {
        console.warn(`offline: ping got no answer within ${PING_TIMEOUT_MS / 1000} s; ${waiting.length} snapshot(s) stay queued`);
        return;
      }
      if (rejected) return;
      const claimed = waiting.filter((card) => !inFlight.has(card.clientId));
      claimed.forEach((card) => inFlight.add(card.clientId));
      await Promise.all(
        claimed.map(async (card) => {
          try {
            await upload(card);
          } finally {
            inFlight.delete(card.clientId);
          }
        }),
      );
    },

    async size() {
      return (await store.list()).filter((card) => card.state === "undeveloped").length;
    },

    isRejected() {
      return rejected;
    },
  };
}

export type FlushTrigger = "connectivity" | "resume" | "developNow";

export type FlushEvents = {
  /** Subscribes to a trigger; returns the unsubscribe function. */
  on(trigger: FlushTrigger, listener: () => void): () => void;
};

export type Clock = {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

/**
 * Flushes on start, on each trigger, and every 3 s while the queue isn't empty and hasn't been stopped by a 401.
 * Returns a function that stops it.
 */
export function scheduleFlush(deps: {
  queue: Pick<SnapshotQueue, "flush" | "size"> & Partial<Pick<SnapshotQueue, "isRejected">>;
  clock: Clock;
  events: FlushEvents;
}): () => void {
  const { queue, clock, events } = deps;
  let timer: unknown;
  let stopped = false;

  function disarm() {
    if (timer !== undefined) clock.clearTimeout(timer);
    timer = undefined;
  }

  async function run() {
    disarm();
    try {
      await queue.flush();
    } catch (error) {
      console.warn(`queue flush failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (stopped || queue.isRejected?.()) return;
    const pending = await queue.size().catch(() => 0);
    disarm();
    if (pending > 0 && !stopped) timer = clock.setTimeout(() => void run(), FLUSH_EVERY_MS);
  }

  const unsubscribe = (["connectivity", "resume", "developNow"] as const).map((trigger) => events.on(trigger, () => void run()));
  void run();

  return () => {
    stopped = true;
    disarm();
    unsubscribe.forEach((off) => off());
  };
}
