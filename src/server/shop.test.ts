import { readFileSync } from "node:fs";
import path from "node:path";
import { cellToParent } from "h3-js";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { Cosmetic } from "../../contracts/cosmetic";
import { District } from "../../contracts/district";
import { PlayerProfile } from "../../contracts/player-profile";
import { PurchaseRequest, PurchaseResult } from "../../contracts/purchase";
import { FIXTURE_CONTRACTS } from "../../contracts/registry";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handleGetMe } from "@/server/profile";
import { handleGetShop, handlePostPurchase, handlePutEquipped, type ShopContent } from "@/server/shop";

const ROOT = path.join(import.meta.dirname, "..", "..");
const read = (relativePath: string): unknown => JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));
const catalogue = parseCatalogue(read("fixtures/local-catalogue/demo.v1.json"));

// The contract fixtures, so these handler tests don't depend on the shipped shop content (catalogue/economy.v1.json, #232).
const WESTON = District.parse(read("fixtures/district/weston-park.v1.json"));
const BOBBLE_HAT = Cosmetic.parse(read("fixtures/cosmetic/weston-park-bobble-hat.v1.json"));
const PURCHASE = PurchaseRequest.parse(read("fixtures/purchase-request/bobble-hat.v1.json"));

/** Sheffield Cathedral's res-9 cell (design/map/DEMO-AREA.md), in a different district from Weston Park. */
const CATHEDRAL_H3 = "8919420c973ffff";
const CATHEDRAL = District.parse({ h3: cellToParent(CATHEDRAL_H3, 7), name: "Cathedral Quarter", shopId: "cathedral" });
const CATHEDRAL_SCARF = Cosmetic.parse({
  id: "cathedral-scarf",
  name: "Cathedral Scarf",
  slot: "accessory",
  district: CATHEDRAL.h3,
  price: 10,
  sprite: "cathedral-scarf",
});
const SHOPS: ShopContent = { districts: [WESTON, CATHEDRAL], cosmetics: [BOBBLE_HAT, CATHEDRAL_SCARF] };
/** A res-9 cell whose district has no shop. */
const NO_SHOP_H3 = "89195da49b7ffff";

const SECRET = "test-shared-secret";
const ENV = { APP_SHARED_SECRET: SECRET };
const BASE = "http://127.0.0.1:3000";

let db: Db;
let sequence = 0;
const uuid = (): string => `00000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;
const device = (): string => `40000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;

beforeAll(async () => {
  db = await createMemoryDb();
  await migrate(db);
}, 30_000);

beforeEach(async () => {
  await resetDb(db);
});

afterAll(async () => {
  await db?.close();
});

async function withWaypoints(deviceId: string, waypoints: number): Promise<void> {
  const player = await getOrCreatePlayer(db, deviceId);
  await db.query("update players set waypoints = $2 where id = $1", [player.id, waypoints]);
}

const deps = () => ({ db, shops: SHOPS, env: ENV });

function shop(deviceId: string, h3: string): Promise<Response> {
  return handleGetShop(new Request(`${BASE}/api/shop?h3=${h3}`, { headers: { "X-Device-Id": deviceId } }), deps());
}

async function buy(deviceId: string, body: PurchaseRequest, secret: string | null = SECRET): Promise<Response> {
  const headers: Record<string, string> = { "X-Device-Id": deviceId, "Content-Type": "application/json" };
  if (secret) headers["X-App-Secret"] = secret;
  return handlePostPurchase(
    new Request(`${BASE}/api/purchases`, { method: "POST", headers, body: JSON.stringify(body) }),
    deps(),
  );
}

async function bought(deviceId: string, body: PurchaseRequest): Promise<PurchaseResult> {
  const res = await buy(deviceId, body);
  expect(res.status).toBe(200);
  const json: unknown = await res.json();
  expect(PurchaseResult.safeParse(json).error).toBeUndefined();
  return PurchaseResult.parse(json);
}

function equip(deviceId: string, slot: string, cosmeticId: string, secret: string | null = SECRET): Promise<Response> {
  const headers: Record<string, string> = { "X-Device-Id": deviceId, "Content-Type": "application/json" };
  if (secret) headers["X-App-Secret"] = secret;
  return handlePutEquipped(
    new Request(`${BASE}/api/me/equipped`, { method: "PUT", headers, body: JSON.stringify({ slot, cosmeticId }) }),
    deps(),
  );
}

async function me(deviceId: string): Promise<PlayerProfile> {
  const res = await handleGetMe(new Request(`${BASE}/api/me`, { headers: { "X-Device-Id": deviceId } }), {
    db,
    catalogue,
  });
  expect(res.status).toBe(200);
  const json: unknown = await res.json();
  expect(PlayerProfile.safeParse(json).error).toBeUndefined();
  return PlayerProfile.parse(json);
}

describe("District shops (#233)", () => {
  test("the registered Shop contract validates a fixture and the live shop response (#314)", async () => {
    const response = await shop(device(), PURCHASE.h3);
    expect(response.status).toBe(200);
    const payload = await response.json();
    const registered = FIXTURE_CONTRACTS.find(({ dir }) => dir === "shop");
    expect(registered).toBeDefined();
    const fixture = read("fixtures/shop/weston-park.v1.json");
    expect(payload).toEqual(fixture);
    expect(registered?.schema.safeParse(payload).success).toBe(true);
    expect(registered?.schema.safeParse({ ...payload, unexpected: true }).success).toBe(false);
    expect(registered?.schema.safeParse({
      ...payload,
      cosmetics: [{ ...BOBBLE_HAT, owned: "false" }],
    }).success).toBe(false);
  });

  test("GET /api/shop?h3=<res-9 cell> returns the shop of that cell's res-7 district (its cosmetics, prices, and which ones the player owns), or 404 when the district has no shop", async () => {
    expect(cellToParent(PURCHASE.h3, 7)).toBe(WESTON.h3);
    expect(CATHEDRAL.h3).not.toBe(WESTON.h3);
    const player = device();
    await withWaypoints(player, 100);

    const before = await shop(player, PURCHASE.h3);
    expect(before.status).toBe(200);
    const fresh = (await before.json()) as { district: { h3: string }; cosmetics: Record<string, unknown>[] };
    expect(fresh.district.h3).toBe(WESTON.h3);
    expect(fresh.cosmetics).toEqual([expect.objectContaining({ id: BOBBLE_HAT.id, price: BOBBLE_HAT.price, owned: false })]);

    await bought(player, PURCHASE);
    const after = (await (await shop(player, PURCHASE.h3)).json()) as { cosmetics: Record<string, unknown>[] };
    expect(after.cosmetics).toEqual([expect.objectContaining({ id: BOBBLE_HAT.id, owned: true })]);

    const other = (await (await shop(player, CATHEDRAL_H3)).json()) as { district: { h3: string }; cosmetics: Record<string, unknown>[] };
    expect(other.district.h3).toBe(CATHEDRAL.h3);
    expect(other.cosmetics).toEqual([expect.objectContaining({ id: CATHEDRAL_SCARF.id, price: 10, owned: false })]);

    expect((await shop(player, NO_SHOP_H3)).status).toBe(404);
  });

  test("POST /api/purchases returns bought and the new balance when affordable; too-poor (no change) when not; wrong-district for another district's cosmetic; owned when already bought", async () => {
    const poor = device();
    await withWaypoints(poor, BOBBLE_HAT.price - 1);
    const tooPoor = await bought(poor, { ...PURCHASE, clientId: uuid() });
    expect(tooPoor).toEqual({ status: "too-poor", waypoints: BOBBLE_HAT.price - 1, cosmetics: [] });
    expect((await me(poor)).waypoints).toBe(BOBBLE_HAT.price - 1);

    const rich = device();
    await withWaypoints(rich, 40);
    expect(await bought(rich, { ...PURCHASE, clientId: uuid() })).toEqual({
      status: "bought",
      waypoints: 40 - BOBBLE_HAT.price,
      cosmetics: [BOBBLE_HAT.id],
    });

    const wrong = await bought(rich, { clientId: uuid(), cosmeticId: CATHEDRAL_SCARF.id, h3: PURCHASE.h3 });
    expect(wrong).toEqual({ status: "wrong-district", waypoints: 40 - BOBBLE_HAT.price, cosmetics: [BOBBLE_HAT.id] });

    const again = await bought(rich, { ...PURCHASE, clientId: uuid() });
    expect(again).toEqual({ status: "owned", waypoints: 40 - BOBBLE_HAT.price, cosmetics: [BOBBLE_HAT.id] });
    expect((await me(rich)).waypoints).toBe(40 - BOBBLE_HAT.price);
  });

  test("POST /api/purchases with the same clientId twice buys once", async () => {
    const player = device();
    await withWaypoints(player, 100);
    const request = { ...PURCHASE, clientId: uuid() };

    const first = await bought(player, request);
    const second = await bought(player, request);
    expect(first.waypoints).toBe(100 - BOBBLE_HAT.price);
    expect(second.waypoints).toBe(100 - BOBBLE_HAT.price);
    expect(second.cosmetics).toEqual([BOBBLE_HAT.id]);

    const profile = await me(player);
    expect(profile.waypoints).toBe(100 - BOBBLE_HAT.price);
    expect(profile.cosmetics).toEqual([BOBBLE_HAT.id]);
  });

  test("PUT /api/me/equipped sets the equipped cosmetic for a slot (only an owned one; otherwise 409), and GET /api/me returns waypoints, cosmetics and equipped", async () => {
    const player = device();
    await withWaypoints(player, 30);

    expect((await equip(player, "hat", BOBBLE_HAT.id)).status).toBe(409);
    expect((await me(player)).equipped ?? {}).toEqual({});

    await bought(player, { ...PURCHASE, clientId: uuid() });
    expect((await equip(player, "hat", BOBBLE_HAT.id)).status).toBe(200);
    expect((await equip(player, "accessory", CATHEDRAL_SCARF.id)).status).toBe(409);

    const profile = await me(player);
    expect(profile.waypoints).toBe(30 - BOBBLE_HAT.price);
    expect(profile.cosmetics).toEqual([BOBBLE_HAT.id]);
    expect(profile.equipped).toEqual({ hat: BOBBLE_HAT.id });
  });

  test("No request or table carries a latitude or longitude (P1); writes need the shared secret (C6)", async () => {
    const coordinate = /^(lat|lng|lon|long|latitude|longitude)$/i;
    expect(Object.keys(PurchaseRequest.shape).filter((key) => coordinate.test(key))).toEqual([]);

    const player = device();
    await withWaypoints(player, 100);
    expect((await buy(player, { ...PURCHASE, clientId: uuid() }, null)).status).toBe(401);
    expect((await buy(player, { ...PURCHASE, clientId: uuid() }, "wrong-secret")).status).toBe(401);
    expect((await me(player)).waypoints).toBe(100);

    await bought(player, { ...PURCHASE, clientId: uuid() });
    expect((await equip(player, "hat", BOBBLE_HAT.id, null)).status).toBe(401);
    expect((await me(player)).equipped ?? {}).toEqual({});

    const columns = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public'",
    );
    expect(columns.filter((column) => coordinate.test(column.column_name))).toEqual([]);
  });
});
