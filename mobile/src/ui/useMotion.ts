import { useEffect, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
import { motionFor, type DurationName, type Motion } from "./motion";
import { motion as tokens } from "./theme";

/** The system's reduce-motion setting, read once and kept live by one listener for the whole app. */
const reduceMotion = (() => {
  let value = false;
  const listeners = new Set<() => void>();
  const set = (next: boolean) => {
    if (next === value) return;
    value = next;
    for (const listener of listeners) listener();
  };
  void AccessibilityInfo.isReduceMotionEnabled().then(set);
  AccessibilityInfo.addEventListener("reduceMotionChanged", set);
  return {
    get: () => value,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
})();

const MOTION = { full: motionFor(false), reduced: motionFor(true) };

/** How the UI moves under the current reduce-motion setting. */
export function useMotion(): Motion {
  return useSyncExternalStore(reduceMotion.subscribe, reduceMotion.get) ? MOTION.reduced : MOTION.full;
}

export const easeOut = Easing.bezier(...tokens.easing.out);

/** 0 → 1 once, `delayMs` after mount: an arrival. With reduce motion it starts at 1. */
export function useEnter(name: DurationName, delayMs = 0): Animated.Value {
  const ms = useMotion().duration(name);
  const [value] = useState(() => new Animated.Value(ms === 0 ? 1 : 0));
  useEffect(() => {
    if (ms === 0) {
      value.setValue(1);
      return;
    }
    const arrive = Animated.timing(value, { toValue: 1, duration: ms, delay: delayMs, easing: easeOut, useNativeDriver: true });
    arrive.start();
    return () => arrive.stop();
  }, [delayMs, ms, value]);
  return value;
}

/** 0 → 1 repeating every `periodMs` while `on`, for idle loops. With reduce motion it rests at 0, the first frame. */
export function useLoop(periodMs: number, on = true, easing: (t: number) => number = Easing.linear): Animated.Value {
  const running = useMotion().loops && on;
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    value.setValue(0);
    if (!running) return;
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration: periodMs, easing, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [easing, periodMs, running, value]);
  return value;
}
