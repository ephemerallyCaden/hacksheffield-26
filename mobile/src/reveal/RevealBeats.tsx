import React, { useEffect, useMemo, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";
import type { PoppedLocal } from "../find/drop";
import { feel } from "../feel/device";
import { UiText } from "../ui/Text";
import { color, elevation, radius, space } from "../ui/theme";
import { useEnter } from "../ui/useMotion";
import { revealedBy, revealPlan, type RevealBeat, type RevealCue, type Revealed } from "./sequence";

/** How far a beat rises as it inks in (dp). */
export const RISE = 12;

/**
 * Plays the reveal (#69) once `playing`, after the reward burst: its beats show one after another, each with the
 * loot's light plink. Returns the plan and what has shown so far, for the beats and for the HUD to end on.
 */
export function useReveal(local: PoppedLocal, playing: boolean): { plan: RevealCue[]; revealed: Revealed } {
  const plan = useMemo(() => revealPlan(local), [local]);
  const [now, setNow] = useState(-1);
  useEffect(() => {
    if (!playing) return;
    const timers = plan.map(({ at }) =>
      setTimeout(() => {
        setNow(at);
        feel.play("loot");
      }, at),
    );
    return () => timers.forEach(clearTimeout);
  }, [plan, playing]);
  return { plan, revealed: revealedBy(plan, now) };
}

/** What TalkBack reads for a beat. */
function spoken(beat: RevealBeat): string {
  if (beat.kind === "levelUp") return `Level up: ${beat.text}`;
  if (beat.kind === "title") return `New title: ${beat.text}`;
  return beat.text;
}

/** One beat: rises and inks in (`base`, `easing.out`); with reduce motion it's simply there. */
function Beat({ beat }: { beat: RevealBeat }) {
  const enter = useEnter("base");
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] });
  return (
    <Animated.View
      style={[styles.beat, beat.kind === "role" && styles.role, { opacity: enter, transform: [{ translateY }] }]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={spoken(beat)}
    >
      {beat.kind === "title" && (
        <UiText variant="caption" tone="onInk">
          New title
        </UiText>
      )}
      <UiText variant={beat.kind === "levelUp" ? "headline" : "title"} tone={beat.kind === "role" ? "onAccent" : "onInk"} numberOfLines={1}>
        {beat.text}
      </UiText>
    </Animated.View>
  );
}

/**
 * The reveal's beats under the Local's name: a level-up, "+1 <Role>" (amber, "just now"), then a new title. Each sits
 * in its own live region from the start, so TalkBack reads it as it appears. It takes no touches.
 */
export function RevealBeats({ plan, shown }: { plan: readonly RevealCue[]; shown: number }) {
  if (plan.length === 0) return null;
  return (
    <View style={styles.beats} pointerEvents="none">
      {plan.map(({ beat }, i) => (
        <View key={beat.kind} accessibilityLiveRegion="polite">
          {i < shown && <Beat beat={beat} />}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  beats: { alignItems: "center", gap: space.sm, marginTop: space.md },
  beat: {
    alignItems: "center",
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: elevation.print.outline,
    borderColor: color.ink,
    backgroundColor: color.ink,
  },
  role: { backgroundColor: color.accent },
});
