import { z } from "zod";
import { Cosmetic, CosmeticSlot } from "../../../contracts/cosmetic";
import { District } from "../../../contracts/district";
import { PurchaseResult, type PurchaseRequest } from "../../../contracts/purchase";
import type { ApiClient } from "./client";
import type { ProfileError } from "./me";

/** `GET /api/shop`'s answer (#233's `ShopView`): the district, and its cosmetics with whether the player owns each. */
export const ShopAnswer = z.object({
  district: District,
  cosmetics: z.array(Cosmetic.extend({ owned: z.boolean() })),
});
export type ShopAnswer = z.infer<typeof ShopAnswer>;

/** The cosmetic id worn in each slot; an empty slot is absent. */
const Equipped = z.partialRecord(CosmeticSlot, z.string().min(1));
export type Equipped = z.infer<typeof Equipped>;

/** What `GET /api/shop` came back with: the shop, `none` when the district has no shop (404), or how it failed. */
export type ShopFetch = { kind: "shop"; shop: ShopAnswer } | { kind: "none" } | ProfileError;

/** What `POST /api/purchases` came back with: the `PurchaseResult`, `unknown` when no shop sells the cosmetic (404), or how it failed. */
export type PurchaseFetch = { kind: "result"; result: PurchaseResult } | { kind: "unknown" } | ProfileError;

/** What `PUT /api/me/equipped` came back with: what is worn now, `not-owned` (409), or how it failed. */
export type EquipFetch = { kind: "equipped"; equipped: Equipped } | { kind: "not-owned" } | ProfileError;

/** Fetches the shop of the district `h3` (a res-9 cell) is in. Never throws; times out after 10 s. */
export async function fetchShop(_client: ApiClient, _h3: string): Promise<ShopFetch> {
  throw new Error("not implemented");
}

/** Buys a cosmetic from inside its district. Sends only the clientId, the cosmetic and the res-9 cell (P1). Never throws; times out after 10 s. */
export async function buyCosmetic(_client: ApiClient, _purchase: PurchaseRequest): Promise<PurchaseFetch> {
  throw new Error("not implemented");
}

/** Wears an owned cosmetic in its slot. Never throws; times out after 10 s. */
export async function equipCosmetic(_client: ApiClient, _wear: { slot: CosmeticSlot; cosmeticId: string }): Promise<EquipFetch> {
  throw new Error("not implemented");
}
