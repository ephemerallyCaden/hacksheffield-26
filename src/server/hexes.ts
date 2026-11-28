import "server-only";
import type { HexInfo } from "../../contracts/hex-info";
import type { EnvSource } from "@/server/env";

export type HexInfoOptions = {
  /** Where env values come from; defaults to `process.env`. */
  env?: EnvSource;
  /** The directory holding `data/` and `fixtures/`; defaults to `process.cwd()`. */
  root?: string;
};

/**
 * The server-only `HexInfo` for a res-9 hex: from `data/hexes.json`, or in demo mode (or with no data file)
 * from `fixtures/rarity/sample.v1.json`, falling back to `fixtures/hexinfo/sample.v1.json`.
 * Throws for a hex that isn't resolution 9.
 */
export async function getHexInfo(h3: string, options: HexInfoOptions = {}): Promise<HexInfo> {
  void h3;
  void options;
  throw new Error("not implemented");
}
