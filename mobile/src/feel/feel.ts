import type { Beat, Sfx } from "./beats";

/** What the phone does for a beat: React Native's `Vibration` and expo-audio, bound in `device.ts`. */
export type FeelPlatform = {
  vibrate: (pattern: readonly number[]) => void;
  /** Plays a sound flat; resolves whether it was heard (the platform mutes it in the system's silent mode). */
  playSound: (sound: Sfx) => Promise<boolean>;
  log: (line: string) => void;
};

export type Feel = {
  /** Plays a beat; `scene` plays its sound from the AR scene (`ViroSpatialSound`) instead of flat. */
  play: (beat: Beat, scene?: (sound: Sfx) => void) => void;
};

export const AUDIO_MODE: { playsInSilentMode?: boolean } = {};

export function createFeel(platform: FeelPlatform): Feel {
  void platform;
  throw new Error("not implemented");
}
