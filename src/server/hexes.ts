import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getResolution, isValidCell } from "h3-js";
import { z } from "zod";
import { HexInfo } from "../../contracts/hex-info";
import { type EnvSource, isDemoMode } from "@/server/env";

const HEX_RESOLUTION = 9;
const DEFAULT_RARITY = 50;

const DATA_FILE = "data/hexes.json";
const RARITY_FIXTURE = "fixtures/rarity/sample.v1.json";
const CONTRACT_FIXTURE = "fixtures/hexinfo/sample.v1.json";

const HexInfoFile = z.union([z.array(HexInfo), HexInfo.transform((hex) => [hex])]);

export type HexInfoOptions = {
  /** Where env values come from; defaults to `process.env`. */
  env?: EnvSource;
  /** The directory holding `data/` and `fixtures/`; defaults to `process.cwd()`. */
  root?: string;
};

const loaded = new Map<string, Promise<Map<string, HexInfo>>>();

async function readHexFile(root: string, relativePath: string): Promise<Map<string, HexInfo> | null> {
  let text: string;
  try {
    text = await readFile(path.join(root, relativePath), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  const hexes = HexInfoFile.parse(JSON.parse(text));
  return new Map(hexes.map((hex) => [hex.h3, hex]));
}

async function loadHexes(root: string, demo: boolean): Promise<Map<string, HexInfo>> {
  const candidates = demo ? [RARITY_FIXTURE, CONTRACT_FIXTURE] : [DATA_FILE, RARITY_FIXTURE, CONTRACT_FIXTURE];
  for (const file of candidates) {
    const hexes = await readHexFile(root, file);
    if (!hexes) continue;
    if (file === DATA_FILE) console.info(`[hexes] using rarity data: ${file}`);
    else console.info(`[hexes] using fixture data: ${file}`);
    return hexes;
  }
  console.warn(`[hexes] no rarity data found; every hex gets the default rarity`);
  return new Map();
}

function defaultHexInfo(h3: string): HexInfo {
  return {
    h3,
    rarity: DEFAULT_RARITY,
    tier: "uncommon",
    items: ["street-furniture", "tree"],
    placeName: null,
    gem: false,
    deadZoneHint: false,
  };
}

/**
 * The server-only `HexInfo` for a res-9 hex: from `data/hexes.json`, or in demo mode (or with no data file)
 * from `fixtures/rarity/sample.v1.json`, falling back to `fixtures/hexinfo/sample.v1.json`.
 * A hex outside the data gets a default `HexInfo`. Throws for a hex that isn't resolution 9.
 */
export async function getHexInfo(h3: string, options: HexInfoOptions = {}): Promise<HexInfo> {
  if (!isValidCell(h3) || getResolution(h3) !== HEX_RESOLUTION) {
    throw new Error(`Not a resolution-${HEX_RESOLUTION} H3 cell: ${h3}`);
  }
  const root = options.root ?? process.cwd();
  const demo = isDemoMode(options.env ?? process.env);
  const key = `${demo ? "demo" : "live"}:${root}`;
  let hexes = loaded.get(key);
  if (!hexes) {
    hexes = loadHexes(root, demo);
    loaded.set(key, hexes);
    hexes.catch(() => loaded.delete(key));
  }
  return (await hexes).get(h3) ?? defaultHexInfo(h3);
}
