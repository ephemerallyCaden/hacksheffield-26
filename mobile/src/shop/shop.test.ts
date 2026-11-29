import { describe, expect, it } from "vitest";
import bobbleHat from "../../../fixtures/cosmetic/weston-park-bobble-hat.v1.json";
import westonPark from "../../../fixtures/district/weston-park.v1.json";
import demoProfile from "../../../fixtures/player-profile/demo.v1.json";
import bobbleHatPurchase from "../../../fixtures/purchase-request/bobble-hat.v1.json";
import boughtResult from "../../../fixtures/purchase-result/bought.v1.json";
import { Cosmetic } from "../../../contracts/cosmetic";
import { District } from "../../../contracts/district";
import { PlayerProfile } from "../../../contracts/player-profile";
import { PurchaseRequest, PurchaseResult } from "../../../contracts/purchase";
import type { ShopFetch } from "../api/shop";
import { initialShop, shopReducer, type ShopRequest, type ShopState, type ShopView } from "./shop";

const WESTON = District.parse(westonPark);
const HAT = Cosmetic.parse(bobbleHat);
/** A second cosmetic in the Weston Park shop, so the shop lists more than one. */
const SCARF = Cosmetic.parse({ ...bobbleHat, id: "weston-park-scarf", name: "Weston Park Scarf", slot: "accessory", price: 25, sprite: "weston-park-scarf" });
const PURCHASE = PurchaseRequest.parse(bobbleHatPurchase);
const BOUGHT = PurchaseResult.parse(boughtResult);

/** The demo profile: 15 Waypoints, owns the bobble hat and wears it. */
const demo = PlayerProfile.parse(demoProfile);
/** A player with the hat's price in Waypoints and nothing bought. */
const newcomer = PlayerProfile.parse({ ...demoProfile, waypoints: HAT.price, cosmetics: [], equipped: {} });
/** A player who owns the hat but doesn't wear it. */
const owner = PlayerProfile.parse({ ...demoProfile, equipped: {} });

function shopAnswer(owned: string[]): ShopFetch {
  return { kind: "shop", shop: { district: WESTON, cosmetics: [HAT, SCARF].map((cosmetic) => ({ ...cosmetic, owned: owned.includes(cosmetic.id) })) } };
}

function opened(profile: PlayerProfile): ShopState {
  return shopReducer(initialShop, { type: "loaded", shop: shopAnswer(profile.cosmetics ?? []), profile: { kind: "profile", profile } });
}

function shopOf(state: ShopState): ShopView {
  if (state.status !== "ready") throw new Error(`expected a ready shop, got ${state.status}`);
  return state.shop;
}

function item(state: ShopState, id: string) {
  return shopOf(state).items.find((candidate) => candidate.cosmetic.id === id);
}

function notice(state: ShopState) {
  return state.status === "ready" ? state.notice : null;
}

const BUY_HAT: ShopRequest = { kind: "buy", cosmeticId: HAT.id, clientId: PURCHASE.clientId };

describe("shopReducer (#234)", () => {
  it("shows the district, the Waypoints balance and each cosmetic with its slot and price, marking owned ones Owned and the worn one Wearing", () => {
    const fresh = opened(newcomer);
    expect(fresh).toMatchObject({ status: "ready", sending: null, notice: null });
    expect(shopOf(fresh)).toMatchObject({ district: WESTON, waypoints: HAT.price });
    expect(shopOf(fresh).items).toEqual([
      { cosmetic: HAT, slotName: "Hat", priceLabel: "15 Waypoints", mark: null, action: "buy" },
      { cosmetic: SCARF, slotName: "Accessory", priceLabel: "25 Waypoints", mark: null, action: "buy" },
    ]);

    expect(item(opened(owner), HAT.id)).toMatchObject({ mark: "Owned", action: "wear", priceLabel: "15 Waypoints" });

    const wearing = opened(demo);
    expect(item(wearing, HAT.id)).toMatchObject({ mark: "Wearing", action: null });
    expect(item(wearing, SCARF.id)).toMatchObject({ mark: null, action: "buy" });
  });

  it("opens loading; a 404 from /api/shop is a closed shop, and a failed shop or profile fetch is an error that Retry reloads", () => {
    expect(initialShop).toEqual({ status: "loading" });
    const profile = { kind: "profile", profile: newcomer } as const;

    expect(shopReducer(initialShop, { type: "loaded", shop: { kind: "none" }, profile })).toEqual({
      status: "closed",
      message: expect.stringMatching(/no shop/i),
    });

    const slow = shopReducer(initialShop, { type: "loaded", shop: { kind: "timeout" }, profile });
    expect(slow).toEqual({ status: "error", message: expect.any(String) });
    expect(shopReducer(slow, { type: "retry" })).toEqual({ status: "loading" });

    const offline = shopReducer(initialShop, { type: "loaded", shop: shopAnswer([]), profile: { kind: "network" } });
    expect(offline).toEqual({ status: "error", message: expect.any(String) });
  });

  it("maps each PurchaseResult: bought spends Waypoints and shows the new balance; too-poor, wrong-district and owned show gentle messages; a failed send can be tried again with the same clientId", () => {
    const sending = shopReducer(opened(newcomer), { type: "send", request: BUY_HAT });
    expect(sending).toMatchObject({ status: "ready", sending: BUY_HAT, notice: null });

    const bought = shopReducer(sending, { type: "bought", result: { kind: "result", result: BOUGHT } });
    expect(bought).toMatchObject({ status: "ready", sending: null });
    expect(shopOf(bought).waypoints).toBe(BOUGHT.waypoints);
    expect(item(bought, HAT.id)).toMatchObject({ mark: "Owned", action: "wear" });
    expect(notice(bought)?.text).toMatch(/bought/i);
    expect(notice(bought)?.text).toContain(`${BOUGHT.waypoints} Waypoints`);

    const poor = shopReducer(sending, { type: "bought", result: { kind: "result", result: { status: "too-poor", waypoints: 14, cosmetics: [] } } });
    expect(notice(poor)?.text).toMatch(/^Too few Waypoints/);
    expect(shopOf(poor).waypoints).toBe(14);
    expect(item(poor, HAT.id)).toMatchObject({ mark: null, action: "buy" });

    const elsewhere = shopReducer(sending, {
      type: "bought",
      result: { kind: "result", result: { status: "wrong-district", waypoints: HAT.price, cosmetics: [] } },
    });
    expect(notice(elsewhere)?.text).toMatch(/^This shop is in another district/);

    const already = shopReducer(sending, { type: "bought", result: { kind: "result", result: { ...BOUGHT, status: "owned" } } });
    expect(notice(already)?.text).toMatch(/already own/i);
    expect(item(already, HAT.id)).toMatchObject({ mark: "Owned" });

    const failed = shopReducer(sending, { type: "bought", result: { kind: "timeout" } });
    expect(failed).toMatchObject({ status: "ready", sending: null, notice: { retry: BUY_HAT } });
    expect(shopOf(failed).waypoints).toBe(HAT.price);
  });

  it("Wear puts an owned cosmetic on in its slot and marks it Wearing; a 409 says you don't own it", () => {
    const wear: ShopRequest = { kind: "wear", cosmeticId: HAT.id, slot: "hat" };
    const sending = shopReducer(opened(owner), { type: "send", request: wear });

    const worn = shopReducer(sending, { type: "worn", result: { kind: "equipped", equipped: { hat: HAT.id } } });
    expect(shopOf(worn).equipped).toEqual({ hat: HAT.id });
    expect(item(worn, HAT.id)).toMatchObject({ mark: "Wearing", action: null });
    expect(notice(worn)?.text).toMatch(/wearing/i);

    const refused = shopReducer(sending, { type: "worn", result: { kind: "not-owned" } });
    expect(notice(refused)?.text).toMatch(/don't own/i);
    expect(item(refused, HAT.id)).toMatchObject({ mark: "Owned", action: "wear" });
  });
});
