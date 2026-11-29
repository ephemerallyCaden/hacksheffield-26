import React, { useEffect, useReducer } from "react";
import Storage from "expo-sqlite/kv-store";
import {
  ActivityIndicator,
  Button,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from "react-native";
import mapPalette from "../../../design/map/map-style.json";
import type { ApiClient } from "../api/client";
import { fetchProfile } from "../api/me";
import { catalogue, collectionReducer, initialCollection } from "../collection/collection";
import type { Journal, JournalEntry } from "../journal/journal";
import type { Navigate } from "../route";

type Props = { navigate: Navigate };

const { ink, ramps } = mapPalette;

const EMPTY_TEXT = "No Locals yet. Walk somewhere new.";

const client: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

/** The card sprites shipped in `mobile/assets/sprites/`, by catalogue `sprite` id; any other Local gets a placeholder shape. */
const SPRITES: Partial<Record<string, ImageSourcePropType>> = {
  "flower-plant": require("../../assets/sprites/flower-plant.png"),
  oddity: require("../../assets/sprites/oddity.png"),
  "potted-plant": require("../../assets/sprites/potted-plant.png"),
  "rubber-duck": require("../../assets/sprites/rubber-duck.png"),
  "street-furniture": require("../../assets/sprites/street-furniture.png"),
  "traffic-cone": require("../../assets/sprites/traffic-cone.png"),
};

const unsprited = [...new Set(catalogue.map((entry) => entry.sprite))].filter((sprite) => !SPRITES[sprite]);
if (unsprited.length > 0) console.log(`field journal: no card sprite for ${unsprited.join(", ")}; drawing a placeholder`);

/** The field journal: every Local in the catalogue, met or a silhouette, by family, then the player's badges. From `GET /api/me`. */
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
        <Text style={styles.title} accessibilityRole="header">Field journal</Text>
        <Button title="Back to map" onPress={() => navigate({ type: "backToMap" })} />
      </View>

      {state.status === "ready" || state.status === "empty" ? (
        <ScrollView contentContainerStyle={styles.list}>
          {state.status === "empty" && <Text style={styles.message}>{EMPTY_TEXT}</Text>}
          <JournalPages journal={state.journal} />
        </ScrollView>
      ) : (
        <View style={styles.status}>
          {state.status === "loading" && <ActivityIndicator size="large" color={ink} />}
          <Text style={styles.message} accessibilityLiveRegion="polite">
            {state.status === "loading" ? "Loading your field journal…" : state.message}
          </Text>
          {state.status === "error" && <Button title="Retry" onPress={() => dispatch({ type: "retry" })} />}
        </View>
      )}
    </View>
  );
}

function JournalPages({ journal }: { journal: Journal }) {
  return (
    <>
      {journal.waypoints !== undefined && <Text style={styles.waypoints}>Waypoints: {journal.waypoints}</Text>}
      {journal.families.map((family) => (
        <React.Fragment key={family.family}>
          <Text style={styles.section} accessibilityRole="header">
            {family.name} ({family.met}/{family.total})
          </Text>
          {family.entries.map((entry) => (
            <EntryCard key={entry.id} entry={entry} />
          ))}
        </React.Fragment>
      ))}
      <Section title="Badges" count={journal.badges.length}>
        {journal.badges.map((badge) => (
          <Text key={badge.id} style={[styles.panel, styles.row]}>{badge.name}</Text>
        ))}
      </Section>
      {journal.cosmetics && (
        <Section title="Cosmetics" count={journal.cosmetics.length}>
          {journal.cosmetics.map((id) => (
            <Text key={id} style={[styles.panel, styles.row]}>{id}</Text>
          ))}
        </Section>
      )}
    </>
  );
}

function EntryCard({ entry }: { entry: JournalEntry }) {
  const met = entry.status === "met";
  return (
    <View style={[styles.panel, styles.card, !met && styles.unmetCard]} accessible>
      <Portrait entry={entry} />
      <View style={styles.cardText}>
        <Text style={styles.name}>{entry.name}</Text>
        {met && (
          <>
            {entry.tier && <Text style={styles.tier}>{entry.tier}</Text>}
            <Text style={styles.lore}>{entry.lore}</Text>
            {entry.placeLore && <Text style={styles.lore}>“{entry.placeLore}”</Text>}
            <Text style={styles.detail}>{entry.stamp}</Text>
          </>
        )}
      </View>
    </View>
  );
}

/** The card sprite, or the same shape in one flat colour for a Local not yet met. */
function Portrait({ entry }: { entry: JournalEntry }) {
  const silhouette = entry.status === "unmet";
  const source = SPRITES[entry.sprite];
  if (!source) return <View style={[styles.portrait, styles.placeholder, silhouette && styles.placeholderUnmet]} />;
  return <Image source={source} style={styles.portrait} tintColor={silhouette ? ink : undefined} resizeMode="contain" />;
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
  waypoints: { fontSize: 18, fontWeight: "bold", color: ink },
  section: { fontSize: 20, fontWeight: "bold", color: ink, marginTop: 16 },
  none: { fontSize: 16, color: ramps.window.base },
  panel: { borderWidth: 1, borderColor: ink, borderRadius: 8, backgroundColor: ramps.render.light },
  card: { flexDirection: "row", gap: 12, padding: 12, borderWidth: 2 },
  unmetCard: { alignItems: "center", borderStyle: "dashed", backgroundColor: ramps.fog.base },
  portrait: { width: 64, height: 64 },
  placeholder: { borderRadius: 32, backgroundColor: ramps.fog.shade },
  placeholderUnmet: { backgroundColor: ink },
  cardText: { flex: 1, gap: 2 },
  name: { fontSize: 18, fontWeight: "bold", color: ink },
  tier: { fontSize: 15, fontWeight: "bold", color: ink, textTransform: "capitalize" },
  lore: { fontSize: 15, color: ink },
  detail: { fontSize: 15, color: ramps.window.base },
  row: { fontSize: 16, color: ink, paddingVertical: 10, paddingHorizontal: 12 },
});
