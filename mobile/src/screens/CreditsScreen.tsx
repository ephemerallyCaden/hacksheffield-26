import React from "react";
import { Button, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { Progression } from "../../../contracts/progression";
import mapPalette from "../../../design/map/map-style.json";
import progressionJson from "../../../fixtures/progression/default.v1.json";
import attribution from "../credits/attribution.json";
import { oddsView, type CreditBlock, type CreditSection, type Span } from "../credits/credits";
import type { Navigate } from "../route";

type Props = { navigate: Navigate };

const { ink, ramps } = mapPalette;

const CREDITS = attribution as CreditSection[];
/** The same rules the server rolls tiers with (`src/server/progression.ts`). */
const ODDS = oddsView(Progression.parse(progressionJson));
const { waypoints } = ODDS;

function open(url: string) {
  Linking.openURL(url).catch((error: unknown) => console.warn(`credits: could not open ${url}: ${String(error)}`));
}

function Spans({ spans }: { spans: Span[] }) {
  return spans.map(({ text, url }, i) =>
    url ? (
      <Text key={i} style={styles.link} accessibilityRole="link" onPress={() => open(url)}>
        {text}
      </Text>
    ) : (
      text
    ),
  );
}

/** A paragraph, or each table row as a card: its first cell as the title, the others under their column names. */
function Block({ block }: { block: CreditBlock }) {
  if (block.kind === "text") {
    return (
      <Text style={styles.body}>
        <Spans spans={block.spans} />
      </Text>
    );
  }
  const [, ...labels] = block.columns;
  return block.rows.map(([title, ...rest], i) => (
    <View key={i} style={styles.card}>
      <Text style={styles.name}>
        <Spans spans={title} />
      </Text>
      {rest.map((cell, j) => (
        <Text key={j} style={styles.body}>
          <Text style={styles.label}>{labels[j]}: </Text>
          <Spans spans={cell} />
        </Text>
      ))}
    </View>
  ));
}

function Row({ cells, header = false }: { cells: string[]; header?: boolean }) {
  return (
    <View style={styles.row}>
      {cells.map((cell, i) => (
        <Text key={i} style={[styles.cell, i === 0 && styles.first, header && styles.label]} numberOfLines={header ? 2 : 1}>
          {cell}
        </Text>
      ))}
    </View>
  );
}

/** Credits (#64): every data source in `ATTRIBUTION.md`, then the tier odds from `Progression`. */
export function CreditsScreen({ navigate }: Props) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Credits
        </Text>
        <Button title="Back to map" onPress={() => navigate({ type: "backToMap" })} />
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        <Text style={styles.body}>The open data the game is built from.</Text>
        {CREDITS.map((section) => (
          <View key={section.heading} style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">
              {section.heading}
            </Text>
            {section.blocks.map((block, i) => (
              <Block key={i} block={block} />
            ))}
          </View>
        ))}

        <View style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">
            Tier odds
          </Text>
          <View style={styles.card}>
            <Row header cells={["", ...ODDS.bands.map((band) => band.label)]} />
            {ODDS.tiers.map((tier, t) => (
              <Row key={tier} cells={[tier, ...ODDS.bands.map((band) => band.odds[t])]} />
            ))}
          </View>
          {ODDS.rules.map((rule) => (
            <Text key={rule} style={styles.body}>
              {rule}
            </Text>
          ))}
        </View>

        {waypoints && (
          <View style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">
              Waypoints per tier
            </Text>
            <View style={styles.card}>
              {ODDS.tiers.map((tier, t) => (
                <Row key={tier} cells={[tier, waypoints.perTier[t]]} />
              ))}
            </View>
            <Text style={styles.body}>{waypoints.offGrid}</Text>
          </View>
        )}
      </ScrollView>
    </View>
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
  list: { gap: 8, paddingHorizontal: 16, paddingBottom: 32 },
  section: { gap: 8, marginTop: 16 },
  heading: { fontSize: 20, fontWeight: "bold", color: ink },
  card: {
    gap: 4,
    padding: 12,
    borderWidth: 2,
    borderColor: ink,
    borderRadius: 8,
    backgroundColor: ramps.render.light,
  },
  name: { fontSize: 17, fontWeight: "bold", color: ink },
  body: { fontSize: 15, lineHeight: 21, color: ink },
  label: { fontWeight: "bold" },
  link: { color: ramps.window.base, textDecorationLine: "underline" },
  row: { flexDirection: "row" },
  cell: { flex: 1, fontSize: 15, color: ink, textAlign: "right" },
  first: { flex: 1.6, textAlign: "left", textTransform: "capitalize" },
});
