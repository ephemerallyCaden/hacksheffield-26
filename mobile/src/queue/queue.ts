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

/**
 * The on-device store (SQLite on the phone, #60). `save` inserts or replaces the card with the same `clientId`, and
 * `remove` deletes it.
 */
export type QueueStore = {
  save(card: Card): Promise<void>;
  list(): Promise<Card[]>;
  remove(clientId: string): Promise<void>;
};

/**
 * What a flush did: `offline` when the server didn't answer (the ping, or an upload), `rejected` once a 401 has stopped
 * the queue, and `done` otherwise (nothing to upload, or every claimed card uploaded).
 */
export type FlushOutcome = "done" | "offline" | "rejected";

/** A card saved for Interact's live attempt (#481): no flush uploads it until `release`, so that upload is its only one. */
export type HeldCard = {
  /** The snapshot as saved: its file kept, at the kept file's URI. */
  snapshot: QueuedSnapshot;
  /** Saves the card's new state; it stays held. */
  save(card: Card): Promise<void>;
  /** Removes the card and its kept file: the server refused it (400/413), so it never develops and doesn't come up again. */
  drop(): Promise<void>;
  /** Ends the hold: from now on a flush uploads the card while it's undeveloped. */
  release(): void;
};

export type SnapshotQueue = {
  /** Saves the snapshot as an `undeveloped` card before any network call, its file kept first. */
  add(snapshot: QueuedSnapshot): Promise<void>;
  /** `add`, held for the caller's own upload (Interact, #481): no flush uploads the card until it's released. */
  hold(snapshot: QueuedSnapshot): Promise<HeldCard>;
  /**
   * Pings `/api/ping` (4 s timeout); if it answers, uploads each card that is still undeveloped in the store by then,
   * one at a time (#464), except a held one (#481). A 400/413 marks that card `failed`; an upload with no answer ends
   * the flush; a 401 stops every later flush until the app restarts.
   */
  flush(): Promise<FlushOutcome>;
  /** How many cards are still undeveloped. */
  size(): Promise<number>;
  /**
   * AR mode popped out the Local of find `clientId` (#481): marks its developed card revealed (`poppedOut`), so the
   * reconnect sheet never brings it up. A failed save is logged, and the card may then come up again.
   */
  revealed(clientId: string): Promise<void>;
};

const PING_TIMEOUT_MS = 4_000;
const FLUSH_EVERY_MS = 3_000;

/**
 * The live online check (SPEC.md → Offline mechanics): whether `/api/ping` on the client's `baseUrl` answers within 4 s.
 * The OS's connectivity flag is only a hint.
 */
export async function ping(client: ApiClient): Promise<boolean> {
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
  /**
   * Copies a snapshot being saved out of the cache, which Android may clear, resolving with it at the copy's URI
   * (current.ts: into the document directory). Without it a snapshot is saved where it is.
   */
  keepSnapshot?: (snapshot: QueuedSnapshot) => Promise<QueuedSnapshot>;
  /** Deletes a dropped card's kept file (current.ts: from the document directory). Without it the file stays. */
  deleteSnapshot?: (uri: string) => void;
}): SnapshotQueue {
  const { store, client, snapshotFile } = deps;
  const keepSnapshot = deps.keepSnapshot ?? (async (snapshot: QueuedSnapshot) => snapshot);
  /** The cards a flush is uploading, or a `hold` keeps for its caller's own upload. */
  const inFlight = new Set<string>();
  let rejected = false;

  async function upload(card: QueuedSnapshot): Promise<FlushOutcome> {
    const snapshot = snapshotFile(card.snapshotUri);
    if (!snapshot) {
      console.warn(`queue: the snapshot for find ${card.clientId} is gone (${card.snapshotUri}); marking it failed`);
      await store.save({ ...card, state: "failed" });
      return "done";
    }
    const outcome = await uploadFind({ ...card, snapshot }, client);
    if (outcome.kind === "offline") return "offline";
    if (outcome.kind === "error") {
      if (outcome.reason === "rejected") {
        rejected = true;
        return "rejected";
      }
      await store.save({ ...card, state: "failed" });
      return "done";
    }
    if (outcome.kind === "result" && outcome.result.status !== "developing") {
      await store.save({ ...card, state: "developed", result: outcome.result });
    }
    return "done";
  }

  /** Keeps the snapshot's file, then saves it as an `undeveloped` card; resolves with the snapshot as saved. */
  async function saveUndeveloped(snapshot: QueuedSnapshot): Promise<QueuedSnapshot> {
    const kept = await keepSnapshot(snapshot);
    await store.save({ ...kept, state: "undeveloped" });
    return kept;
  }

  /** The undeveloped cards no flush has claimed, as the store has them now. */
  async function unclaimed(): Promise<Card[]> {
    return (await store.list()).filter((card) => card.state === "undeveloped" && !inFlight.has(card.clientId));
  }

  return {
    async add(snapshot) {
      await saveUndeveloped(snapshot);
    },

    async hold(snapshot) {
      const { clientId } = snapshot;
      // Claimed before it's saved, so no flush ever sees it unclaimed.
      inFlight.add(clientId);
      try {
        const kept = await saveUndeveloped(snapshot);
        return {
          snapshot: kept,
          save: (card) => store.save(card),
          async drop() {
            await store.remove(clientId);
            deps.deleteSnapshot?.(kept.snapshotUri);
          },
          release: () => void inFlight.delete(clientId),
        };
      } catch (error) {
        inFlight.delete(clientId);
        throw error;
      }
    },

    async flush() {
      if (rejected) return "rejected";
      const waiting = await unclaimed();
      if (waiting.length === 0) return "done";
      if (!(await ping(client))) {
        console.warn(`offline: ping got no answer within ${PING_TIMEOUT_MS / 1000} s; ${waiting.length} snapshot(s) stay queued`);
        return "offline";
      }
      if (rejected) return "rejected";
      const claimed = await unclaimed();
      claimed.forEach((card) => inFlight.add(card.clientId));
      try {
        for (const card of claimed) {
          const outcome = await upload(card);
          if (outcome === "offline") console.warn(`offline: find ${card.clientId} got no answer; it and the rest stay queued`);
          if (outcome !== "done") return outcome;
        }
        return "done";
      } finally {
        claimed.forEach((card) => inFlight.delete(card.clientId));
      }
    },

    async size() {
      return (await store.list()).filter((card) => card.state === "undeveloped").length;
    },

    async revealed(clientId) {
      try {
        const card = (await store.list()).find((saved) => saved.clientId === clientId);
        if (card?.state !== "developed") {
          console.warn(`queue: find ${clientId} has no developed card to mark revealed`);
          return;
        }
        await store.save({ ...card, poppedOut: true });
      } catch (error) {
        console.warn(`queue: could not mark find ${clientId} revealed (${String(error)}); it may come up on the reconnect sheet`);
      }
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
  queue: { flush(): Promise<FlushOutcome | void> } & Pick<SnapshotQueue, "size">;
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
    let outcome: FlushOutcome | void = undefined;
    try {
      outcome = await queue.flush();
    } catch (error) {
      console.warn(`queue flush failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (stopped || outcome === "rejected") return;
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
