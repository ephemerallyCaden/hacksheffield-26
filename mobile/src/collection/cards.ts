import type { Card } from "../queue/queue";

/** A queued card as the collection lists it: `failed` cards carry an error state the screen renders. */
export type CollectionCard = { clientId: string; marker: string; state: Card["state"]; error: boolean };

/** A snapshot still on the phone, as the journal shows it (#60): undeveloped with "Develop now", or failed (refused, or its file gone) without it. */
export type SavedPrint = {
  clientId: string;
  snapshotUri: string;
  title: string;
  line: string;
  developNow: boolean;
  /** Back on the grid with the server's answer (#443): Develop now opens its develop step rather than uploading. */
  ready: boolean;
};

export type CollectionCards = {
  /** Every card in the store, failed ones included (with `error: true`). */
  cards: CollectionCard[];
  /** Cards still undeveloped; failed cards are not counted. */
  undevelopedCount: number;
  /** The undeveloped and failed cards, in the order they were saved; a developed card is in the journal's pages. */
  saved: SavedPrint[];
};

type SavedCard = Exclude<Card, { state: "developed" }>;

function savedPrint(card: SavedCard): SavedPrint {
  const { clientId, snapshotUri } = card;
  if (card.state === "failed") {
    return { clientId, snapshotUri, title: "Couldn't develop", line: "This snapshot can't be sent, so it won't develop.", developNow: false, ready: false };
  }
  const line = card.offline ? "Develops back on the grid · +1 tier" : "Develops back on the grid";
  return { clientId, snapshotUri, title: "Undeveloped", line, developNow: true, ready: false };
}

export function collectionCards(cards: Card[]): CollectionCards {
  return {
    cards: cards.map(({ clientId, marker, state }) => ({ clientId, marker, state, error: state === "failed" })),
    undevelopedCount: cards.filter((card) => card.state === "undeveloped").length,
    saved: cards.filter((card): card is SavedCard => card.state !== "developed").map(savedPrint),
  };
}
