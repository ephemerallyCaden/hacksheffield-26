import type { KeyValueStore, LatLng } from "./reveal";
import type { Clock, WalkPosition } from "./walk";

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
}

export interface MapSessionOptions {
  store: KeyValueStore;
  clock: Clock;
  track: readonly WalkPosition[];
}

export function createMapSession(options: MapSessionOptions): MapSession {
  void options;
  throw new Error("not implemented");
}
