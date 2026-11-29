import { z } from "zod";
import { FindRequest } from "../../../contracts/find-request";
import { FindResult } from "../../../contracts/find-result";
import type { KeyValueStore } from "../identity";
import type { Card, QueueStore } from "./queue";

/** The queue's cards on the phone, and a listener for each change (the journal and AR mode watch it). */
export type CardStore = QueueStore & {
  /** Calls `listener` with every card once they're read, then after each save or clear; returns the function that stops it. */
  watch(listener: (cards: Card[]) => void): () => void;
  /**
   * Removes every card, saved, and tells the listeners (#466); resolves with the cards it removed. A later save of one of
   * them, such as an upload already under way, is dropped, so a cleared card never comes back.
   */
  clear(): Promise<Card[]>;
};

/** The store key the cards live under, as one JSON array in the order they were first saved. */
const CARDS_KEY = "queue.cards";

/** A saved card as it's read back: the find's fields as the server checks them, its snapshot's URI, and its state. */
const SavedFind = FindRequest.extend({ snapshotUri: z.string().min(1), offline: z.boolean() });
const StoredCard = z.discriminatedUnion("state", [
  SavedFind.extend({ state: z.literal("undeveloped") }),
  SavedFind.extend({ state: z.literal("developed"), result: FindResult, poppedOut: z.boolean().optional() }),
  SavedFind.extend({ state: z.literal("failed") }),
]);

/** The saved cards; an unreadable value starts the queue empty, and an unreadable card is dropped, with a log line (C2). A failed read throws. */
async function readCards(kv: KeyValueStore): Promise<Map<string, Card>> {
  const raw = await kv.getItem(CARDS_KEY);
  if (raw === null) return new Map();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("not an array");
    const cards = parsed.flatMap((entry) => {
      const card = StoredCard.safeParse(entry);
      return card.success ? [card.data] : [];
    });
    if (cards.length < parsed.length) console.warn(`queue: dropped ${parsed.length - cards.length} saved card(s) that couldn't be read`);
    return new Map(cards.map((card) => [card.clientId, card]));
  } catch (error) {
    console.warn(`queue: the saved cards couldn't be read (${String(error)}); starting with none`);
    return new Map();
  }
}

/**
 * The queue's store over a persistent key-value store (expo-sqlite's kv-store on the phone), so cards survive a restart.
 * Saves are written one at a time, each with every card, so parallel uploads never lose each other's update.
 */
export function createCardStore(kv: KeyValueStore): CardStore {
  let loaded: Promise<Map<string, Card>> | undefined;
  let writing: Promise<void> = Promise.resolve();
  const listeners = new Set<(cards: Card[]) => void>();
  /** The client ids `clear` or `remove` removed, this session. */
  const cleared = new Set<string>();

  function load(): Promise<Map<string, Card>> {
    loaded ??= readCards(kv).catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
    return loaded;
  }

  /** Writes every card, after any write still under way, then tells the listeners. */
  async function persist(cards: Map<string, Card>) {
    const all = [...cards.values()];
    const write = writing.then(() => kv.setItem(CARDS_KEY, JSON.stringify(all)));
    writing = write.catch(() => {});
    await write;
    listeners.forEach((listener) => listener(all));
  }

  return {
    async save(card) {
      if (cleared.has(card.clientId)) {
        console.warn(`queue: find ${card.clientId} was removed; dropping its ${card.state} card`);
        return;
      }
      const cards = await load();
      cards.set(card.clientId, card);
      await persist(cards);
    },

    async list() {
      return [...(await load()).values()];
    },

    async remove(clientId) {
      const cards = await load();
      cleared.add(clientId);
      if (cards.delete(clientId)) await persist(cards);
    },

    watch(listener) {
      listeners.add(listener);
      load().then(
        (cards) => listeners.has(listener) && listener([...cards.values()]),
        (error: unknown) => console.warn(`queue: could not read the saved cards: ${String(error)}`),
      );
      return () => void listeners.delete(listener);
    },

    async clear() {
      const cards = await load();
      const removed = [...cards.values()];
      removed.forEach(({ clientId }) => cleared.add(clientId));
      cards.clear();
      await persist(cards);
      return removed;
    },
  };
}
