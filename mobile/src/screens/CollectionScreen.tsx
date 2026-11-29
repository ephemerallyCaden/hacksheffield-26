import React, { useEffect, useReducer } from "react";
import Storage from "expo-sqlite/kv-store";
import { ActivityIndicator, Button, ScrollView, StyleSheet, Text, View } from "react-native";
import mapPalette from "../../../design/map/map-style.json";
import type { ApiClient } from "../api/client";
import { fetchProfile } from "../api/me";
import { collectionReducer, initialCollection, type LootRow } from "../collection/collection";
import type { Navigate } from "../route";

type Props = { navigate: Navigate };

const { ink, ramps } = mapPalette;

const EMPTY_TEXT = "No Locals yet. Walk somewhere new.";

const client: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

/** The Locals the player has met and everything they dropped, from `GET /api/me`. */
export function CollectionScreen({ navigate }: Props) {
  const [state, dispatch] = useReducer(collectionReducer, initialCollection);

  useEffect(() => {
    if (state.status !== "loading") return;
    let active = true;
    void fetchProfile(client).then((result) => {
      if (active) dispatch({ type: "settled", result });
    });
    return () => {
      active = false;
    };
  }, [state.status]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">Collection</Text>
        <Button title="Back to map" onPress={() => navigate({ type: "backToMap" })} />
      </View>

      {state.status === "ready" ? (
        <ScrollView contentContainerStyle={styles.list}>
          <Section title="Locals" count={state.view.locals.length}>
            {state.view.locals.map((local) => (
              <View key={local.key} style={styles.card} accessible>
                <Text style={styles.name}>{local.name}</Text>
                <Text style={styles.detail}>{local.family} family</Text>
                <Text style={styles.detail}>{local.stamp}</Text>
              </View>
            ))}
          </Section>
          <LootSection title="Badges" rows={state.view.badges} />
          <LootSection title="Items" rows={state.view.items} />
        </ScrollView>
      ) : (
        <View style={styles.status}>
          {state.status === "loading" && <ActivityIndicator size="large" color={ink} />}
          <Text style={styles.message} accessibilityLiveRegion="polite">
            {state.status === "loading" ? "Loading your collection…" : state.status === "empty" ? EMPTY_TEXT : state.message}
          </Text>
          {state.status === "error" && <Button title="Retry" onPress={() => dispatch({ type: "retry" })} />}
        </View>
      )}
    </View>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <>
      <Text style={styles.section} accessibilityRole="header">{title} ({count})</Text>
      {count === 0 && <Text style={styles.none}>None yet.</Text>}
      {children}
    </>
  );
}

function LootSection({ title, rows }: { title: string; rows: LootRow[] }) {
  return (
    <Section title={title} count={rows.length}>
      {rows.map((row) => (
        <View key={row.key} style={styles.lootRow} accessible>
          <Text style={styles.lootName}>{row.name}</Text>
          {row.count > 1 && <Text style={styles.detail}>×{row.count}</Text>}
        </View>
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ramps.fog.light },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 12,
  },
  title: { fontSize: 28, fontWeight: "bold", color: ink },
  status: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  message: { fontSize: 18, color: ink, textAlign: "center" },
  list: { gap: 8, paddingHorizontal: 16, paddingBottom: 32 },
  section: { fontSize: 20, fontWeight: "bold", color: ink, marginTop: 16 },
  none: { fontSize: 16, color: ramps.window.base },
  card: {
    gap: 2,
    padding: 12,
    borderWidth: 2,
    borderColor: ink,
    borderRadius: 8,
    backgroundColor: ramps.render.light,
  },
  name: { fontSize: 18, fontWeight: "bold", color: ink },
  detail: { fontSize: 15, color: ramps.window.base },
  lootRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: ink,
    borderRadius: 8,
    backgroundColor: ramps.render.light,
  },
  lootName: { fontSize: 16, color: ink },
});
