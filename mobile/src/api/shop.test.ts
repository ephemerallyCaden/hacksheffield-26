import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bobbleHat from "../../../fixtures/cosmetic/weston-park-bobble-hat.v1.json";
import westonPark from "../../../fixtures/district/weston-park.v1.json";
import bobbleHatPurchase from "../../../fixtures/purchase-request/bobble-hat.v1.json";
import boughtResult from "../../../fixtures/purchase-result/bought.v1.json";
import { PurchaseRequest } from "../../../contracts/purchase";
import type { KeyValueStore } from "../identity";
import type { ApiClient } from "./client";
import { buyCosmetic, equipCosmetic, fetchShop } from "./shop";

const BASE = "http://127.0.0.1:3000";
const DEVICE_ID = "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f";
const SECRET = "test-app-secret-9c41";
const PURCHASE = PurchaseRequest.parse(bobbleHatPurchase);
/** `GET /api/shop`'s answer for the Weston Park shop, built from the district and cosmetic contract fixtures (#233). */
const SHOP = { district: westonPark, cosmetics: [{ ...bobbleHat, owned: false }] };

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function storeWithDevice(): KeyValueStore {
  const backing = new Map([["locals.deviceId", DEVICE_ID]]);
  return {
    getItem: async (key) => backing.get(key) ?? null,
    setItem: async (key, value) => {
      backing.set(key, value);
    },
  };
}

function clientWith(fetchFn: FetchFn) {
  const fetch = vi.fn(fetchFn);
  const client: ApiClient = { baseUrl: BASE, fetch: fetch as unknown as typeof globalThis.fetch, store: storeWithDevice() };
  return { client, fetch };
}

function answer(body: unknown, status = 200): FetchFn {
  return async () => Response.json(body, { status });
}

function sent(fetch: ReturnType<typeof clientWith>["fetch"]): Request {
  const [url, init] = fetch.mock.calls[0] as [RequestInfo | URL, RequestInit];
  return new Request(url, init);
}

beforeEach(() => {
  vi.stubEnv("EXPO_PUBLIC_APP_SECRET", SECRET);
  for (const method of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, method).mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the shop API client (#234)", () => {
  it("fetchShop GETs /api/shop?h3=<res-9 cell> with the device headers and returns the validated shop; 404 is none, and no answer within 10 s is a timeout", async () => {
    const { client, fetch } = clientWith(answer(SHOP));
    expect(await fetchShop(client, PURCHASE.h3)).toEqual({ kind: "shop", shop: SHOP });
    const request = sent(fetch);
    expect(request.method).toBe("GET");
    expect(request.url).toBe(`${BASE}/api/shop?h3=${PURCHASE.h3}`);
    expect(request.headers.get("X-Device-Id")).toBe(DEVICE_ID);

    expect(await fetchShop(clientWith(answer({ error: "This district has no shop" }, 404)).client, PURCHASE.h3)).toEqual({ kind: "none" });
    expect(await fetchShop(clientWith(answer({ district: westonPark, cosmetics: "none" })).client, PURCHASE.h3)).toEqual({ kind: "invalid" });

    vi.useFakeTimers();
    const hanging = clientWith((_url, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted", "AbortError")));
      });
    });
    let settled: unknown;
    const pending = fetchShop(hanging.client, PURCHASE.h3).then((result) => (settled = result));
    await vi.advanceTimersByTimeAsync(9_000);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_000);
    await pending;
    expect(settled).toEqual({ kind: "timeout" });
  });

  it("buyCosmetic POSTs only { clientId, cosmeticId, h3 } with the shared secret and returns the validated PurchaseResult; a 401 is unauthorized and a fetch error is network", async () => {
    const { client, fetch } = clientWith(answer(boughtResult));
    expect(await buyCosmetic(client, PURCHASE)).toEqual({ kind: "result", result: boughtResult });
    const request = sent(fetch);
    expect(request.method).toBe("POST");
    expect(request.url).toBe(`${BASE}/api/purchases`);
    expect(request.headers.get("X-Device-Id")).toBe(DEVICE_ID);
    expect(request.headers.get("X-App-Secret")).toBe(SECRET);
    expect(request.headers.get("Content-Type")).toBe("application/json");
    const body: unknown = await request.json();
    expect(body).toEqual(PURCHASE);
    expect(Object.keys(body as object).sort()).toEqual(["clientId", "cosmeticId", "h3"]);

    expect(await buyCosmetic(clientWith(answer({ error: "Missing X-App-Secret" }, 401)).client, PURCHASE)).toEqual({ kind: "unauthorized" });
    const offline = clientWith(async () => {
      throw new TypeError("Network request failed");
    });
    expect(await buyCosmetic(offline.client, PURCHASE)).toEqual({ kind: "network" });
  });

  it("equipCosmetic PUTs { slot, cosmeticId } to /api/me/equipped and returns what is worn; 409 is not-owned", async () => {
    const { client, fetch } = clientWith(answer({ equipped: { hat: bobbleHat.id } }));
    expect(await equipCosmetic(client, { slot: "hat", cosmeticId: bobbleHat.id })).toEqual({ kind: "equipped", equipped: { hat: bobbleHat.id } });
    const request = sent(fetch);
    expect(request.method).toBe("PUT");
    expect(request.url).toBe(`${BASE}/api/me/equipped`);
    expect(request.headers.get("X-App-Secret")).toBe(SECRET);
    expect(await request.json()).toEqual({ slot: "hat", cosmeticId: bobbleHat.id });

    const notOwned = clientWith(answer({ error: "You don't own this cosmetic" }, 409));
    expect(await equipCosmetic(notOwned.client, { slot: "hat", cosmeticId: bobbleHat.id })).toEqual({ kind: "not-owned" });
  });
});
