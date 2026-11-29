import React, { useEffect, useReducer } from "react";
import { StatusBar, StyleSheet, View } from "react-native";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import { music } from "./feel/music";
import { BackOnTheGrid } from "./find/BackOnTheGrid";
import { startFlushing } from "./queue/current";
import { initialRoute, routeReducer, type Navigate, type Route } from "./route";
import { ArScreen } from "./screens/ArScreen";
import { CollectionScreen } from "./screens/CollectionScreen";
import { CreditsScreen } from "./screens/CreditsScreen";
import { LeaderboardScreen } from "./screens/LeaderboardScreen";
import { MapScreen } from "./screens/MapScreen";
import { PlayerScreen } from "./screens/PlayerScreen";
import { ShopScreen } from "./screens/ShopScreen";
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
    case "credits":
      return <CreditsScreen navigate={navigate} />;
    case "shop":
      return <ShopScreen navigate={navigate} h3={route.h3} />;
    case "leaderboard":
      return <LeaderboardScreen navigate={navigate} />;
    case "player":
      return <PlayerScreen navigate={navigate} playerId={route.playerId} />;
  }
}

/**
 * The app shell: one screen at a time, switched by `routeReducer`, on paper and in the UI font once it loads, with the
 * system bars' real insets for the chrome. The offline queue flushes for as long as the app runs (#60), and the saved
 * prints it brings back come up to develop over whichever screen is open (#443).
 */
export function App() {
  const [route, dispatch] = useReducer(routeReducer, initialRoute);
  useEffect(() => startFlushing(), []);
  // The map's loop everywhere but AR, which has its own; the two crossfade on a bar line (#479).
  useEffect(() => music.route(route.screen === "ar" ? "ar" : "map"), [route.screen]);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <FontsProvider>
        <StatusBar barStyle="dark-content" />
        <View style={styles.app}>
          <Screen route={route} navigate={dispatch} />
          <BackOnTheGrid navigate={dispatch} />
        </View>
      </FontsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ app: { flex: 1, backgroundColor: color.paper } });
