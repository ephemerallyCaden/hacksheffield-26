import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
import { motionFor, type DurationName, type Motion } from "./motion";
import { motion as tokens } from "./theme";

/** The system's reduce-motion setting, live. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (live) setReduce(value);
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      live = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}

/** How the UI moves under the current reduce-motion setting. */
export function useMotion(): Motion {
  const reduce = useReduceMotion();
  return useMemo(() => motionFor(reduce), [reduce]);
}

export const easeOut = Easing.bezier(...tokens.easing.out);

/** 0 → 1 once on mount: an arrival. With reduce motion it starts at 1. */
export function useEnter(name: DurationName = "base"): Animated.Value {
  const { duration } = useMotion();
  const ms = duration(name);
  const [value] = useState(() => new Animated.Value(ms === 0 ? 1 : 0));
  useEffect(() => {
    if (ms === 0) {
      value.setValue(1);
      return;
    }
    const arrive = Animated.timing(value, { toValue: 1, duration: ms, easing: easeOut, useNativeDriver: true });
    arrive.start();
    return () => arrive.stop();
  }, [ms, value]);
  return value;
}

/** 0 → 1 repeating every `periodMs` while `on`, for idle loops. With reduce motion it rests at 0, the first frame. */
export function useLoop(periodMs: number, on = true, easing: (t: number) => number = Easing.linear): Animated.Value {
  const { loops } = useMotion();
  const [value] = useState(() => new Animated.Value(0));
  const running = loops && on;
  useEffect(() => {
    value.setValue(0);
    if (!running) return;
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration: periodMs, easing, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [easing, periodMs, running, value]);
  return value;
}
