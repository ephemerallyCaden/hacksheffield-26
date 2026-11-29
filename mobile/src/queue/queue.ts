import type { FindResult } from "../../../contracts/find-result";
import type { ApiClient } from "../api/client";
import type { FindInput } from "../api/finds";

/** A snapshot as the queue keeps it: everything `submitFind` sends, plus whether it was taken with no signal. */
export type QueuedSnapshot = FindInput & { offline: boolean };

/** A card in the collection: `undeveloped` until the server answers with anything but `developing`. */
export type Card =
  | (QueuedSnapshot & { state: "undeveloped" })
  | (QueuedSnapshot & { state: "developed"; result: FindResult });

/** The on-device store (SQLite on the phone, #60). `save` inserts or replaces the card with the same `clientId`. */
export type QueueStore = {
  save(card: Card): Promise<void>;
  list(): Promise<Card[]>;
};

export type SnapshotQueue = {
  /** Saves the snapshot as an `undeveloped` card before any network call. */
  add(snapshot: QueuedSnapshot): Promise<void>;
  /** Pings `/api/ping` (4 s timeout); if it answers, uploads each undeveloped card once. */
  flush(): Promise<void>;
  /** How many cards are still undeveloped. */
  size(): Promise<number>;
};

export function createQueue(_deps: { store: QueueStore; client: ApiClient }): SnapshotQueue {
  throw new Error("not implemented");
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

/** Flushes on start, on each trigger, and every 3 s while the queue isn't empty. Returns a function that stops it. */
export function scheduleFlush(_deps: {
  queue: Pick<SnapshotQueue, "flush" | "size">;
  clock: Clock;
  events: FlushEvents;
}): () => void {
  throw new Error("not implemented");
}
