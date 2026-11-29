import React, { useEffect, useState } from "react";
import { Animated, Button, Easing, StyleSheet, Text, View } from "react-native";
import mapPalette from "../../../design/map/map-style.json";
import type { FindScreen } from "../api/finds";
import { feel } from "../feel/device";
import { TIER_BORDER_WIDTH, tierLook } from "../ui/tier";

type Local = Extract<FindScreen, { screen: "popout" }>["local"];

type Props = {
  local: Local;
  /** `false` while the Local is still popping out: only its name shows once it settles. */
  open: boolean;
  onDone: () => void;
  onCollection: () => void;
};

const { ink, ramps } = mapPalette;
const paper = ramps.render.light;

/**
 * One line of the drop: rises 24 dp and inks in (400 ms, `easing.out`), `delay` ms after the drop opens (motion.md §5).
 * A `plink` line (a badge or Waypoints token) plinks as it lands (#288).
 */
function Rise({ delay, plink, children }: { delay: number; plink?: boolean; children: React.ReactNode }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const easing = Easing.bezier(0.2, 0.8, 0.2, 1);
    Animated.timing(t, { toValue: 1, duration: 400, delay, easing, useNativeDriver: true }).start(({ finished }) => {
      if (finished && plink) feel.play("loot");
    });
  }, [delay, plink, t]);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  return <Animated.View style={{ opacity: t, transform: [{ translateY }] }}>{children}</Animated.View>;
}

/**
 * After the pop-out: the Local's name, then its badges and (when the find paid any) its Waypoints drop in, on a card
 * bordered in its tier's colour.
 */
export function LootDrop({ local, open, onDone, onCollection }: Props) {
  return (
    <View style={styles.drop} pointerEvents="box-none">
      <Rise delay={0}>
        <Text style={styles.name} accessibilityRole="header">
          {local.name}
        </Text>
      </Rise>
      {open && (
        <View style={[styles.card, { borderColor: tierLook(local.tier).border }]}>
          {local.loot.map((badge, i) => (
            <Rise key={badge.id} delay={200 + i * 150} plink>
              <Text style={styles.line}>
                <Text style={styles.tag}>New </Text>
                {badge.name}
              </Text>
            </Rise>
          ))}
          {local.waypoints !== undefined && local.waypoints > 0 && (
            <Rise delay={200 + local.loot.length * 150} plink>
              <Text style={styles.line}>+{local.waypoints} Waypoints</Text>
            </Rise>
          )}
          <Rise delay={500 + local.loot.length * 150}>
            <View style={styles.actions}>
              <Button title="Collection" onPress={onCollection} />
              <Button title="Got it" onPress={onDone} />
            </View>
          </Rise>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  drop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, justifyContent: "space-between", paddingTop: 72, paddingBottom: 120, paddingHorizontal: 24 },
  name: { fontSize: 32, fontWeight: "bold", color: paper, textAlign: "center", textShadowColor: ink, textShadowRadius: 6 },
  card: { gap: 12, padding: 16, borderWidth: TIER_BORDER_WIDTH, backgroundColor: paper },
  line: { fontSize: 20, color: ink },
  tag: { color: ramps.highlight.shade, fontWeight: "bold" },
  actions: { flexDirection: "row", justifyContent: "space-between" },
});
