import type { motion } from "./theme";

export type DurationName = keyof typeof motion.duration;

export type Motion = { loops: boolean; duration: (name: DurationName) => number };

export function motionFor(_reduceMotion: boolean): Motion {
  throw new Error("not implemented");
}
