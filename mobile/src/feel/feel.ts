import type { AudioMode } from "expo-audio";
import { BEATS, COLLECT, POPOUT_CUES, pulsed, shakeTick, type Beat, type Hit, type Sfx } from "./beats";

/** What the phone does for a beat: React Native's `Vibration` and expo-audio, bound in `device.ts`. */
export type FeelPlatform = {
  vibrate: (pattern: readonly number[]) => void;
  /**
   * Plays a sound flat, `rate` times as fast (and as high); resolves whether it was heard (the platform mutes it in the
   * system's silent mode).
   */
  playSound: (sound: Sfx, rate?: number) => Promise<boolean>;
  log: (line: string) => void;
};

export type Feel = {
  /** Plays a beat; `scene` plays its sound from the AR scene (`ViroSpatialSound`) instead of flat. */
  play: (beat: Beat, scene?: (sound: Sfx) => void) => void;
  /** A shake developing the print (#289): a haptic tick, quicker as `progress` (0 to 1) nears full. */
  tick: (progress: number) => void;
  /** The print resolves into a Local (#290): the resolve beat, its buzz pulsed `pulses` times, once per tier step. */
  resolve: (pulses: number) => void;
  /** An orb or coin lands in the HUD (#409): the collect beat, its blip `rate` times as fast, so each one rises. */
  collect: (rate: number) => void;
};

/**
 * expo-audio's mode for the flat sounds: they mix with other apps' audio, and on Android `playsInSilentMode: false`
 * suppresses them while the ringer is silent or on vibrate.
 */
export const AUDIO_MODE: Partial<AudioMode> = { playsInSilentMode: false, interruptionMode: "mixWithOthers" };

/**
 * The feel of a find (#288): each beat buzzes and plays its sound, fire-and-forget. `play` returns at once, and a
 * failed haptic or sound is logged, never thrown (C2). Viro's sounds don't follow the silent mode, so a sound goes to
 * the AR scene only while the last flat sound was heard; otherwise it plays flat, where the platform mutes it.
 */
export function createFeel(platform: FeelPlatform): Feel {
  let heard = false;
  const fail = (what: string, error: unknown) => platform.log(`FEEL ${what} failed: ${String(error)}`);
  const buzz = (what: string, pattern: readonly number[]) => {
    try {
      platform.vibrate(pattern);
    } catch (error) {
      fail(what, error);
    }
  };

  /** Buzzes `haptic` for `beat` and plays its sound (`rate` times as fast). */
  const hit = (beat: Beat | "collect", haptic: readonly number[], scene?: (sound: Sfx) => void, rate?: number) => {
    const { sound }: Hit = beat === "collect" ? COLLECT : BEATS[beat];
    buzz(`${beat} haptic`, haptic);
    if (scene && heard) {
      scene(sound);
      return;
    }
    if (scene) platform.log(`FEEL ${beat}: the last sound wasn't heard (silent mode?), so ${sound} plays flat`);
    try {
      platform.playSound(sound, rate).then(
        (wasHeard) => {
          heard = wasHeard;
        },
        (error: unknown) => fail(`${beat} sound`, error),
      );
    } catch (error) {
      fail(`${beat} sound`, error);
    }
  };

  return {
    play(beat, scene) {
      hit(beat, BEATS[beat].haptic, scene);
    },
    tick(progress) {
      buzz("shake tick", shakeTick(progress));
    },
    resolve(pulses) {
      hit("resolve", pulsed(BEATS.resolve.haptic, pulses));
    },
    collect(rate) {
      hit("collect", COLLECT.haptic, undefined, rate);
    },
  };
}

/**
 * Plays the pop-out's beats on its keys from now (`POPOUT_CUES`): the squeak at the overshoot, the bump on landing.
 * `scene` plays their sounds from the Local in AR. Returns a function that cancels the cues still to come.
 */
export function cuePopout(feel: Feel, scene?: (sound: Sfx) => void): () => void {
  const timers = POPOUT_CUES.map(({ beat, at }) => setTimeout(() => feel.play(beat, scene), at));
  return () => timers.forEach((timer) => clearTimeout(timer));
}
