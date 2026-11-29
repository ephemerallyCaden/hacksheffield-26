import React, { useReducer } from "react";
import { StatusBar, StyleSheet, View } from "react-native";
import { initialRoute, routeReducer, type Navigate, type Route } from "./route";
import { ArScreen } from "./screens/ArScreen";
import { CollectionScreen } from "./screens/CollectionScreen";
import { MapScreen } from "./screens/MapScreen";
import { FontsProvider } from "./ui/Fonts";
import { color } from "./ui/theme";

function Screen({ route, navigate }: { route: Route; navigate: Navigate }) {
  switch (route.screen) {
    case "map":
      return <MapScreen navigate={navigate} />;
    case "ar":
      return <ArScreen navigate={navigate} />;
    case "collection":
      return <CollectionScreen navigate={navigate} />;
  }
}

/** The app shell: one screen at a time, switched by `routeReducer`, on paper and in the UI font once it loads. */
export function App() {
  const [route, dispatch] = useReducer(routeReducer, initialRoute);

  return (
    <FontsProvider>
      <StatusBar barStyle="dark-content" />
      <View style={styles.app}>
        <Screen route={route} navigate={dispatch} />
      </View>
    </FontsProvider>
  );
}

const styles = StyleSheet.create({ app: { flex: 1, backgroundColor: color.paper } });
