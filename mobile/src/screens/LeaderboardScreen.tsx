import Storage from "expo-sqlite/kv-store";
import React, { useEffect, useReducer } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { ApiClient } from "../api/client";
import { cachedProfile } from "../api/profile-cache";
import { fetchLeaderboard } from "../api/social";
import type { Navigate } from "../route";
import { initialLeaderboard, leaderboardReducer, type LeaderboardRow } from "../social/leaderboard";
import { StatusStamp } from "../social/StatusStamp";
import { AppBar } from "../ui/AppBar";
import { Rule } from "../ui/Ink";
import { useInsets } from "../ui/insets";
import { Loading } from "../ui/Loading";
import { Paper } from "../ui/Paper";
import { Snackbar } from "../ui/Snackbar";
import { Figures, UiText } from "../ui/Text";
import { Texture } from "../ui/Texture";
import { color, layout, line, size, space } from "../ui/theme";

type Props = { navigate: Navigate };

const client: ApiClient = {
  baseUrl: process.env.EXPO_PUBLIC_SERVER_URL ?? "http://127.0.0.1:3000",
  fetch: fetch.bind(globalThis),
  store: Storage,
};

const RANK_WIDTH = 36;
/** The corner of the phone's own player's box. */
const RADIUS = 12;

/**
 * Everyone's XP, ranked (#371): each player's rank, name, level, title, XP and local status, with the phone's own player
 * picked out. Tapping a player opens their profile.
 */
export function LeaderboardScreen({ navigate }: Props) {
  const [state, dispatch] = useReducer(leaderboardReducer, initialLeaderboard);
  const { bottom } = useInsets();

  // The phone's player is the profile the map saved from `GET /api/me`; without one, no row is "you".
  useEffect(() => {
    if (state.status !== "loading") return;
    let active = true;
    void Promise.all([fetchLeaderboard(client), cachedProfile(client.store)]).then(([board, me]) => {
      if (active) dispatch({ type: "loaded", board, me: me?.id ?? null });
    });
    return () => {
      active = false;
    };
  }, [state.status]);

  const rows = state.status === "ready" ? state.rows : null;

  return (
    <Paper ground="gridQuiet" style={styles.screen}>
      <AppBar
        title="Leaderboard"
        onBack={() => navigate({ type: "backToMap" })}
        backLabel="Back to the map"
        end={rows && <Figures variant="label">{`${rows.length} ${rows.length === 1 ? "player" : "players"}`}</Figures>}
      />

      {state.status === "loading" && <Loading label="Ranking Sheffield’s explorers…" />}

      {rows && (
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: bottom + space.xxl }]}>
          <UiText variant="body" style={styles.intro}>
            {rows.length === 0 ? "No one’s on the leaderboard yet. Meet a Local to be the first." : "Sheffield’s explorers, by XP."}
          </UiText>
          {rows.map((row, i) => (
            <Row
              key={row.playerId}
              row={row}
              last={i === rows.length - 1}
              onPress={() => navigate({ type: "openPlayer", playerId: row.playerId })}
            />
          ))}
        </ScrollView>
      )}

      {state.status === "error" && (
        <View style={styles.error}>
          <Snackbar title={state.message} action={{ label: "Try again", onPress: () => dispatch({ type: "retry" }) }} />
        </View>
      )}
    </Paper>
  );
}

/** A player: rank, name, level and title, local status and XP. The phone's own player is boxed in ink on bright paper. */
function Row({ row, last, onPress }: { row: LeaderboardRow; last: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={row.label}
      accessibilityHint="Opens their profile"
      style={({ pressed }) => [styles.row, row.you && styles.you, pressed && styles.pressed]}
    >
      {({ pressed }) => (
        <>
          {pressed && <Texture name="hatch" radius={row.you ? RADIUS : 0} />}
          <Figures variant="title" style={styles.rank}>{`${row.rank}`}</Figures>
          <View style={styles.who}>
            <UiText variant="title" numberOfLines={1}>
              {row.you ? `${row.displayName} (you)` : row.displayName}
            </UiText>
            <Figures variant="caption" numberOfLines={1}>{`Level ${row.level} · ${row.title}`}</Figures>
            <View style={styles.stamp}>
              <StatusStamp label={row.localStatus} standing={row.standing} />
            </View>
          </View>
          <Figures variant="bodyStrong" style={styles.xp}>
            {row.xp}
          </Figures>
          {!last && !row.you && <Rule color={color.line} seed={row.playerId} />}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: layout.margin },
  intro: { marginTop: space.sm, marginBottom: space.md },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: size.touchMin,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
  },
  you: { borderWidth: line.bold, borderColor: color.ink, borderRadius: RADIUS, backgroundColor: color.paperBright },
  pressed: { transform: [{ scale: 0.99 }] },
  rank: { width: RANK_WIDTH, textAlign: "center" },
  who: { flex: 1, gap: 2 },
  stamp: { marginTop: space.xs + 2 },
  xp: { alignSelf: "flex-start", marginTop: 2 },
  error: { paddingHorizontal: space.md, paddingTop: space.lg },
});
