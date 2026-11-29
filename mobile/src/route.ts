/** The screen the app shell shows. This module doesn't import react-native, so it runs under Node. */
export type Route =
  | { screen: "map" }
  | { screen: "ar" }
  | { screen: "collection" }
  | { screen: "credits" }
  /** The shop of the district the res-9 cell `h3` is in (#234). */
  | { screen: "shop"; h3: string }
  /** Everyone's XP, ranked (#371). */
  | { screen: "leaderboard" }
  /** One player's public profile, opened from the leaderboard (#371). */
  | { screen: "player"; playerId: string };

export type RouteAction =
  | { type: "openAr" }
  | { type: "openCollection" }
  | { type: "openCredits" }
  | { type: "openShop"; h3: string }
  | { type: "openLeaderboard" }
  | { type: "openPlayer"; playerId: string }
  | { type: "backToLeaderboard" }
  | { type: "backToMap" };

/** What each screen gets to move to another screen. */
export type Navigate = (action: RouteAction) => void;

/** The app opens on the map. */
export const initialRoute: Route = { screen: "map" };

/** An unknown action returns the same route object, so `useReducer` skips the re-render. */
export function routeReducer(route: Route, action: RouteAction): Route {
  switch (action.type) {
    case "openAr":
      return { screen: "ar" };
    case "openCollection":
      return { screen: "collection" };
    case "openCredits":
      return { screen: "credits" };
    case "openShop":
      return { screen: "shop", h3: action.h3 };
    case "openLeaderboard":
    case "backToLeaderboard":
      return { screen: "leaderboard" };
    case "openPlayer":
      return { screen: "player", playerId: action.playerId };
    case "backToMap":
      return { screen: "map" };
    default:
      return route;
  }
}
