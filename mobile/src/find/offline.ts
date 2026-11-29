import type { ApiClient } from "../api/client";
import type { SnapshotFile } from "../api/finds";
import type { Card, QueuedSnapshot, SnapshotQueue } from "../queue/queue";
import type { NetState } from "../queue/triggers";
import type { PoppedLocal } from "./drop";

/** The print saved undeveloped: it develops once the phone is back on the grid. */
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
  signal?: AbortSignal;
};

/** Interact's develop with the Off the Grid branch (#60). */
export async function developOrSave(snapshot: Omit<QueuedSnapshot, "offline">, deps: SaveDeps): Promise<Undeveloped> {
  void snapshot;
  void deps;
  throw new Error("not implemented");
}

/** The developed card to pop out now on its "!" (#60). */
export function nextPopout(cards: readonly Card[], labels: readonly string[]): { card: DevelopedCard; local: PoppedLocal } | undefined {
  void cards;
  void labels;
  throw new Error("not implemented");
}
