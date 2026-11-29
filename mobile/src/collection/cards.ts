import type { Card } from "../queue/queue";

/**
 * A snapshot still on the phone, as the journal shows it (#60): undeveloped with "Develop now", or failed (refused, or
 * its file gone) without it, in the error state (#255).
 */
export type SavedPrint = { clientId: string; snapshotUri: string; title: string; line: string; developNow: boolean; error: boolean };

export type CollectionCards = {
  /** Cards still undeveloped; failed cards are not counted. */
  undevelopedCount: number;
  /** The undeveloped and failed cards, in the order they were saved; a developed card is in the journal's pages. */
  saved: SavedPrint[];
};

type SavedCard = Exclude<Card, { state: "developed" }>;

function savedPrint(card: SavedCard): SavedPrint {
  const { clientId, snapshotUri } = card;
  if (card.state === "failed") {
    return { clientId, snapshotUri, title: "Couldn't develop", line: "This snapshot can't be sent, so it won't develop.", developNow: false, error: true };
  }
  const line = card.offline ? "Develops back on the grid · +1 tier" : "Develops back on the grid";
  return { clientId, snapshotUri, title: "Undeveloped", line, developNow: true, error: false };
}

export function collectionCards(cards: Card[]): CollectionCards {
  return {
    undevelopedCount: cards.filter((card) => card.state === "undeveloped").length,
    saved: cards.filter((card): card is SavedCard => card.state !== "developed").map(savedPrint),
  };
}
