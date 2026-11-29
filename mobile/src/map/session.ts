import { createRevealer, type KeyValueStore, type LatLng, loadRevealed, saveRevealed } from "./reveal";
import { type Clock, simulateWalk as walkTrack, type WalkPosition } from "./walk";

/** What the map screen draws. Positions and revealed hexes stay on the phone (P1). */
export interface MapState {
  player: LatLng;
  revealed: ReadonlySet<string>;
  /** The newest never-entered hex ("Something stirs here"), until the player opens AR from it. */
  stirring: string | null;
  walking: boolean;
}

/** The map's walk and reveal state. It lives outside the screen, so it survives the shell unmounting the map. */
export interface MapSession {
  /** The same object until something changes (for `useSyncExternalStore`). */
  state(): MapState;
  subscribe(listener: () => void): () => void;
  /** Loads the saved revealed hexes; later calls return the same promise. */
  load(): Promise<void>;
  /** Walks the player along the track; does nothing while a walk is running. */
  simulateWalk(): Promise<void>;
  /** The player opened AR from "Something stirs here". */
  answerStir(): void;
  /** Debug: forgets every revealed hex and puts the player back at the track's start, so the walk reveals again. */
  forgetRevealed(): Promise<void>;
  /** Debug: reveals every cell given (the board) without walking or stirring, so a district can show charted. */
  revealBoard(cells: Iterable<string>): Promise<void>;
}

export interface MapSessionOptions {
  store: KeyValueStore;
  clock: Clock;
  track: readonly WalkPosition[];
}

/** A store that fails to load or save leaves the reveal in memory only, with a warning in the log (C2). */
export function createMapSession({ store, clock, track }: MapSessionOptions): MapSession {
  const start: LatLng = { lat: track[0].lat, lng: track[0].lng };
  const listeners = new Set<() => void>();
  let revealer = createRevealer();
  let state: MapState = { player: start, revealed: new Set(), stirring: null, walking: false };
  let loading: Promise<void> | undefined;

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
        for await (const { lat, lng } of walkTrack(track, clock)) {
          const player = { lat, lng };
          const cell = revealer.enter(player);
          if (cell === null) {
            update({ player });
          } else {
            update({ player, revealed: new Set(revealer.revealed()), stirring: cell });
            await save();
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
  };
}
