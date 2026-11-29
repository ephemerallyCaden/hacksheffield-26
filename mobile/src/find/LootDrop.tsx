import React, { useCallback, useEffect, useState } from "react";
import { Animated, Button, Easing, StyleSheet, Text, View } from "react-native";
import mapPalette from "../../../design/map/map-style.json";
import { feel } from "../feel/device";
import { RevealBeats, useReveal } from "../reveal/RevealBeats";
import { Icon } from "../ui/Icon";
import { TIER_BORDER_WIDTH, tierLook } from "../ui/tier";
import { dropLines, type PoppedLocal } from "./drop";
import { RewardBurst } from "./RewardBurst";

type Props = {
  local: PoppedLocal;
  /** `false` while the Local is still popping out: only its name shows once it settles. */
  open: boolean;
  onDone: () => void;
  onCollection: () => void;
  /** Where the Local stands on screen (dp), for its rewards to burst out of (#409). */
  origin?: { x: number; y: number };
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
 * After the pop-out: the Local's name, then its card's lines drop in: its badges and Waypoints (beside their icon), or
 * "Met ×N" on a repeat. The card is bordered in its tier's colour. Once the reward burst has landed, the reveal's
 * beats (#69) show under the name, and the HUD ends on any new level and title.
 */
export function LootDrop({ local, open, onDone, onCollection, origin }: Props) {
  const lines = dropLines(local);
  const [burstDone, setBurstDone] = useState(false);
  const onBurstDone = useCallback(() => setBurstDone(true), []);
  const { plan, revealed } = useReveal(local, burstDone);
  return (
    <View style={styles.drop} pointerEvents="box-none">
      <RewardBurst local={local} origin={origin} onDone={onBurstDone} revealed={revealed} />
      <View pointerEvents="box-none">
        <Rise delay={0}>
          <Text style={styles.name} accessibilityRole="header">
            {local.name}
          </Text>
        </Rise>
        <RevealBeats plan={plan} shown={revealed.beats.length} />
      </View>
      {open && (
        <View style={[styles.card, { borderColor: tierLook(local.tier).border }]}>
          {lines.map((line, i) => (
            <Rise key={`${line.kind}:${line.text}`} delay={200 + i * 150} plink={line.kind !== "met"}>
              {line.kind === "waypoints" ? (
                <View style={styles.waypoints}>
                  <Icon name="waypoints" color={ink} />
                  <Text style={styles.line}>{line.text}</Text>
                </View>
              ) : (
                <Text style={styles.line}>
                  {line.kind === "badge" && <Text style={styles.tag}>New </Text>}
                  {line.text}
                </Text>
              )}
            </Rise>
          ))}
          <Rise delay={500 + lines.length * 150}>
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
  drop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, justifyContent: "space-between", paddingTop: 140, paddingBottom: 120, paddingHorizontal: 24 },
  name: { fontSize: 32, fontWeight: "bold", color: paper, textAlign: "center", textShadowColor: ink, textShadowRadius: 6 },
  card: { gap: 12, padding: 16, borderWidth: TIER_BORDER_WIDTH, backgroundColor: paper },
  line: { fontSize: 20, color: ink },
  waypoints: { flexDirection: "row", alignItems: "center", gap: 8 },
  tag: { color: ramps.highlight.shade, fontWeight: "bold" },
  actions: { flexDirection: "row", justifyContent: "space-between" },
});
