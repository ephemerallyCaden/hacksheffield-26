import { latLngToCell } from "h3-js";
import { z } from "zod";
import { H3Cell } from "../../../contracts/hex-info";
import { RESOLUTION } from "./board";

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

const KEY = "map.revealed";
const Saved = z.array(H3Cell);

/** The hexes the player has revealed, starting from `revealed` (a saved set). They stay on the phone (P1). */
export function createRevealer(revealed: Iterable<string> = []): Revealer {
  const cells = new Set(revealed);
  let current: string | null = null;
  return {
    visit({ lat, lng }) {
      current = latLngToCell(lat, lng, RESOLUTION);
      if (cells.has(current)) return null;
      cells.add(current);
      return current;
    },
    revealed: cells,
    get current() {
      return current;
    },
  };
}

/** The revealed hexes saved in `store`, or none if they can't be read. */
export async function loadRevealed(store: KeyValueStore): Promise<string[]> {
  try {
    const text = await store.getItem(KEY);
    return text === null ? [] : Saved.parse(JSON.parse(text));
  } catch (error) {
    console.log("could not read the revealed hexes, starting from none", error);
    return [];
  }
}

export async function saveRevealed(store: KeyValueStore, revealed: Iterable<string>): Promise<void> {
  await store.setItem(KEY, JSON.stringify([...revealed]));
}
