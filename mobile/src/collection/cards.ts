import type { Card } from "../queue/queue";

/** A queued card as the collection lists it: `failed` cards carry an error state the screen renders. */
export type CollectionCard = { clientId: string; marker: string; state: Card["state"]; error: boolean };

export type CollectionCards = {
  /** Every card in the store, failed ones included (with `error: true`). */
  cards: CollectionCard[];
  /** Cards still undeveloped; failed cards are not counted. */
  undevelopedCount: number;
};

export function collectionCards(_cards: Card[]): CollectionCards {
  throw new Error("not implemented");
}
