import React from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { feel } from "../feel/device";
import { Tag } from "./Chip";
import { clamp01, type Hud as HudModel } from "./hud";
import { useInsets } from "./insets";
import { Figures, UiText } from "./Text";
import { color, layout, line, space, withAlpha } from "./theme";
import { WaypointsText } from "./WaypointsText";

const LEVEL = 36;
const FADE = 28;

type Props = {
  /** From `hudModel(profile, levelThresholds)`. */
  hud: HudModel;
  /** Opens the profile (#69); without it the HUD is read-only. */
  onPress?: () => void;
  /** Where the HUD lands on screen, for keeping map labels clear of it. */
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * The one quiet line over the map: the level, the title, the XP over the Waypoints ("✦ 15"), the XP rule under it. It
 * fades into the map. During a find (#69) the find's "+N XP" tags the XP, and what it has added fills the rule in amber.
 */
export function Hud({ hud, onPress, onLayout }: Props) {
  const { top } = useInsets();
  return (
    <Pressable
      onPressIn={() => feel.press("key")}
      onPress={onPress}
      onLayout={onLayout}
      disabled={!onPress}
      accessible
      accessibilityRole={onPress ? "button" : "summary"}
      accessibilityLabel={hud.label}
      style={[styles.hud, { paddingTop: top + space.xs + 2 }]}
    >
      <View style={styles.row}>
        <View style={styles.level}>
          <UiText variant="level" tone="onInk">
            {hud.level}
          </UiText>
        </View>
        <UiText variant="controlLarge" style={styles.title} numberOfLines={1} ellipsizeMode="tail">
          {hud.title}
        </UiText>
        {hud.gained !== undefined && (
          <View>
            <Tag label={hud.gained} />
          </View>
        )}
        <View style={styles.figures}>
          <Figures variant="caption" numberOfLines={1}>
            {hud.figure}
          </Figures>
          <WaypointsText variant="caption" numberOfLines={1}>
            {`${hud.waypoints} Waypoints`}
          </WaypointsText>
        </View>
      </View>
      <XpBar fill={hud.fill} gain={hud.gain} />
    </Pressable>
  );
}

type XpBarProps = {
  /** Earned share of this level, 0 to 1, in ink. */
  fill: number;
  /** What this find just added, 0 to 1, in amber after the ink. */
  gain?: number;
  large?: boolean;
  /** What the rule measures, for accessibility. */
  label?: string;
};

/** The XP rule: a 4 dp track (8 dp large). Ink is earned; amber is what this find just added. */
export function XpBar({ fill, gain = 0, large = false, label = "XP" }: XpBarProps) {
  const height = large ? line.xp * 2 : line.xp;
  const earned = clamp01(fill);
  const added = clamp01(gain);
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }]}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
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
  title: { flex: 1 },
  figures: { alignItems: "flex-end" },
  track: { marginTop: space.xs + 2, overflow: "hidden", backgroundColor: color.paperDim },
  earned: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: color.ink },
  added: { position: "absolute", top: 0, bottom: 0, backgroundColor: color.accent },
});
