import type { z } from "zod";
import { GeminiInteraction, GroqChatCompletion, ProviderError } from "./ai-response";
import { City } from "./city";
import { ClassifyResult } from "./classify-result";
import { Cosmetic } from "./cosmetic";
import { CoverPack } from "./cover";
import { StreetPack } from "./streets";
import { DetectionRecording } from "./detection";
import { District } from "./district";
import { FindRequest } from "./find-request";
import { FindResult } from "./find-result";
import { HexInfo, HexInfoSample } from "./hex-info";
import { ItemCategory } from "./item-category";
import { Leaderboard } from "./leaderboard";
import { LocalCatalogue } from "./local-catalogue";
import { Loot } from "./loot";
import { MapLayers } from "./map-layers";
import { Marker } from "./marker";
import { PlayerProfile } from "./player-profile";
import { Progression } from "./progression";
import { PublicProfile } from "./public-profile";
import { PurchaseRequest, PurchaseResult } from "./purchase";
import { Shop } from "./shop";
import { TerrainPack } from "./terrain";
import { TierStyles } from "./tier";
import { DemoTrack } from "./track";

/**
 * Which contract every recorded fixture must satisfy: `fixtures/<dir>/**.json` is validated against `schema`.
 * Adding a contract: export the schema from its own file here in `contracts/`, add a fixture under `fixtures/`,
 * and add the pair below. `contracts.test.ts` fails on a fixture without a contract, and on a contract without a fixture.
 */
export const FIXTURE_CONTRACTS: ReadonlyArray<{ dir: string; schema: z.ZodType }> = [
  { dir: "tier", schema: TierStyles },
  { dir: "item-category", schema: ItemCategory },
  { dir: "local-catalogue", schema: LocalCatalogue },
  { dir: "marker", schema: Marker },
  { dir: "detect", schema: DetectionRecording },
  { dir: "loot", schema: Loot },
  { dir: "find-request", schema: FindRequest },
  { dir: "find-result", schema: FindResult },
  { dir: "classify-result", schema: ClassifyResult },
  { dir: "player-profile", schema: PlayerProfile },
  { dir: "hexinfo", schema: HexInfo },
  { dir: "rarity", schema: HexInfoSample },
  { dir: "map-layers", schema: MapLayers },
  { dir: "progression", schema: Progression },
  { dir: "district", schema: District },
  { dir: "cosmetic", schema: Cosmetic },
  { dir: "shop", schema: Shop },
  { dir: "purchase-request", schema: PurchaseRequest },
  { dir: "purchase-result", schema: PurchaseResult },
  { dir: "terrain", schema: TerrainPack },
  { dir: "cover", schema: CoverPack },
  { dir: "city", schema: City },
  { dir: "streets", schema: StreetPack },
  { dir: "tracks", schema: DemoTrack },
  { dir: "leaderboard", schema: Leaderboard },
  { dir: "public-profile", schema: PublicProfile },
  { dir: "ai/gemini", schema: GeminiInteraction },
  { dir: "ai/groq", schema: GroqChatCompletion },
  { dir: "ai/errors", schema: ProviderError },
];
