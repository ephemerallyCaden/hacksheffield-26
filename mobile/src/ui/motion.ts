import { motion } from "./theme";

export type DurationName = keyof typeof motion.duration;

/** How the UI moves right now: with reduce motion on, loops stop and one-shots take 0 ms, so they land on their end state. */
export type Motion = { loops: boolean; duration: (name: DurationName) => number };

export function motionFor(reduceMotion: boolean): Motion {
  return {
    loops: !reduceMotion,
    duration: (name) => (reduceMotion ? 0 : motion.duration[name]),
  };
}
