import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { cellToParent } from "h3-js";
import { z } from "zod";
import { Cosmetic, CosmeticSlot } from "../../contracts/cosmetic";
import { District } from "../../contracts/district";
import { H3Cell } from "../../contracts/h3-cell";
import { PurchaseRequest, type PurchaseResult } from "../../contracts/purchase";
import { getOrCreatePlayer, type Db } from "@/server/db";
import type { EnvSource } from "@/server/env";
import { requirePlayer } from "@/server/player";

/** Every district that has a shop, and every cosmetic those shops sell. */
export type ShopContent = {
  districts: District[];
  cosmetics: Cosmetic[];
};

/** A district's shop as GET /api/shop returns it: the district, and its cosmetics with whether the player owns each. */
export type ShopView = {
  district: District;
  cosmetics: (Cosmetic & { owned: boolean })[];
};

export type ShopDeps = {
  db: Db;
  shops: ShopContent;
  /** Where `APP_SHARED_SECRET` is read from; defaults to `process.env`. */
  env?: EnvSource;
};

const DISTRICT_RESOLUTION = 7;
const FIXTURES_DIR = path.join(process.cwd(), "fixtures");

const ShopCell = H3Cell(9);
const EquipRequest = z.strictObject({ slot: CosmeticSlot, cosmeticId: z.string().min(1) });

function problem(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

async function readAll<T>(dir: string, schema: z.ZodType<T>): Promise<T[]> {
  const names = (await readdir(path.join(FIXTURES_DIR, dir))).filter((name) => name.endsWith(".json")).sort();
  return Promise.all(
    names.map(async (name) => schema.parse(JSON.parse(await readFile(path.join(FIXTURES_DIR, dir, name), "utf8")))),
  );
}

/** Loads the shop content: the district and cosmetic contract fixtures, until the real content lands (#232). */
export async function loadShops(): Promise<ShopContent> {
  const [districts, cosmetics] = await Promise.all([readAll("district", District), readAll("cosmetic", Cosmetic)]);
  console.info("[shop] using fixture data: fixtures/district, fixtures/cosmetic");
  return { districts, cosmetics };
}

/** The ids of the cosmetics the player owns, oldest first. */
export async function ownedCosmetics(db: Db, playerId: string): Promise<string[]> {
  const rows = await db.query<{ cosmetic_id: string }>(
    "select cosmetic_id from player_cosmetics where player_id = $1 order by created_at, cosmetic_id",
    [playerId],
  );
  return rows.map((row) => row.cosmetic_id);
}

async function balanceOf(db: Db, playerId: string): Promise<number> {
  const [row] = await db.query<{ waypoints: number | string }>("select waypoints from players where id = $1", [
    playerId,
  ]);
  return Number(row?.waypoints ?? 0);
}

async function jsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

/** Handles GET /api/shop?h3=<res-9 cell>: the shop of that cell's res-7 district, or 404 when it has none. */
export async function handleGetShop(req: Request, deps: ShopDeps): Promise<Response> {
  const caller = requirePlayer(req);
  if (caller instanceof Response) return caller;
  const cell = ShopCell.safeParse(new URL(req.url).searchParams.get("h3"));
  if (!cell.success) return problem(400, "h3 must be a res-9 H3 cell");

  const districtCell = cellToParent(cell.data, DISTRICT_RESOLUTION);
  const district = deps.shops.districts.find((candidate) => candidate.h3 === districtCell);
  if (!district) return problem(404, "This district has no shop");

  const player = await getOrCreatePlayer(deps.db, caller.deviceId);
  const owned = new Set(await ownedCosmetics(deps.db, player.id));
  const view: ShopView = {
    district,
    cosmetics: deps.shops.cosmetics
      .filter((cosmetic) => cosmetic.district === district.h3)
      .map((cosmetic) => ({ ...cosmetic, owned: owned.has(cosmetic.id) })),
  };
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}

/** Pays for and grants a cosmetic in one statement: nothing changes unless the player can afford it and lacks it. */
async function pay(db: Db, playerId: string, cosmetic: Cosmetic): Promise<boolean> {
  const rows = await db.query<{ cosmetic_id: string }>(
    `with paid as (
       update players set waypoints = waypoints - $3
        where id = $1 and waypoints >= $3
          and not exists (select 1 from player_cosmetics where player_id = $1 and cosmetic_id = $2)
       returning id
     )
     insert into player_cosmetics (player_id, cosmetic_id) select id, $2 from paid returning cosmetic_id`,
    [playerId, cosmetic.id, cosmetic.price],
  );
  return rows.length > 0;
}

async function decide(db: Db, playerId: string, cosmetic: Cosmetic, h3: string): Promise<PurchaseResult["status"]> {
  if (cosmetic.district !== cellToParent(h3, DISTRICT_RESOLUTION)) return "wrong-district";
  if ((await ownedCosmetics(db, playerId)).includes(cosmetic.id)) return "owned";
  if (await pay(db, playerId, cosmetic)) return "bought";
  return (await ownedCosmetics(db, playerId)).includes(cosmetic.id) ? "owned" : "too-poor";
}

/**
 * Handles POST /api/purchases: authenticates the device (with the shared secret, C6) and buys a cosmetic from the
 * shop of the posted cell's district. Returns a `PurchaseResult`. Idempotent on `clientId`.
 */
export async function handlePostPurchase(req: Request, deps: ShopDeps): Promise<Response> {
  const caller = requirePlayer(req, { write: true, env: deps.env });
  if (caller instanceof Response) return caller;
  const parsed = PurchaseRequest.safeParse(await jsonBody(req));
  if (!parsed.success) return problem(400, "Body must be a PurchaseRequest");
  const request = parsed.data;
  const cosmetic = deps.shops.cosmetics.find((candidate) => candidate.id === request.cosmeticId);
  if (!cosmetic) return problem(404, "No shop sells this cosmetic");

  const { db } = deps;
  const player = await getOrCreatePlayer(db, caller.deviceId);
  const [earlier] = await db.query<{ player_id: string; status: PurchaseResult["status"] }>(
    "select player_id, status from purchases where client_id = $1",
    [request.clientId],
  );
  if (earlier && earlier.player_id !== player.id) return problem(409, "clientId belongs to another purchase");

  let status = earlier?.status;
  if (!status) {
    status = await decide(db, player.id, cosmetic, request.h3);
    await db.query(
      `insert into purchases (player_id, client_id, cosmetic_id, status) values ($1, $2, $3, $4)
       on conflict (client_id) do nothing`,
      [player.id, request.clientId, cosmetic.id, status],
    );
  }

  const result: PurchaseResult = {
    status,
    waypoints: await balanceOf(db, player.id),
    cosmetics: await ownedCosmetics(db, player.id),
  };
  return Response.json(result);
}

/**
 * Handles PUT /api/me/equipped: authenticates the device (with the shared secret, C6) and wears an owned cosmetic
 * in its slot, or answers 409 when the player doesn't own it.
 */
export async function handlePutEquipped(req: Request, deps: ShopDeps): Promise<Response> {
  const caller = requirePlayer(req, { write: true, env: deps.env });
  if (caller instanceof Response) return caller;
  const parsed = EquipRequest.safeParse(await jsonBody(req));
  if (!parsed.success) return problem(400, "Body must be { slot, cosmeticId }");
  const { slot, cosmeticId } = parsed.data;
  const cosmetic = deps.shops.cosmetics.find((candidate) => candidate.id === cosmeticId);
  if (cosmetic && cosmetic.slot !== slot) return problem(400, `This cosmetic is worn in the ${cosmetic.slot} slot`);

  const { db } = deps;
  const player = await getOrCreatePlayer(db, caller.deviceId);
  const rows = await db.query<{ slot: string }>(
    `insert into equipped_cosmetics (player_id, slot, cosmetic_id)
     select player_id, $2, cosmetic_id from player_cosmetics where player_id = $1 and cosmetic_id = $3
     on conflict (player_id, slot) do update set cosmetic_id = excluded.cosmetic_id
     returning slot`,
    [player.id, slot, cosmeticId],
  );
  if (rows.length === 0) return problem(409, "You don't own this cosmetic");
  return Response.json({ equipped: await equippedOf(db, player.id) });
}

/** The cosmetic id the player wears in each slot; an empty slot is absent. */
export async function equippedOf(db: Db, playerId: string): Promise<Partial<Record<CosmeticSlot, string>>> {
  const rows = await db.query<{ slot: CosmeticSlot; cosmetic_id: string }>(
    "select slot, cosmetic_id from equipped_cosmetics where player_id = $1",
    [playerId],
  );
  return Object.fromEntries(rows.map((row) => [row.slot, row.cosmetic_id]));
}
