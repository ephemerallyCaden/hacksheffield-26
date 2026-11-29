import { uncompactCells } from "h3-js";
import type { City } from "../../../contracts/city";
import sheffieldJson from "../../../fixtures/city/sheffield.v1.json";
import { HEX_RESOLUTION } from "./reveal";

/** The City of Sheffield's res-9 cells, from its OSM boundary (`pipeline/city-cells.mjs`, #298). */
export const SHEFFIELD: City = sheffieldJson;

/** How much of a city you have explored. */
export interface CityCompletion {
  /** The city's res-9 cells you have revealed. */
  revealed: number;
  /** The city's res-9 cells. */
  total: number;
  /** `revealed / total`, 0–1, for a progress bar. */
  share: number;
  /** The share as a percentage, rounded down: one decimal below 10% ("0.4%"), whole numbers from 10% ("37%"). */
  label: string;
}

/** Each city's res-9 cells, uncompacted on its first use. */
const expanded = new WeakMap<City, ReadonlySet<string>>();

function cityCells(city: City): ReadonlySet<string> {
  let cells = expanded.get(city);
  if (!cells) {
    cells = new Set(uncompactCells(city.cells, HEX_RESOLUTION));
    expanded.set(city, cells);
  }
  return cells;
}

/** Computed on the phone from the revealed hexes, which never leave it (P1). */
export function cityCompletion(revealed: ReadonlySet<string>, city: City): CityCompletion {
  const cells = cityCells(city);
  let count = 0;
  for (const cell of revealed) if (cells.has(cell)) count++;
  const tenths = Math.floor((count * 1000) / city.total);
  const label = tenths < 100 ? `${(tenths / 10).toFixed(1)}%` : `${Math.floor(tenths / 10)}%`;
  return { revealed: count, total: city.total, share: count / city.total, label };
}
