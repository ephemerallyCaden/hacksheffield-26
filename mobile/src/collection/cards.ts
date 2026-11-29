import { isReady, type ReadyPrint, type Reconnect } from "../find/reconnect";
import type { Card, FlushOutcome, SnapshotQueue } from "../queue/queue";

/**
 * A snapshot still on the phone, as the journal shows it (#60): undeveloped or ready to develop (#443) with "Develop
 * now", or failed (refused, or its file gone) without it, in the error state (#255).
 */
export type SavedPrint = {
  clientId: string;
  snapshotUri: string;
  title: string;
  line: string;
  developNow: boolean;
  /** Back on the grid with the server's answer (#443): Develop now opens its develop step rather than uploading. */
  ready: boolean;
  error: boolean;
};

export type CollectionCards = {
  /** Prints still to develop: undeveloped cards and ready ones (#443); failed cards are not counted. */
  undevelopedCount: number;
  /** The undeveloped, ready and failed cards, in the order they were saved; a revealed card is in the journal's pages. */
  saved: SavedPrint[];
};

type SavedCard = Exclude<Card, { state: "developed" }> | ReadyPrint;

const isSaved = (card: Card): card is SavedCard => card.state !== "developed" || isReady(card);

function savedPrint(card: SavedCard): SavedPrint {
  const { clientId, snapshotUri } = card;
  const bonus = card.offline ? " · +1 tier" : "";
  if (card.state === "developed") {
    return { clientId, snapshotUri, title: "Ready to develop", line: `Back on the grid${bonus}`, developNow: true, ready: true, error: false };
  }
  if (card.state === "failed") {
    return {
      clientId,
      snapshotUri,
      title: "Couldn't develop",
      line: "This snapshot can't be sent, so it won't develop.",
      developNow: false,
      ready: false,
      error: true,
    };
  }
  return { clientId, snapshotUri, title: "Undeveloped", line: `Develops back on the grid${bonus}`, developNow: true, ready: false, error: false };
}

export function collectionCards(cards: Card[]): CollectionCards {
  const saved = cards.filter(isSaved).map(savedPrint);
  return { undevelopedCount: saved.filter((print) => print.developNow).length, saved };
}

/** What Develop now tells the player in the kit's snackbar when the flush didn't get through (#464). */
export type DevelopNowNotice = { title: string; detail: string };

const NOTICES: Record<Exclude<FlushOutcome, "done">, DevelopNowNotice> = {
  offline: { title: "Can’t reach the server", detail: "Your snapshots are saved and develop back on the grid." },
  rejected: { title: "The server refused the upload", detail: "Your snapshots are saved. Restart the app to try again." },
};

/**
 * The journal's Develop now: a ready print opens its develop step (#443); one still waiting for the server flushes the
 * queue at once (#60), and resolves with the snackbar to show when that flush couldn't reach the server or a 401 has
 * stopped the queue.
 */
export async function developNow(
  print: SavedPrint,
  deps: { queue: Pick<SnapshotQueue, "flush">; reconnect: Pick<Reconnect, "develop"> },
): Promise<DevelopNowNotice | undefined> {
  if (print.ready) {
    deps.reconnect.develop(print.clientId);
    return undefined;
  }
  const outcome = await deps.queue.flush();
  if (outcome === "done") return undefined;
  console.warn(`journal: Develop now's flush ended ${outcome}; showing "${NOTICES[outcome].title}"`);
  return NOTICES[outcome];
}
