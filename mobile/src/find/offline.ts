import type { ApiClient } from "../api/client";
import { sendFind, type FindInput, type SnapshotFile } from "../api/finds";
import { ping, type QueuedSnapshot, type SnapshotQueue } from "../queue/queue";
import { hasInternet, type NetState } from "../queue/triggers";
import { developFind, type DevelopDeps, type DevelopedScreen } from "./develop";

/** The print saved undeveloped: back on the grid it comes up to develop (`SavedOffGrid`, #443). */
export type Undeveloped = { screen: "undeveloped" };

/** `developFind`'s deps, with the upload going through `client`, plus what the offline branch needs. */
type SaveDeps = Omit<DevelopDeps, "submit"> & {
  /** NetInfo's `fetch`: the connectivity state now. */
  netState: () => Promise<NetState>;
  /** The app's offline queue. */
  queue: Pick<SnapshotQueue, "add">;
  client: ApiClient;
  /** Opens the snapshot's URI as a file Expo's fetch can upload. */
  snapshotFile: (uri: string) => SnapshotFile;
  /** Called once NetInfo or the ping says there's internet, just before the first upload: the develop step starts (#443). */
  onDevelop?: () => void;
};

const UNDEVELOPED: Undeveloped = { screen: "undeveloped" };

/**
 * Interact's develop with the Off the Grid branch (#60). NetInfo is only a hint: when it says there's no internet, the
 * queue's `ping` decides (#464). With neither, the develop step never starts: the snapshot is saved in the queue
 * undeveloped (#443). With internet `onDevelop` starts it, and an upload that never reaches the server saves the
 * snapshot the same way. The queue uploads it once signal returns, and the player develops it then. It is
 * `offline: true` (+1 tier) only if no attempt reached the server, the ping included. Otherwise it develops as #20's
 * find does.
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
  const netInfoOnline = hasInternet(state);
  let reached = !netInfoOnline && (await ping(deps.client));
  if (reached) console.log(`offline: NetInfo says no internet, but the server answered the ping; developing find ${snapshot.clientId} live`);
  if (netInfoOnline || reached) {
    const submit = async (input: FindInput) => {
      const screen = await sendFind(input, deps.client);
      if (screen.screen !== "offline") reached = true;
      return screen;
    };
    deps.onDevelop?.();
    const developed = await developFind({ ...fields, snapshot: deps.snapshotFile(snapshotUri) }, { ...deps, submit });
    if (developed.screen !== "offline") return developed;
    console.warn(`offline: find ${snapshot.clientId} lost the server${reached ? " after it answered, so no Off the Grid bonus" : ""}; saving it undeveloped`);
  } else {
    console.warn(`offline: no internet (NetInfo) and no answer to the ping; saving find ${snapshot.clientId} undeveloped`);
  }
  try {
    await deps.queue.add({ ...snapshot, offline: !reached });
  } catch (error) {
    console.warn(`offline: could not save find ${snapshot.clientId}: ${String(error)}`);
    return { screen: "unreachable", text: "Couldn't save the snapshot. Try again." };
  }
  return UNDEVELOPED;
}
