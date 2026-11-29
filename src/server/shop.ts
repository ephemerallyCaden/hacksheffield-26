import "server-only";
import type { Cosmetic } from "../../contracts/cosmetic";
import type { District } from "../../contracts/district";
import type { Db } from "@/server/db";
import type { EnvSource } from "@/server/env";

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

/** Handles GET /api/shop?h3=<res-9 cell>: the shop of that cell's res-7 district, or 404 when it has none. */
export async function handleGetShop(req: Request, deps: ShopDeps): Promise<Response> {
  void req;
  void deps;
  throw new Error("not implemented");
}

/** Handles POST /api/purchases: buys a cosmetic from the shop of the posted cell's district. */
export async function handlePostPurchase(req: Request, deps: ShopDeps): Promise<Response> {
  void req;
  void deps;
  throw new Error("not implemented");
}

/** Handles PUT /api/me/equipped: wears an owned cosmetic in its slot, or 409 when the player doesn't own it. */
export async function handlePutEquipped(req: Request, deps: ShopDeps): Promise<Response> {
  void req;
  void deps;
  throw new Error("not implemented");
}
