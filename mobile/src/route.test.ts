import { describe, expect, it } from "vitest";
import { initialRoute, routeReducer, type RouteAction } from "./route";

describe("the app shell's route (#179)", () => {
  it("goes from the map to AR mode and back to the map", () => {
    expect(initialRoute).toEqual({ screen: "map" });
    const ar = routeReducer(initialRoute, { type: "openAr" });
    expect(ar).toEqual({ screen: "ar" });
    expect(routeReducer(ar, { type: "backToMap" })).toEqual({ screen: "map" });
  });

  it("goes from the map to the collection and back to the map", () => {
    const collection = routeReducer(initialRoute, { type: "openCollection" });
    expect(collection).toEqual({ screen: "collection" });
    expect(routeReducer(collection, { type: "backToMap" })).toEqual({ screen: "map" });
  });

  it("goes from the map to the credits and back to the map (#64)", () => {
    const credits = routeReducer(initialRoute, { type: "openCredits" });
    expect(credits).toEqual({ screen: "credits" });
    expect(routeReducer(credits, { type: "backToMap" })).toEqual({ screen: "map" });
  });

  it("goes from the map to the shop of the player's res-9 cell and back to the map (#234)", () => {
    const shop = routeReducer(initialRoute, { type: "openShop", h3: "8919420cb03ffff" });
    expect(shop).toEqual({ screen: "shop", h3: "8919420cb03ffff" });
    expect(routeReducer(shop, { type: "backToMap" })).toEqual({ screen: "map" });
  });

  it("goes from the map to the leaderboard, to a player's profile, back to the leaderboard and back to the map (#371)", () => {
    const leaderboard = routeReducer(initialRoute, { type: "openLeaderboard" });
    expect(leaderboard).toEqual({ screen: "leaderboard" });
    const player = routeReducer(leaderboard, { type: "openPlayer", playerId: "4e555430-6c8b-4956-a8ba-2ec87b3e2e33" });
    expect(player).toEqual({ screen: "player", playerId: "4e555430-6c8b-4956-a8ba-2ec87b3e2e33" });
    expect(routeReducer(player, { type: "backToLeaderboard" })).toEqual({ screen: "leaderboard" });
    expect(routeReducer(leaderboard, { type: "backToMap" })).toEqual({ screen: "map" });
  });

  it("leaves the route unchanged on an unknown action", () => {
    const ar = { screen: "ar" } as const;
    const unknown = { type: "teleport" } as unknown as RouteAction;
    expect(routeReducer(ar, unknown)).toBe(ar);
  });
});
