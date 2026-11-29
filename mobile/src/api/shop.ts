import { z } from "zod";
import { Cosmetic, type CosmeticSlot } from "../../../contracts/cosmetic";
import { District } from "../../../contracts/district";
import { PlayerProfile } from "../../../contracts/player-profile";
import { PurchaseResult, type PurchaseRequest } from "../../../contracts/purchase";
import type { ApiClient } from "./client";
import { request, type ApiError } from "./request";

/** `GET /api/shop`'s answer (#233's `ShopView`): the district, and its cosmetics with whether the player owns each. */
const ShopAnswerSchema = z.object({
  district: District,
  cosmetics: z.array(Cosmetic.extend({ owned: z.boolean() })),
});
export type ShopAnswer = z.infer<typeof ShopAnswerSchema>;

/** `PUT /api/me/equipped`'s answer: what is worn, as `PlayerProfile.equipped`. */
const EquipAnswerSchema = z.object({ equipped: PlayerProfile.shape.equipped.unwrap() });
/** The cosmetic id worn in each slot; an empty slot is absent. */
export type Equipped = NonNullable<PlayerProfile["equipped"]>;

/** What `GET /api/shop` came back with: the shop, `none` when the district has no shop (404), or how it failed. */
export type ShopFetch = { kind: "shop"; shop: ShopAnswer } | { kind: "none" } | ApiError;

/** What `POST /api/purchases` came back with: the `PurchaseResult`, `unknown` when no shop sells the cosmetic (404), or how it failed. */
export type PurchaseFetch = { kind: "result"; result: PurchaseResult } | { kind: "unknown" } | ApiError;

/** What `PUT /api/me/equipped` came back with: what is worn now, `not-owned` (409), or how it failed. */
export type EquipFetch = { kind: "equipped"; equipped: Equipped } | { kind: "not-owned" } | ApiError;

/** Fetches the shop of the district `h3` (a res-9 cell) is in. Never throws; times out after 10 s. */
export async function fetchShop(client: ApiClient, h3: string): Promise<ShopFetch> {
  const path = `/api/shop?h3=${encodeURIComponent(h3)}`;
  const answer = await request(client, "shop fetch", path, { method: "GET", expected: 404 }, ShopAnswerSchema);
  if (answer.kind === "ok") return { kind: "shop", shop: answer.data };
  if (answer.kind === "expected") return { kind: "none" };
  return answer;
}

/** Buys a cosmetic from inside its district. Sends only the clientId, the cosmetic and the res-9 cell (P1). Never throws; times out after 10 s. */
export async function buyCosmetic(client: ApiClient, { clientId, cosmeticId, h3 }: PurchaseRequest): Promise<PurchaseFetch> {
  const body: PurchaseRequest = { clientId, cosmeticId, h3 };
  const answer = await request(client, "purchase", "/api/purchases", { method: "POST", body, expected: 404 }, PurchaseResult);
  if (answer.kind === "ok") return { kind: "result", result: answer.data };
  if (answer.kind === "expected") return { kind: "unknown" };
  return answer;
}

/** Wears an owned cosmetic in its slot. Never throws; times out after 10 s. */
export async function equipCosmetic(client: ApiClient, { slot, cosmeticId }: { slot: CosmeticSlot; cosmeticId: string }): Promise<EquipFetch> {
  const init = { method: "PUT", body: { slot, cosmeticId }, expected: 409 };
  const answer = await request(client, "equip", "/api/me/equipped", init, EquipAnswerSchema);
  if (answer.kind === "ok") return { kind: "equipped", equipped: answer.data.equipped };
  if (answer.kind === "expected") return { kind: "not-owned" };
  return answer;
}
