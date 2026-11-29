import React from "react";
import { Button, StyleSheet, Text, View } from "react-native";
import type { Navigate } from "../route";

type Props = { navigate: Navigate };

/** Placeholder for AR mode (#19, #20). */
export function ArScreen({ navigate }: Props) {
  return (
    <View style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">AR mode</Text>
      <Text>The AR view with its &quot;!&quot; markers will appear here.</Text>
      <Button title="Back to map" onPress={() => navigate({ type: "backToMap" })} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 24, paddingTop: 64, gap: 16 },
  title: { fontSize: 28, fontWeight: "bold" },
});
