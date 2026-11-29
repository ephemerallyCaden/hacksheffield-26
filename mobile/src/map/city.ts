import type { City } from "../../../contracts/city";
import sheffieldJson from "../../../fixtures/city/sheffield.v1.json";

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

/** Computed on the phone from the revealed hexes, which never leave it (P1). */
export function cityCompletion(revealed: ReadonlySet<string>, city: City): CityCompletion {
  throw new Error(`not implemented: ${revealed.size} ${city.name}`);
}
