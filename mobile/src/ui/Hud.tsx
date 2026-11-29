import React from "react";
import { Pressable, StatusBar, StyleSheet, View } from "react-native";
import type { Hud as HudModel } from "./hud";
import { UiText } from "./Text";
import { color, layout, line, space, withAlpha } from "./theme";

const LEVEL = 36;
const FADE = 28;

type Props = {
  /** From `hudModel(profile, levelThresholds)`. */
  hud: HudModel;
  /** Opens the profile (#69); without it the HUD is read-only. */
  onPress?: () => void;
};

/** The one quiet line over the map: the level, the title and the XP, with the XP rule under it. It fades into the map. */
export function Hud({ hud, onPress }: Props) {
  const top = (StatusBar.currentHeight ?? layout.statusBar) + space.xs + 2;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessible
      accessibilityRole={onPress ? "button" : "summary"}
      accessibilityLabel={hud.label}
      style={[styles.hud, { paddingTop: top }]}
    >
      <View style={styles.row}>
        <View style={styles.level}>
          <UiText variant="figure" tone="onInk" style={styles.levelText}>
            {hud.level}
          </UiText>
        </View>
        <UiText variant="title" style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {hud.title}
        </UiText>
        <UiText variant="figure" tone="soft" numberOfLines={1}>
          {hud.figure}
        </UiText>
      </View>
      <XpBar fill={hud.fill} />
    </Pressable>
  );
}

type XpBarProps = {
  /** Earned share of this level, 0 to 1, in ink. */
  fill: number;
  /** What this find just added, 0 to 1, in amber after the ink. */
  gain?: number;
  large?: boolean;
};

/** The XP rule: a 4 dp track (8 dp large). Ink is earned; amber is what this find just added. */
export function XpBar({ fill, gain = 0, large = false }: XpBarProps) {
  const height = large ? line.xp * 2 : line.xp;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const earned = clamp(fill);
  const added = clamp(gain);
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }]}
      accessibilityRole="progressbar"
      accessibilityLabel="XP"
      accessibilityValue={{ min: 0, max: 100, now: Math.round((earned + added) * 100) }}
    >
      <View style={[styles.earned, { width: `${earned * 100}%`, borderRadius: height / 2 }]} />
      {added > 0 && <View style={[styles.added, { left: `${earned * 100}%`, width: `${added * 100}%` }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  hud: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    paddingHorizontal: layout.margin,
    paddingBottom: FADE,
    backgroundImage: `linear-gradient(${color.paper} 0%, ${color.paper} 70%, ${withAlpha(color.paper, 0)} 100%)`,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48 },
  level: { width: LEVEL, height: LEVEL, borderRadius: LEVEL / 2, backgroundColor: color.ink, alignItems: "center", justifyContent: "center" },
  levelText: { fontSize: 17, lineHeight: 20 },
  title: { flex: 1, fontSize: 19, lineHeight: 24 },
  track: { marginTop: space.xs + 2, overflow: "hidden", backgroundColor: color.paperDim },
  earned: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: color.ink },
  added: { position: "absolute", top: 0, bottom: 0, backgroundColor: color.accent },
});
