import "server-only";
import type { HexInfoOptions } from "@/server/hexes";

/**
 * `GET /api/map?bbox=w,s,e,n`: the public `MapLayers` (hint hexes and dead-zone hexes) inside the bbox.
 * 400 for a missing or malformed bbox, or one more than 5 km across.
 */
export async function handleGetMap(request: Request, options: HexInfoOptions = {}): Promise<Response> {
  void request;
  void options;
  throw new Error("not implemented");
}
