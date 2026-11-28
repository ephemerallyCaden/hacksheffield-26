import { z } from "zod";

export const HexTerrain = z.never();
export type HexTerrain = z.infer<typeof HexTerrain>;

export const TerrainPack = z.never();
export type TerrainPack = z.infer<typeof TerrainPack>;
