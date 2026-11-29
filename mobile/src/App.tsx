import React, { useReducer } from "react";
import { initialRoute, routeReducer } from "./route";
import { ArScreen } from "./screens/ArScreen";
import { CollectionScreen } from "./screens/CollectionScreen";
import { CreditsScreen } from "./screens/CreditsScreen";
import { MapScreen } from "./screens/MapScreen";

/** The app shell: one screen at a time, switched by `routeReducer`. */
export function App() {
  const [route, dispatch] = useReducer(routeReducer, initialRoute);

  switch (route.screen) {
    case "map":
      return <MapScreen navigate={dispatch} />;
    case "ar":
      return <ArScreen navigate={dispatch} />;
    case "collection":
      return <CollectionScreen navigate={dispatch} />;
    case "credits":
      return <CreditsScreen navigate={dispatch} />;
  }
}
