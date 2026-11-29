import React, { useReducer } from "react";
import { ViroONNX } from "@reactvision/react-viro-onnx";
import { initialRoute, routeReducer } from "./route";
import { ArScreen } from "./screens/ArScreen";
import { CollectionScreen } from "./screens/CollectionScreen";
import { MapScreen } from "./screens/MapScreen";

// Constructs the lazily created native module, which registers ViroObjectDetector's ONNX provider (#173).
ViroONNX.getVersion();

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
  }
}
