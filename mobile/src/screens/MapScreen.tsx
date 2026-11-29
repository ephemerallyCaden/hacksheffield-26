import React from "react";
import { Button, ScrollView, StyleSheet, Text } from "react-native";
import { DebugPanel } from "../DebugPanel";
import type { Navigate } from "../route";

type Props = { navigate: Navigate };

/** Placeholder for the pixel map (#16). */
export function MapScreen({ navigate }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">Map</Text>
      <Text>The pixel map of the demo area will appear here.</Text>
      <Button title="Open AR mode" onPress={() => navigate({ type: "openAr" })} />
      <Button title="Collection" onPress={() => navigate({ type: "openCollection" })} />
      <DebugPanel />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 24, paddingTop: 64, gap: 16 },
  title: { fontSize: 28, fontWeight: "bold" },
});
