/** The screen the app shell shows. This module doesn't import react-native, so it runs under Node. */
export type Route = { screen: "map" } | { screen: "ar" } | { screen: "collection" };

export type RouteAction = { type: "openAr" } | { type: "openCollection" } | { type: "backToMap" };

/** The app opens on the map. */
export const initialRoute: Route = { screen: "map" };

export function routeReducer(route: Route, action: RouteAction): Route {
  throw new Error("not implemented");
}
