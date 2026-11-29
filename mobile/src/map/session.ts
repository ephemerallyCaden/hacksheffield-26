import type { FindInput } from "../api/finds";
import { createRevealer, type KeyValueStore, type LatLng, loadRevealed, saveRevealed } from "./reveal";
import { type Clock, simulateWalk as walkTrack, type WalkPosition } from "./walk";

/** What the map screen draws. Positions and revealed hexes stay on the phone (P1). */
export interface MapState {
  player: LatLng;
  revealed: ReadonlySet<string>;
  /** The newest never-entered hex walked into ("Something stirs here"), until the player opens AR from it. */
  stirring: string | null;
  walking: boolean;
  /** "Use real location" (#326): the player follows the phone's location, not the demo track. Off by default, saved on the phone. */
  realLocation: boolean;
  /** Why real location could not start (access refused, location off), shown under the Debug toggle; otherwise null. */
  locationError: string | null;
}

/** The phone's location, foreground only, injected so tests feed their own fixes (T2). */
export interface LocationSource {
  /** Asks for foreground location access (Android's prompt); true if granted. */
  requestPermission(): Promise<boolean>;
  /** Calls `onFix` with each position fix until the returned function is called. */
  watch(onFix: (position: LatLng) => void): Promise<() => void>;
}

/** The map's walk and reveal state. It lives outside the screen, so it survives the shell unmounting the map. */
export interface MapSession {
  /** The same object until something changes (for `useSyncExternalStore`). */
  state(): MapState;
  subscribe(listener: () => void): () => void;
  /** Loads the saved revealed hexes; later calls return the same promise. */
  load(): Promise<void>;
  /**
   * Walks the player along the track until it walks into a never-entered hex, which stirs, and pauses there (#291); the
   * next call carries on from there, and one after the track's end starts it again. The hex the walk sets off from is
   * revealed without a stir, and from the start the run to the first new hex plays at double speed. Does nothing while
   * a walk is running.
   */
  simulateWalk(): Promise<void>;
  /** The player opened AR from "Something stirs here". */
  answerStir(): void;
  /** Debug: forgets every revealed hex and puts the player back at the track's start, so the walk reveals again. */
  forgetRevealed(): Promise<void>;
  /** Debug: reveals every cell given (the board) without walking or stirring, so a district can show charted. */
  revealBoard(cells: Iterable<string>): Promise<void>;
  /** Debug: "Use real location". On, it asks for location access and each fix moves the player; off, the walk does. */
  setRealLocation(on: boolean): Promise<void>;
  /** Where a find made now is, as the server sees it (P1): the player's res-9 hex, and whether that position is simulated. */
  place(): Pick<FindInput, "h3" | "simulated">;
}

export interface MapSessionOptions {
  store: KeyValueStore;
  clock: Clock;
  track: readonly WalkPosition[];
  /** The phone's location, for "Use real location"; without one, it can't turn on. */
  location?: LocationSource;
}

/** From the track's start, the walk plays this many times faster until its first stir (#291). */
const SET_OFF_SPEED = 2;

/** A store that fails to load or save leaves the reveal in memory only, with a warning in the log (C2). */
export function createMapSession({ store, clock, track }: MapSessionOptions): MapSession {
  const start: LatLng = { lat: track[0].lat, lng: track[0].lng };
  const listeners = new Set<() => void>();
  let revealer = createRevealer();
  let state: MapState = { player: start, revealed: new Set(), stirring: null, walking: false, realLocation: false, locationError: null };
  let loading: Promise<void> | undefined;
  /** The track position the walk goes to next. */
  let next = 0;

  function update(change: Partial<MapState>) {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  }

  async function save() {
    try {
      await saveRevealed(store, revealer.revealed());
    } catch (error) {
      console.warn(`map: could not save the revealed hexes, keeping them in memory: ${String(error)}`);
    }
  }

  function load() {
    loading ??= loadRevealed(store)
      .catch((error: unknown) => {
        console.warn(`map: could not load the revealed hexes, starting with none: ${String(error)}`);
        return new Set<string>();
      })
      .then((saved) => {
        revealer = createRevealer({ revealed: saved });
        update({ revealed: saved });
      });
    return loading;
  }

  /** The track from `next` on, timed from now: from the start, sped up (the walk pauses at its first stir). */
  function leg(): readonly WalkPosition[] {
    const [from, speed] = next === 0 ? [0, SET_OFF_SPEED] : [track[next - 1].offsetMs, 1];
    return track.slice(next).map((position) => ({ ...position, offsetMs: (position.offsetMs - from) / speed }));
  }

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    load,
    async simulateWalk() {
      if (state.walking) return;
      update({ walking: true });
      try {
        await load();
        if (next === track.length) next = 0;
        for await (const { lat, lng } of walkTrack(leg(), clock)) {
          const settingOff = next === 0;
          next += 1;
          const player = { lat, lng };
          const cell = revealer.enter(player);
          if (cell === null) {
            update({ player });
          } else if (settingOff) {
            update({ player, revealed: new Set(revealer.revealed()) });
            await save();
          } else {
            update({ player, revealed: new Set(revealer.revealed()), stirring: cell });
            await save();
            break;
          }
        }
      } finally {
        update({ walking: false });
      }
    },
    answerStir() {
      if (state.stirring !== null) update({ stirring: null });
    },
    async forgetRevealed() {
      if (state.walking) return;
      await load();
      revealer = createRevealer();
      next = 0;
      update({ player: start, revealed: new Set(), stirring: null });
      await save();
    },
    async revealBoard(cells) {
      if (state.walking) return;
      await load();
      revealer = createRevealer({ revealed: [...revealer.revealed(), ...cells] });
      update({ revealed: new Set(revealer.revealed()) });
      await save();
    },
    async setRealLocation() {
      throw new Error("not implemented");
    },
    place() {
      throw new Error("not implemented");
    },
  };
}
