import type { KeyValueStore } from "../identity";
import type { Card, QueueStore } from "./queue";

/** The queue's cards on the phone, and a listener for each change (the journal and AR mode watch it). */
export type CardStore = QueueStore & {
  /** Calls `listener` with every card once they're read, then after each save; returns the function that stops it. */
  watch(listener: (cards: Card[]) => void): () => void;
};

/** The store key the cards live under, as one JSON array in the order they were first saved. */
const CARDS_KEY = "queue.cards";

const STATES: ReadonlySet<string> = new Set<Card["state"]>(["undeveloped", "developed", "failed"]);

function isCard(value: unknown): value is Card {
  if (!value || typeof value !== "object") return false;
  const card = value as Record<string, unknown>;
  return typeof card.clientId === "string" && typeof card.snapshotUri === "string" && typeof card.state === "string" && STATES.has(card.state);
}

/** The saved cards; an unreadable value starts the queue empty, with a log line (C2). A failed read throws. */
async function readCards(kv: KeyValueStore): Promise<Map<string, Card>> {
  const raw = await kv.getItem(CARDS_KEY);
  if (raw === null) return new Map();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("not an array");
    return new Map(parsed.filter(isCard).map((card) => [card.clientId, card]));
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

  function load(): Promise<Map<string, Card>> {
    loaded ??= readCards(kv).catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
    return loaded;
  }

  return {
    async save(card) {
      const cards = await load();
      cards.set(card.clientId, card);
      const all = [...cards.values()];
      const write = writing.then(() => kv.setItem(CARDS_KEY, JSON.stringify(all)));
      writing = write.catch(() => {});
      await write;
      listeners.forEach((listener) => listener(all));
    },

    async list() {
      return [...(await load()).values()];
    },

    watch(listener) {
      let watching = true;
      listeners.add(listener);
      load().then(
        (cards) => watching && listener([...cards.values()]),
        (error: unknown) => console.warn(`queue: could not read the saved cards: ${String(error)}`),
      );
      return () => {
        watching = false;
        listeners.delete(listener);
      };
    },
  };
}
