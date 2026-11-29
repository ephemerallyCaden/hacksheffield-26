import { z } from "zod";
import { Cosmetic, CosmeticSlot } from "../../../contracts/cosmetic";
import { District } from "../../../contracts/district";
import { PurchaseResult, type PurchaseRequest } from "../../../contracts/purchase";
import { identityHeaders } from "../identity";
import type { ApiClient } from "./client";
import type { ProfileError } from "./me";

/** `GET /api/shop`'s answer (#233's `ShopView`): the district, and its cosmetics with whether the player owns each. */
const ShopAnswerSchema = z.object({
  district: District,
  cosmetics: z.array(Cosmetic.extend({ owned: z.boolean() })),
});
export type ShopAnswer = z.infer<typeof ShopAnswerSchema>;

/** `PUT /api/me/equipped`'s answer: the cosmetic id worn in each slot; an empty slot is absent. */
const EquipAnswerSchema = z.object({ equipped: z.partialRecord(CosmeticSlot, z.string().min(1)) });
export type Equipped = z.infer<typeof EquipAnswerSchema>["equipped"];

/** What `GET /api/shop` came back with: the shop, `none` when the district has no shop (404), or how it failed. */
export type ShopFetch = { kind: "shop"; shop: ShopAnswer } | { kind: "none" } | ProfileError;

/** What `POST /api/purchases` came back with: the `PurchaseResult`, `unknown` when no shop sells the cosmetic (404), or how it failed. */
export type PurchaseFetch = { kind: "result"; result: PurchaseResult } | { kind: "unknown" } | ProfileError;

/** What `PUT /api/me/equipped` came back with: what is worn now, `not-owned` (409), or how it failed. */
export type EquipFetch = { kind: "equipped"; equipped: Equipped } | { kind: "not-owned" } | ProfileError;

/** `fetchProfile`'s timeout. */
const SHOP_TIMEOUT_MS = 10_000;

type Call<T> = { kind: "ok"; data: T } | { kind: "expected"; status: number } | ProfileError;

/**
 * One request with the device's identity headers and a 10 s timeout, its failures mapped like `fetchProfile`'s. A
 * status in `expected` comes back as itself, unread; any other answer must be 2xx JSON that passes `schema`.
 */
async function call<T>(
  client: ApiClient,
  what: string,
  path: string,
  init: { method: string; body?: unknown },
  schema: z.ZodType<T>,
  expected: readonly number[],
): Promise<Call<T>> {
  const headers = await identityHeaders(client.store);
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, SHOP_TIMEOUT_MS);

  let status: number;
  let body: string;
  try {
    const res = await client.fetch(`${client.baseUrl}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
    status = res.status;
    body = await res.text();
  } catch (error) {
    if (timedOut) {
      console.warn(`${what} got no answer within ${SHOP_TIMEOUT_MS / 1000} s`);
      return { kind: "timeout" };
    }
    console.warn(`${what} failed (${error instanceof Error ? error.message : String(error)})`);
    return { kind: "network" };
  } finally {
    clearTimeout(timer);
  }

  if (expected.includes(status)) return { kind: "expected", status };
  if (status === 401) {
    console.error(`${what} rejected (401): check X-Device-Id and APP_SHARED_SECRET`);
    return { kind: "unauthorized" };
  }
  if (status < 200 || status >= 300) {
    console.warn(`${what} got ${status}`);
    return { kind: "server", status };
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    console.warn(`${what} answer was not JSON`);
    return { kind: "invalid" };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    console.warn(`${what} answer failed validation (${parsed.error.message})`);
    return { kind: "invalid" };
  }
  return { kind: "ok", data: parsed.data };
}

/** Fetches the shop of the district `h3` (a res-9 cell) is in. Never throws; times out after 10 s. */
export async function fetchShop(client: ApiClient, h3: string): Promise<ShopFetch> {
  const answer = await call(client, "shop fetch", `/api/shop?h3=${encodeURIComponent(h3)}`, { method: "GET" }, ShopAnswerSchema, [404]);
  if (answer.kind === "ok") return { kind: "shop", shop: answer.data };
  if (answer.kind === "expected") return { kind: "none" };
  return answer;
}

/** Buys a cosmetic from inside its district. Sends only the clientId, the cosmetic and the res-9 cell (P1). Never throws; times out after 10 s. */
export async function buyCosmetic(client: ApiClient, { clientId, cosmeticId, h3 }: PurchaseRequest): Promise<PurchaseFetch> {
  const body: PurchaseRequest = { clientId, cosmeticId, h3 };
  const answer = await call(client, "purchase", "/api/purchases", { method: "POST", body }, PurchaseResult, [404]);
  if (answer.kind === "ok") return { kind: "result", result: answer.data };
  if (answer.kind === "expected") return { kind: "unknown" };
  return answer;
}

/** Wears an owned cosmetic in its slot. Never throws; times out after 10 s. */
export async function equipCosmetic(client: ApiClient, { slot, cosmeticId }: { slot: CosmeticSlot; cosmeticId: string }): Promise<EquipFetch> {
  const answer = await call(client, "equip", "/api/me/equipped", { method: "PUT", body: { slot, cosmeticId } }, EquipAnswerSchema, [409]);
  if (answer.kind === "ok") return { kind: "equipped", equipped: answer.data.equipped };
  if (answer.kind === "expected") return { kind: "not-owned" };
  return answer;
}
