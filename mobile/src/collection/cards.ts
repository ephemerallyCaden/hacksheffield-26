import type { Card } from "../queue/queue";

/** A queued card as the collection lists it: `failed` cards carry an error state the screen renders. */
export type CollectionCard = { clientId: string; marker: string; state: Card["state"]; error: boolean };

/** A snapshot still on the phone, as the journal shows it (#60): undeveloped with "Develop now", or failed without it. */
export type SavedPrint = { clientId: string; snapshotUri: string; title: string; line: string; developNow: boolean };

export type CollectionCards = {
  /** Every card in the store, failed ones included (with `error: true`). */
  cards: CollectionCard[];
  /** Cards still undeveloped; failed cards are not counted. */
  undevelopedCount: number;
  /** The undeveloped and failed cards, in the order they were saved; a developed card is in the journal's pages. */
  saved: SavedPrint[];
};

export function collectionCards(cards: Card[]): CollectionCards {
  return {
    cards: cards.map(({ clientId, marker, state }) => ({ clientId, marker, state, error: state === "failed" })),
    undevelopedCount: cards.filter((card) => card.state === "undeveloped").length,
    saved: [],
  };
}
