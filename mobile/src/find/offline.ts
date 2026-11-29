import type { FindResult } from "../../../contracts/find-result";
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
  /** The app's offline queue, which holds the find's card while Interact uploads it (#481). */
  queue: Pick<SnapshotQueue, "hold">;
  client: ApiClient;
  /** Opens the snapshot's URI as a file Expo's fetch can upload. */
  snapshotFile: (uri: string) => SnapshotFile;
  /** Called once NetInfo or the ping says there's internet, just before the first upload: the develop step starts (#443). */
  onDevelop?: () => void;
};

const UNDEVELOPED: Undeveloped = { screen: "undeveloped" };
const NOT_SAVED: Extract<DevelopedScreen, { screen: "unreachable" }> = { screen: "unreachable", text: "Couldn't save the snapshot. Try again." };

/**
 * Interact's develop with the Off the Grid branch (#60). Before any network call the snapshot is saved in the queue as
 * an undeveloped card, held for this attempt (#481), so leaving AR or a kill never loses it; it is `offline: true`
 * (+1 tier) until anything reaches the server, the ping included. NetInfo is only a hint: when it says there's no
 * internet, the queue's `ping` decides (#464). With neither, the develop step never starts and the print shows
 * undeveloped (#443). With internet `onDevelop` starts it, and a find the server answers develops as #20's does: its
 * card is marked developed. A miss AR shows at once is revealed with it; a Local is revealed only when AR pops it out
 * (the queue's `revealed`), so leaving AR or a kill before then leaves it ready for the reconnect sheet. A 400/413
 * refusal drops the card. Anything else, a 401 included, leaves the card undeveloped: the queue uploads it once signal
 * returns (after a 401, once the app restarts), and the reconnect sheet brings it up to develop.
 */
export async function developOrSave(
  snapshot: Omit<QueuedSnapshot, "offline">,
  deps: SaveDeps,
): Promise<Exclude<DevelopedScreen, { screen: "offline" }> | Undeveloped> {
  const { snapshotUri, ...fields } = snapshot;
  const id = snapshot.clientId;
  const held = await deps.queue.hold({ ...snapshot, offline: true }).catch((error: unknown) => {
    console.warn(`offline: could not save find ${id} before uploading it (${String(error)}); developing it unsaved`);
    return null;
  });
  /** What the print shows when the find doesn't develop now: undeveloped, if its card is saved. */
  const saved = held ? UNDEVELOPED : NOT_SAVED;
  let reached = false;
  /** Something reached the server: the card loses its Off the Grid bonus at once, so a kill after this keeps that. */
  async function reach() {
    if (reached) return;
    reached = true;
    if (!held) return;
    await held.save({ ...held.snapshot, offline: false, state: "undeveloped" }).catch((error: unknown) => {
      console.warn(`offline: could not save that find ${id} reached the server (${String(error)})`);
    });
  }

  try {
    const state = await deps.netState().catch((error: unknown): NetState => {
      console.warn(`offline: NetInfo failed (${String(error)}); trying the upload`);
      return { isConnected: null, isInternetReachable: null };
    });
    const netInfoOnline = hasInternet(state);
    if (!netInfoOnline) {
      if (!(await ping(deps.client))) {
        console.warn(`offline: no internet (NetInfo) and no answer to the ping; find ${id} stays saved undeveloped`);
        return saved;
      }
      console.log(`offline: NetInfo says no internet, but the server answered the ping; developing find ${id} live`);
      await reach();
    }

    /** The server refused the snapshot (400/413): it will never be accepted. */
    let refused = false;
    const submit = async (input: FindInput) => {
      const screen = await sendFind(input, deps.client);
      if (screen.screen === "error" && screen.reason === "refused") refused = true;
      else if (screen.screen !== "offline") await reach();
      return screen;
    };
    deps.onDevelop?.();
    const developed = await developFind({ ...fields, snapshot: deps.snapshotFile(snapshotUri) }, { ...deps, submit });
    if (developed.screen === "unreachable" && refused) {
      console.warn(`offline: the server refused find ${id}; dropping its card`);
      await held?.drop().catch((error: unknown) => console.warn(`offline: could not drop find ${id} (${String(error)})`));
    } else if (developed.screen === "unreachable") {
      console.warn(`offline: find ${id} didn't develop live${held ? "; it stays saved undeveloped for the queue" : ""}`);
    } else if (developed.screen !== "offline" && held) {
      // The answer `sendFind` turned into this screen. AR mode reveals it if it's still open; else the sheet does (#443).
      const result: FindResult = developed.screen === "popout" ? { status: "local", local: developed.local } : { status: "miss" };
      const closed = deps.signal?.aborted === true;
      const poppedOut = result.status === "miss" && !closed;
      if (closed) console.log(`offline: find ${id} developed after AR mode closed; the reconnect sheet brings it up`);
      await held.save({ ...held.snapshot, offline: false, state: "developed", result, poppedOut }).catch((error: unknown) => {
        console.warn(`offline: could not mark find ${id} developed (${String(error)}); it may come up to develop again`);
      });
    }
    if (developed.screen !== "offline") return developed;
    console.warn(`offline: find ${id} lost the server${reached ? " after it answered, so no Off the Grid bonus" : ""}; it stays saved undeveloped`);
    return saved;
  } finally {
    held?.release();
  }
}
