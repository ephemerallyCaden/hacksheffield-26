import { z } from "zod";
import { H3Cell } from "./hex-info";

/** The map's tile types (design/map/MAP-STYLE.md → "Terrain types → data"). */
export const Terrain = z.enum(["grass", "field", "woodland", "moor", "water", "path", "town"]);
export type Terrain = z.infer<typeof Terrain>;

/** The landmark a hex's tile shows as an icon prop, the most notable one when a hex has several. */
export const LandmarkType = z.enum(["peak", "viewpoint", "trig", "church", "ruins", "heritage", "memorial"]);
export type LandmarkType = z.infer<typeof LandmarkType>;

/**
 * One hex's terrain, derived by `pipeline/terrain.py` from open data (#100). Terrain isn't secret, unlike rarity,
 * so it ships to the phone inside the app as a static map pack, not through `GET /api/map`: the map then draws with
 * no signal (the release APK cold-starts in airplane mode), and the pack is small (~20 KB for the demo area).
 */
export const HexTerrain = z.strictObject({
  h3: H3Cell.refine((cell) => cell.startsWith("89"), "an H3 res-9 cell"),
  terrain: Terrain,
  /** Mean elevation over the hex, in metres (Copernicus DEM). */
  elevation: z.number().min(-50).max(1500),
  landmark: LandmarkType.optional(),
  /** Population density of the hex's res-8 parent (Kontur), scaled 0–1 against the area's 95th percentile. */
  density: z.number().min(0).max(1),
});
export type HexTerrain = z.infer<typeof HexTerrain>;

/** A map pack: each hex of the area once. */
export const TerrainPack = z
  .array(HexTerrain)
  .min(1)
  .superRefine((hexes, ctx) => {
    const seen = new Set<string>();
    hexes.forEach((hex, i) => {
      if (seen.has(hex.h3)) ctx.addIssue({ code: "custom", path: [i, "h3"], message: `duplicate hex ${hex.h3}` });
      seen.add(hex.h3);
    });
  });
export type TerrainPack = z.infer<typeof TerrainPack>;
