import React, { useEffect, useReducer } from "react";
import Storage from "expo-sqlite/kv-store";
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import type { ApiClient } from "../api/client";
import { fetchProfile } from "../api/me";
import { collectionReducer, initialCollection, type LocalRow, type LootRow } from "../collection/collection";
import type { Navigate } from "../route";
import { AppBar } from "../ui/AppBar";
import { Loading } from "../ui/Loading";
import { Rule } from "../ui/Ink";
import { useInsets } from "../ui/insets";
import { Paper } from "../ui/Paper";
import { Snackbar } from "../ui/Snackbar";
import { localSprite } from "../ui/sprites";
import { EmptyJournal } from "../ui/states";
import { Figures, UiText } from "../ui/Text";
import { color, layout, size, space } from "../ui/theme";

type Props = { navigate: Navigate };

const client: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

const COLUMNS = 3;
const GUTTER = space.sm;
/** A tile's baseline is ink at 55%, 6 dp in from each side (ui.css `.tile__art::after`). */
const BASELINE_OPACITY = 0.55;
const BASELINE_INSET = 6;

/** The field journal: the Locals the player has met and everything they dropped, from `GET /api/me`. */
export function CollectionScreen({ navigate }: Props) {
  const [state, dispatch] = useReducer(collectionReducer, initialCollection);
  const backToMap = () => navigate({ type: "backToMap" });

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

  const met = state.status === "ready" ? state.view.locals.length : 0;
  const { bottom } = useInsets();

  return (
    <Paper ground="gridQuiet" style={styles.screen}>
      <AppBar
        title="Field journal"
        onBack={backToMap}
        backLabel="Back to the map"
        end={(state.status === "ready" || state.status === "empty") && <Figures variant="label">{`${met} met`}</Figures>}
      />

      {state.status === "loading" && <Loading label="Opening your journal…" />}

      {state.status === "ready" && (
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: bottom + space.xxl }]}>
          <SectionHead title="Locals" measure={state.view.locals.length} />
          <Tiles locals={state.view.locals} />
          <LootSection title="Badges" rows={state.view.badges} />
        </ScrollView>
      )}

      {state.status === "empty" && <EmptyJournal onNotNow={backToMap} onExplore={backToMap} />}

      {state.status === "error" && (
        <View style={styles.error}>
          <Snackbar title={state.message} action={{ label: "Try again", onPress: () => dispatch({ type: "retry" }) }} />
        </View>
      )}
    </Paper>
  );
}

function SectionHead({ title, measure }: { title: string; measure: number }) {
  return (
    <View style={styles.sectionHead}>
      <UiText variant="title" accessibilityRole="header">
        {title}
      </UiText>
      <UiText variant="figure" style={styles.measure}>
        {measure}
      </UiText>
    </View>
  );
}

/** Each met Local at one scale on a hairline baseline, its name and its stamp under it. No box. */
function Tiles({ locals }: { locals: LocalRow[] }) {
  const { width } = useWindowDimensions();
  const tile = (width - 2 * layout.margin - (COLUMNS - 1) * GUTTER) / COLUMNS;
  return (
    <View style={styles.tiles}>
      {locals.map((local) => {
        const sprite = localSprite(local.key);
        return (
          <View key={local.key} style={[styles.tile, { width: tile }]} accessible accessibilityRole="text" accessibilityLabel={`${local.name}, ${local.family} family, met ${local.stamp}`}>
            <View style={styles.art}>
              <Rule color={color.ink} opacity={BASELINE_OPACITY} inset={BASELINE_INSET} width={tile - 2 * BASELINE_INSET} seed={local.key} />
              {sprite && <Image source={sprite} style={styles.local} />}
            </View>
            <UiText variant="label" style={[styles.tileText, styles.name]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {local.name}
            </UiText>
            <Figures variant="caption" style={styles.tileText} numberOfLines={2}>
              {local.stamp.replace(" · ", "\n")}
            </Figures>
          </View>
        );
      })}
    </View>
  );
}

/** Badges or items as rows, each with how many dropped right-aligned. */
function LootSection({ title, rows }: { title: string; rows: LootRow[] }) {
  return (
    <>
      <SectionHead title={title} measure={rows.length} />
      {rows.length === 0 && (
        <UiText variant="caption">None yet.</UiText>
      )}
      {rows.map((row, i) => (
        <View key={row.key} style={styles.row} accessible accessibilityRole="text" accessibilityLabel={`${row.name}, ${row.count}`}>
          <UiText variant="body">{row.name}</UiText>
          <UiText variant="figure" style={styles.measure}>
            ×{row.count}
          </UiText>
          {i < rows.length - 1 && <Rule color={color.line} seed={row.key} />}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: layout.margin },
  sectionHead: { flexDirection: "row", alignItems: "baseline", gap: space.md, marginTop: space.xl, marginBottom: space.md },
  measure: { marginLeft: "auto" },
  tiles: { flexDirection: "row", flexWrap: "wrap", columnGap: GUTTER, rowGap: space.lg + space.xs },
  tile: { alignItems: "center" },
  art: {
    alignSelf: "stretch",
    height: 100,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  local: { width: size.localSmall, height: size.localSmall, marginBottom: -10 },
  tileText: { marginTop: 2, textAlign: "center" },
  name: { marginTop: space.md - 2 },
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space.md,
    minHeight: size.touchMin,
    paddingVertical: 13,
  },
  error: { paddingHorizontal: space.md, paddingTop: space.lg },
});
