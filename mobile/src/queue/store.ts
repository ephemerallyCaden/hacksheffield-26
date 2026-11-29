import type { KeyValueStore } from "../identity";
import type { Card, QueueStore } from "./queue";

/** The queue's cards on the phone, and a listener for each change (the journal and AR mode watch it). */
export type CardStore = QueueStore & {
  /** Calls `listener` with every card after each save; returns the unsubscribe function. */
  subscribe(listener: (cards: Card[]) => void): () => void;
};

/** The queue's store over a persistent key-value store (expo-sqlite's kv-store on the phone), so cards survive a restart. */
export function createCardStore(kv: KeyValueStore): CardStore {
  void kv;
  throw new Error("not implemented");
}
