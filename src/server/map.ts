import "server-only";
import { cellToLatLng, greatCircleDistance, gridDisk, gridRing, polygonToCells } from "h3-js";
import { MapLayers } from "../../contracts/map-layers";
import { getHexInfo, type HexInfoOptions } from "@/server/hexes";

const HEX_RESOLUTION = 9;
const MAX_BBOX_KM = 5;
const HINT_SEED = 57;
const HINT_RADIUS = 1;
const HINT_OFFSET = 2;

type Bbox = { w: number; s: number; e: number; n: number };

function problem(status: number, error: string): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function parseBbox(raw: string | null): Bbox | string {
  if (raw === null) return "Missing bbox=w,s,e,n";
  const parts = raw.split(",");
  if (parts.length !== 4 || parts.some((part) => part.trim() === "")) return "bbox must be w,s,e,n";
  const [w, s, e, n] = parts.map(Number);
  if (![w, s, e, n].every(Number.isFinite)) return "bbox must be four numbers";
  if (w < -180 || e > 180 || s < -90 || n > 90 || w >= e || s >= n) return "bbox must be w,s,e,n with w < e and s < n";
  const mid = (s + n) / 2;
  const width = greatCircleDistance([mid, w], [mid, e], "km");
  const height = greatCircleDistance([s, w], [n, w], "km");
  if (Math.max(width, height) > MAX_BBOX_KM) return `bbox is more than ${MAX_BBOX_KM} km across`;
  return { w, s, e, n };
}

function inside(cell: string, bbox: Bbox): boolean {
  const [lat, lng] = cellToLatLng(cell);
  return lng >= bbox.w && lng <= bbox.e && lat >= bbox.s && lat <= bbox.n;
}

/** A fixed-seed FNV-1a hash, so the same gem always gets the same hint. */
function seededHash(text: string): number {
  let hash = 0x811c9dc5 ^ HINT_SEED;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * An offset disk around a cell 2 rings from the gem, so the gem is never in it. It depends only on the gem,
 * never on the bbox it is read through.
 */
function hintDisk(gem: string): string[] {
  const candidates = gridRing(gem, HINT_OFFSET).sort();
  const centre = candidates[seededHash(gem) % candidates.length];
  return gridDisk(centre, HINT_RADIUS);
}

/**
 * `GET /api/map?bbox=w,s,e,n`: the public `MapLayers` (hint hexes and dead-zone hexes) inside the bbox.
 * 400 for a missing or malformed bbox, or one more than 5 km across.
 */
export async function handleGetMap(request: Request, options: HexInfoOptions = {}): Promise<Response> {
  const bbox = parseBbox(new URL(request.url).searchParams.get("bbox"));
  if (typeof bbox === "string") return problem(400, bbox);

  const ring = [
    [bbox.s, bbox.w],
    [bbox.s, bbox.e],
    [bbox.n, bbox.e],
    [bbox.n, bbox.w],
  ];
  const cells = polygonToCells(ring, HEX_RESOLUTION);
  const hexes = await Promise.all(cells.map((cell) => getHexInfo(cell, options)));

  // Any gem whose hint disk can reach into the bbox, including gems just outside it.
  const reach = new Set(cells.flatMap((cell) => gridDisk(cell, HINT_OFFSET + HINT_RADIUS)));
  const nearby = await Promise.all([...reach].map((cell) => getHexInfo(cell, options)));
  const gems = new Set(nearby.filter((hex) => hex.gem).map((hex) => hex.h3));
  const hints = new Set<string>();
  for (const gem of [...gems].sort()) {
    for (const cell of hintDisk(gem)) {
      if (!gems.has(cell) && inside(cell, bbox)) hints.add(cell);
    }
  }
  const deadZones = hexes
    .filter((hex) => hex.deadZoneHint && !gems.has(hex.h3))
    .map((hex) => hex.h3)
    .sort();

  const layers = MapLayers.parse({ hints: [...hints].sort(), deadZones });
  return Response.json(layers, { headers: { "Cache-Control": "no-store" } });
}
