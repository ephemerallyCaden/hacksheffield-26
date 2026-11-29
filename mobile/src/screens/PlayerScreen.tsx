import Storage from "expo-sqlite/kv-store";
import type { SkImage } from "@shopify/react-native-skia";
import React, { useEffect, useReducer, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import type { ApiClient } from "../api/client";
import type { Navigate } from "../route";
import { ExploredMap } from "../social/ExploredMap";
import { initialPlayer, loadPlayer, playerReducer, type PlayerView } from "../social/player";
import { PlayerAvatar, useAvatarArt } from "../social/PlayerAvatar";
import { StatusStamp } from "../social/StatusStamp";
import { AppBar } from "../ui/AppBar";
import { Rule } from "../ui/Ink";
import { useInsets } from "../ui/insets";
import { Loading } from "../ui/Loading";
import { Paper } from "../ui/Paper";
import { Sheet } from "../ui/Sheet";
import { Snackbar } from "../ui/Snackbar";
import { Figures, UiText } from "../ui/Text";
import { color, layout, radius, size, space } from "../ui/theme";
import { TIER_BORDER_WIDTH, tierLook } from "../ui/tier";

/** `playerId` is the opaque public id from the leaderboard: the only thing the request sends (P1). */
type Props = { navigate: Navigate; playerId: string };

const client: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

/** The room for the player's bust (#439) in the header, in dp. */
const AVATAR_SIZE = 96;

/**
 * A player's public profile (#371): their bust (#439), level, title, XP, local status, the areas of Sheffield they've
 * explored, their Locals and badges.
 */
export function PlayerScreen({ navigate, playerId }: Props) {
  const [state, dispatch] = useReducer(playerReducer, initialPlayer);
  const art = useAvatarArt();
  const backToLeaderboard = () => navigate({ type: "backToLeaderboard" });
  const { bottom } = useInsets();

  useEffect(() => {
    if (state.status !== "loading") return;
    let active = true;
    void loadPlayer(client, playerId).then((action) => {
      if (active) dispatch(action);
    });
    return () => {
      active = false;
    };
  }, [state.status, playerId]);

  const player = state.status === "ready" ? state.player : null;

  return (
    <Paper ground="gridQuiet" style={styles.screen}>
      <AppBar title={player?.displayName ?? "Player"} onBack={backToLeaderboard} backLabel="Back to the leaderboard" />

      {state.status === "loading" && <Loading label="Opening their profile…" />}

      {player && (
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: bottom + space.xxl }]}>
          <Profile player={player} art={art} />
        </ScrollView>
      )}

      {state.status === "missing" && (
        <Sheet title="Not on the leaderboard" body={state.message} primary={{ label: "Back to the leaderboard", onPress: backToLeaderboard }} />
      )}

      {state.status === "error" && (
        <View style={styles.error}>
          <Snackbar title={state.message} action={{ label: "Try again", onPress: () => dispatch({ type: "retry" }) }} />
        </View>
      )}
    </Paper>
  );
}

function Profile({ player, art }: { player: PlayerView; art: SkImage | null }) {
  const named = player.areas.flatMap((area) => (area.name ? [area.name] : []));
  const mapLabel = `Map of Sheffield: ${player.explored}${named.length > 0 ? `, including ${named.join(" and ")}` : ""}`;
  return (
    <>
      <View style={styles.header}>
        <PlayerAvatar art={art} avatar={player.avatar} size={AVATAR_SIZE} />
        <View style={styles.head}>
          <UiText variant="headline">{player.title}</UiText>
          <StatusStamp label={player.localStatus} standing={player.standing} />
        </View>
      </View>

      <View style={styles.level} accessible accessibilityRole="text" accessibilityLabel={`Level ${player.level}, ${player.xp}`}>
        <Figures variant="title">{`Level ${player.level}`}</Figures>
        <Figures variant="figure" style={styles.measure}>
          {player.xp}
        </Figures>
      </View>

      <SectionHead title="Explored" measure={player.explored} />
      {player.areas.length === 0 ? (
        <UiText variant="caption">No areas yet.</UiText>
      ) : (
        <ExploredMap areas={player.areas} label={mapLabel} />
      )}

      <Rows
        title="Locals met"
        rows={player.locals.map((local) => ({
          key: local.speciesId,
          label: `${local.name}, ${local.tierName}, ${local.timesMet}`,
          content: (
            <>
              <View style={styles.local}>
                <UiText variant="bodyStrong">{local.name}</UiText>
                <View style={[styles.tier, { borderColor: tierLook(local.tier).border }]}>
                  <UiText variant="tag">{local.tierName}</UiText>
                </View>
              </View>
              <UiText variant="caption" style={styles.measure}>
                {local.timesMet}
              </UiText>
            </>
          ),
        }))}
      />

      <Rows
        title="Badges"
        rows={player.badges.map((badge) => ({ key: badge.id, label: badge.name, content: <UiText variant="body">{badge.name}</UiText> }))}
      />
    </>
  );
}

function SectionHead({ title, measure }: { title: string; measure: string }) {
  return (
    <View style={styles.sectionHead} accessible accessibilityRole="header" accessibilityLabel={`${title}, ${measure}`}>
      <UiText variant="title">{title}</UiText>
      <Figures variant="figure" style={styles.measure}>
        {measure}
      </Figures>
    </View>
  );
}

/** A counted section of hand-ruled rows, or "None yet.". */
function Rows({ title, rows }: { title: string; rows: { key: string; label: string; content: ReactNode }[] }) {
  return (
    <>
      <SectionHead title={title} measure={`${rows.length}`} />
      {rows.length === 0 && <UiText variant="caption">None yet.</UiText>}
      {rows.map((row, i) => (
        <View key={row.key} style={styles.row} accessible accessibilityRole="text" accessibilityLabel={row.label}>
          {row.content}
          {i < rows.length - 1 && <Rule color={color.line} seed={row.key} />}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: layout.margin },
  header: { flexDirection: "row", alignItems: "center", gap: space.lg, marginTop: space.md },
  head: { flex: 1, gap: space.md, alignItems: "flex-start" },
  level: { flexDirection: "row", alignItems: "baseline", gap: space.md, marginTop: space.xl },
  sectionHead: { flexDirection: "row", alignItems: "baseline", gap: space.md, marginTop: space.xl, marginBottom: space.md },
  measure: { marginLeft: "auto" },
  local: { gap: space.xs, alignItems: "flex-start" },
  tier: { paddingHorizontal: space.sm, paddingVertical: 2, borderWidth: TIER_BORDER_WIDTH, borderRadius: radius.pill },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: size.touchMin, paddingVertical: space.md },
  error: { paddingHorizontal: space.md, paddingTop: space.lg },
});
