import type { ApiClient } from "../api/client";
import { sendFind, type SnapshotFile } from "../api/finds";
import type { Card, QueuedSnapshot, SnapshotQueue } from "../queue/queue";
import { hasInternet, type NetState } from "../queue/triggers";
import { developFind, type DevelopedScreen } from "./develop";
import type { PoppedLocal } from "./drop";

/** The print saved undeveloped: it develops once the phone is back on the grid (`StillDeveloping`). */
export type Undeveloped = { screen: "undeveloped" };

type DevelopedCard = Extract<Card, { state: "developed" }>;

type SaveDeps = {
  /** NetInfo's `fetch`: the connectivity state now. */
  netState: () => Promise<NetState>;
  /** The app's offline queue. */
  queue: Pick<SnapshotQueue, "add">;
  client: ApiClient;
  /** Opens the snapshot's URI as a file Expo's fetch can upload. */
  snapshotFile: (uri: string) => SnapshotFile;
  wait: (ms: number) => Promise<void>;
  onDeveloping?: () => void;
  /** Aborted when the player leaves AR mode: no more retries. */
  signal?: AbortSignal;
};

const UNDEVELOPED: Undeveloped = { screen: "undeveloped" };

/**
 * Interact's develop with the Off the Grid branch (#60). With no internet (NetInfo), or when the upload never reaches
 * the server, the snapshot is saved in the queue with `offline: true` (+1 tier) and the print stays undeveloped; the
 * queue develops it once signal returns. Otherwise it develops as #20's find does.
 */
export async function developOrSave(
  snapshot: Omit<QueuedSnapshot, "offline">,
  deps: SaveDeps,
): Promise<Exclude<DevelopedScreen, { screen: "offline" }> | Undeveloped> {
  const { snapshotUri, ...fields } = snapshot;
  const state = await deps.netState().catch((error: unknown): NetState => {
    console.warn(`offline: NetInfo failed (${String(error)}); trying the upload`);
    return { isConnected: null, isInternetReachable: null };
  });
  if (hasInternet(state)) {
    const developed = await developFind(
      { ...fields, snapshot: deps.snapshotFile(snapshotUri) },
      { submit: (input) => sendFind(input, deps.client), wait: deps.wait, onDeveloping: deps.onDeveloping, signal: deps.signal },
    );
    if (developed.screen !== "offline") return developed;
    console.warn(`offline: find ${snapshot.clientId} never reached the server; saving it undeveloped`);
  } else {
    console.warn(`offline: no internet (NetInfo); saving find ${snapshot.clientId} undeveloped`);
  }
  try {
    await deps.queue.add({ ...snapshot, offline: true });
  } catch (error) {
    console.warn(`offline: could not save find ${snapshot.clientId}: ${String(error)}`);
    return { screen: "unreachable", text: "Couldn't save the snapshot. Try again." };
  }
  return UNDEVELOPED;
}

/**
 * The developed card to pop out now (#60): the first saved snapshot that developed into a Local, hasn't popped out
 * yet, and whose "!" is placed. Its Local carries the tier the server rolled for it, offline +1 included.
 */
export function nextPopout(cards: readonly Card[], labels: readonly string[]): { card: DevelopedCard; local: PoppedLocal } | undefined {
  for (const card of cards) {
    if (card.state !== "developed" || card.poppedOut || !card.result.local) continue;
    if (labels.includes(card.marker)) return { card, local: card.result.local };
  }
  return undefined;
}
