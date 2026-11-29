import { latLngToCell } from "h3-js";

/** The H3 resolution of a revealable hex. */
export const HEX_RESOLUTION = 9;
/** The store key the revealed set lives under. */
const REVEALED_KEY = "map.revealedHexes";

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

export function createRevealer(options: RevealerOptions = {}): Revealer {
  const cells = new Set(options.revealed ?? []);
  return {
    enter({ lat, lng }) {
      const cell = latLngToCell(lat, lng, HEX_RESOLUTION);
      if (cells.has(cell)) return null;
      cells.add(cell);
      return cell;
    },
    revealed: () => [...cells],
  };
}

export async function saveRevealed(store: KeyValueStore, cells: Iterable<string>): Promise<void> {
  await store.setItem(REVEALED_KEY, JSON.stringify([...cells]));
}

/** A missing or unreadable saved set loads as empty. */
export async function loadRevealed(store: KeyValueStore): Promise<Set<string>> {
  const raw = await store.getItem(REVEALED_KEY);
  if (raw === null) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((cell): cell is string => typeof cell === "string"));
  } catch {
    return new Set();
  }
}
