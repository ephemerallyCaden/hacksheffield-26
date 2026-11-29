import Storage from "expo-sqlite/kv-store";
import React, { useEffect, useMemo, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import type { PlayerProfile } from "../../../contracts/player-profile";
import { Progression } from "../../../contracts/progression";
import progressionJson from "../../../fixtures/progression/default.v1.json";
import { cachedProfile } from "../api/profile-cache";
import { feel } from "../feel/device";
import { Hud } from "../ui/HudBar";
import { findHud, hudModel } from "../ui/hud";
import { color, layout } from "../ui/theme";
import { useMotion } from "../ui/useMotion";
import { burstPlan, flightPath, landedBy, type Flight } from "./burst";
import type { PoppedLocal } from "./drop";

/** The level thresholds the server levels players with (`src/server/progression.ts`). */
const { levelThresholds } = Progression.parse(progressionJson);

type Point = { x: number; y: number };
/** The player's XP, level, title and Waypoints. */
export type Standing = Pick<PlayerProfile, "xp" | "level" | "title" | "waypoints">;

/** An orb's and a coin's size, and how long after the last landing the burst hands over (dp, ms). */
const ORB = 14;
const COIN = 16;
const SETTLE_MS = 300;
/** The HUD's fade under its XP rule, and how far its XP and Waypoints figures sit from the rule (dp, HudBar's layout). */
const HUD_FADE = 28;
const FIGURES_ABOVE_RULE = 22;
/** The player just before this find: its totals less what it paid; the title and Waypoints as the phone last saved them. */
function standingBefore(local: PoppedLocal, saved: Standing | null): Standing {
  const gained = local.xpGained ?? 0;
  const xp = Math.max(0, (local.totalXp ?? saved?.xp ?? gained) - gained);
  const level = local.level === undefined ? saved?.level : local.levelUp ? Math.max(1, local.level - 1) : local.level;
  const title = local.titleChanged ? saved?.title : (local.title ?? saved?.title);
  return { xp, level, title, waypoints: saved?.waypoints ?? 0 };
}

/** Every flight's path into the HUD as it stood before the find: orbs to the end of the XP rule, coins to Waypoints. */
function flightPaths(flights: Flight[], origin: Point, hud: { y: number; height: number }, fill: number, width: number) {
  const rule = hud.y + hud.height - HUD_FADE;
  const targets = {
    xp: { x: layout.margin + (width - 2 * layout.margin) * fill, y: rule - 2 },
    waypoints: { x: width - layout.margin - 36, y: rule - FIGURES_ABOVE_RULE + 10 },
  };
  return flights.map((flight, i) => flightPath(flight, i, origin, targets[flight.kind]));
}

type Props = {
  local: PoppedLocal;
  /** The Local on screen, in dp; the burst comes out of the middle of the screen (the aim box) without it. */
  origin?: Point;
  /**
   * After the last landing, with the player as they stood before the find: the seam for #69's reveal steps (a level-up,
   * "+1 role", a new title).
   */
  onDone?: (before: Standing) => void;
  /** The level and title those reveal steps have shown (#69): the HUD ends on them, not on the player's before the find. */
  revealed?: { level: number | undefined; title: string | undefined };
};

/**
 * The find's payoff (#409): its XP bursts out of the Local as orbs and its Waypoints as coins, which scatter, then
 * magnet into the HUD one after another. Each landing ticks the XP bar or the Waypoints figure up by its share, with a
 * rising blip and a light tick, and the find's "+N XP" fills the XP rule in amber (#69). With reduce motion nothing
 * flies: the HUD counts up, with one blip. It never holds up the find: it takes no touches, and a missing saved profile
 * only means Waypoints count from 0 (logged).
 */
export function RewardBurst({ local, origin, onDone, revealed }: Props) {
  const { width, height } = useWindowDimensions();
  const reduce = !useMotion().loops;
  const xpGained = local.xpGained ?? 0;
  const coins = local.repeat ? 0 : (local.waypoints ?? 0);
  const plan = useMemo(() => burstPlan({ xp: xpGained, waypoints: coins }, reduce), [xpGained, coins, reduce]);
  const [start, setStart] = useState<Standing | null>(null);
  const [now, setNow] = useState(0);
  const [hudBox, setHudBox] = useState<{ y: number; height: number } | null>(null);
  const [clock] = useState(() => new Animated.Value(0));
  const [bump] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let active = true;
    void cachedProfile(Storage).then((saved) => {
      if (!active) return;
      if (!saved) console.log("REWARD-BURST no saved profile: the HUD's Waypoints count up from 0");
      setStart(standingBefore(local, saved));
    });
    return () => {
      active = false;
    };
  }, [local]);

  useEffect(() => {
    if (!start) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
    if (plan.flights.length === 0) {
      for (let ms = 0; ms <= plan.totalMs; ms += 50) later(ms, () => setNow(ms));
      later(plan.totalMs, () => feel.collect(1));
    } else {
      Animated.timing(clock, { toValue: plan.totalMs, duration: plan.totalMs, easing: Easing.linear, useNativeDriver: true }).start();
      for (const flight of plan.flights) {
        later(flight.land, () => {
          setNow(flight.land);
          feel.collect(flight.rate);
          bump.setValue(1);
          Animated.timing(bump, { toValue: 0, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
        });
      }
    }
    if (onDone) later(plan.totalMs + SETTLE_MS, () => onDone(start));
    return () => {
      timers.forEach(clearTimeout);
      clock.stopAnimation();
    };
  }, [bump, clock, onDone, plan, start]);

  const startFill = start ? hudModel(start, levelThresholds).fill : 0;
  const paths = useMemo(
    () => (hudBox ? flightPaths(plan.flights, origin ?? { x: width / 2, y: height / 2 }, hudBox, startFill, width) : null),
    [height, hudBox, origin, plan, startFill, width],
  );

  if (!start) return null;
  const landed = landedBy(plan, now);
  const xpBefore = start.xp ?? 0;
  const hud = findHud(
    {
      xp: xpBefore + landed.xp,
      level: revealed?.level ?? start.level,
      title: revealed?.title ?? start.title,
      waypoints: (start.waypoints ?? 0) + landed.waypoints,
    },
    xpBefore,
    xpGained,
    levelThresholds,
  );
  const onHud = ({ nativeEvent: { layout: box } }: LayoutChangeEvent) =>
    setHudBox((last) => (last && last.y === box.y && last.height === box.height ? last : { y: box.y, height: box.height }));
  const translateY = bump.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[styles.hud, { transform: [{ translateY }] }]}>
        <Hud hud={hud} onLayout={onHud} />
      </Animated.View>
      {paths &&
        plan.flights.map((flight, i) => {
          const { inputs, xs, ys } = paths[i]!;
          const size = flight.kind === "xp" ? ORB : COIN;
          const opacity = clock.interpolate({
            inputRange: [0, flight.launch, flight.launch + 1, flight.land - 1, flight.land],
            outputRange: [0, 0, 1, 1, 0],
            extrapolate: "clamp",
          });
          const translateX = clock.interpolate({ inputRange: inputs, outputRange: xs.map((x) => x - size / 2), extrapolate: "clamp" });
          const translateYOrb = clock.interpolate({ inputRange: inputs, outputRange: ys.map((y) => y - size / 2), extrapolate: "clamp" });
          return (
            <Animated.View
              key={i}
              style={[
                flight.kind === "xp" ? styles.orb : styles.coin,
                { opacity, transform: [{ translateX }, { translateY: translateYOrb }] },
              ]}
            />
          );
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  hud: { position: "absolute", left: 0, right: 0, top: 0 },
  orb: {
    position: "absolute",
    width: ORB,
    height: ORB,
    borderRadius: ORB / 2,
    backgroundColor: color.accent,
    borderWidth: 1.5,
    borderColor: color.ink,
  },
  coin: {
    position: "absolute",
    width: COIN,
    height: COIN,
    borderRadius: COIN / 2,
    backgroundColor: color.paperBright,
    borderWidth: 3,
    borderColor: color.accent,
  },
});
