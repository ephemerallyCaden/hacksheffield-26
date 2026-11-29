/** A position on the phone. It never leaves the phone; only H3 cells do (P1). */
export interface LatLng {
  lat: number;
  lng: number;
}

/** The key-value store the revealed set persists through (AsyncStorage's shape), injected so tests use memory. */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface Revealer {
  /** Feeds the next position. Returns the res-9 cell if it is entered for the first time, otherwise null. */
  enter(position: LatLng): string | null;
  /** Every revealed res-9 cell, the saved ones included. */
  revealed(): string[];
}

export interface RevealerOptions {
  /** Cells already revealed, e.g. loaded from the store. */
  revealed?: Iterable<string>;
}

export function createRevealer(_options: RevealerOptions = {}): Revealer {
  throw new Error("not implemented");
}

export async function saveRevealed(_store: KeyValueStore, _cells: Iterable<string>): Promise<void> {
  throw new Error("not implemented");
}

export async function loadRevealed(_store: KeyValueStore): Promise<Set<string>> {
  throw new Error("not implemented");
}
