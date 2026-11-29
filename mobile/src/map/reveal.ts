/** A key-value store, such as a file on the phone (`fileStore.ts`) or memory in tests. */
export type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export type Revealer = {
  /** The newly revealed res-9 cell if `position` is in one the player has never entered, else null. */
  visit(position: { lat: number; lng: number }): string | null;
  readonly revealed: ReadonlySet<string>;
  /** The cell of the last position visited. */
  readonly current: string | null;
};

/** The hexes the player has revealed, starting from `revealed` (a saved set). They stay on the phone (P1). */
export function createRevealer(revealed: Iterable<string> = []): Revealer {
  void revealed;
  throw new Error("not implemented");
}

/** The revealed hexes saved in `store`, or none. */
export async function loadRevealed(store: KeyValueStore): Promise<string[]> {
  void store;
  throw new Error("not implemented");
}

export async function saveRevealed(store: KeyValueStore, revealed: Iterable<string>): Promise<void> {
  void store;
  void revealed;
  throw new Error("not implemented");
}
