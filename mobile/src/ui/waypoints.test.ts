import { describe, expect, it } from "vitest";
import bobbleHat from "../../../fixtures/cosmetic/weston-park-bobble-hat.v1.json";
import westonPark from "../../../fixtures/district/weston-park.v1.json";
import localCone from "../../../fixtures/find-result/local-cone.v1.json";
import demoProfile from "../../../fixtures/player-profile/demo.v1.json";
import boughtResult from "../../../fixtures/purchase-result/bought.v1.json";
import { Cosmetic } from "../../../contracts/cosmetic";
import { District } from "../../../contracts/district";
import { FindResult } from "../../../contracts/find-result";
import { PlayerProfile } from "../../../contracts/player-profile";
import { PurchaseResult } from "../../../contracts/purchase";
import { dropLines } from "../find/drop";
import { initialShop, shopReducer, type ShopState } from "../shop/shop";
import { WAYPOINTS_LABEL, waypointsRuns, type WaypointsRun } from "./waypoints";

const HAT = Cosmetic.parse(bobbleHat);
const BOUGHT = PurchaseResult.parse(boughtResult);
/** A player with the hat's price in Waypoints and nothing bought. */
const newcomer = PlayerProfile.parse({ ...demoProfile, waypoints: HAT.price, cosmetics: [], equipped: {} });

/** The Weston Park shop selling the bobble hat, opened by a player who can just afford it. */
function shop(): ShopState {
  const answer = { district: District.parse(westonPark), cosmetics: [{ ...HAT, owned: false }] };
  return shopReducer(initialShop, { type: "loaded", shop: { kind: "shop", shop: answer }, profile: { kind: "profile", profile: newcomer } });
}

/** What a screen reader says for `runs`: each star reads as its label after its number. */
const spoken = (runs: WaypointsRun[]) => runs.map((run) => (run.waypoints ? `${run.text} ${WAYPOINTS_LABEL}` : run.text)).join(" ");

describe("Waypoints as the star (#440)", () => {
  it("shows each Waypoints amount as the star followed by the number, not the word, in the HUD, the shop's balance, the loot drop and the buy confirmation; the star reads Waypoints", () => {
    expect(WAYPOINTS_LABEL).toBe("Waypoints");

    // The HUD and the shop's balance.
    expect(waypointsRuns("15 Waypoints")).toEqual([{ text: "15", waypoints: true }]);

    // The loot drop's line, and with it the reward burst's coins.
    const loot = dropLines(FindResult.parse(localCone).local!).find((line) => line.kind === "waypoints");
    expect(waypointsRuns(loot?.text ?? "")).toEqual([{ text: "+5", waypoints: true }]);

    // The buy confirmation.
    const sending = shopReducer(shop(), { type: "send", request: { kind: "buy", cosmeticId: HAT.id, clientId: "b0b0b0b0-0000-4000-8000-000000000000" } });
    const bought = shopReducer(sending, { type: "bought", result: { kind: "result", result: BOUGHT } });
    const confirmation = bought.status === "ready" ? (bought.notice?.text ?? "") : "";
    const runs = waypointsRuns(confirmation);
    expect(runs).toEqual([
      { text: `You bought the ${HAT.name}.`, waypoints: false },
      { text: `${BOUGHT.waypoints}`, waypoints: true },
      { text: "left.", waypoints: false },
    ]);
    expect(spoken(runs)).toBe(confirmation);

    // Waypoints with no amount stay a word.
    const tooFew = "Too few Waypoints for the Curator's Cap yet.";
    expect(waypointsRuns(tooFew)).toEqual([{ text: tooFew, waypoints: false }]);
  });

  it("renders a shop item's price label as the star and the number, which the Buy button carries", () => {
    const opened = shop();
    const item = opened.status === "ready" ? opened.shop.items[0] : undefined;
    const runs = waypointsRuns(item?.priceLabel ?? "");
    expect(runs).toEqual([{ text: `${HAT.price}`, waypoints: true }]);
    expect(spoken(runs)).toBe(`${HAT.price} Waypoints`);
  });
});
