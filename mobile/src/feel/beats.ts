/** A sound in `mobile/assets/sfx/`, synthesized by `tools/sfx/build.mjs` (#288). */
export type Sfx = "tick.wav" | "click.wav" | "thump.wav" | "squeak.wav" | "bump.wav" | "plink.wav";

/** One hit of feel: an Android vibration waveform (ms: wait, buzz, wait, buzz…) and a sound. */
export type Hit = { haptic: readonly number[]; sound: Sfx };

/** The beats of a find; the pop-out has two, the squeak at its overshoot and the bump on landing. */
export type Beat = "wake" | "interact" | "resolve" | "overshoot" | "land" | "loot";

export const BEATS = {} as Record<Beat, Hit>;

/** When the pop-out's beats fall, in ms after it starts. */
export const POPOUT_CUES: readonly { beat: Beat; at: number }[] = [];
