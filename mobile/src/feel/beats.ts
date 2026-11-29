import { keyMs, POPOUT_KEYS } from "../find/popout";

/** A sound in `mobile/assets/sfx/`: ElevenLabs recordings (#479), replacing #288's synthesized drafts (`tools/sfx`). */
export type Sfx = "tick.wav" | "click.wav" | "thump.wav" | "squeak.wav" | "bump.wav" | "plink.wav" | "collect.wav";

/** One hit of feel: an Android vibration waveform (ms: wait, buzz, wait, buzz…) and a sound. */
export type Hit = { haptic: readonly number[]; sound: Sfx };

/** The beats of a find; the pop-out has two, the squeak at its overshoot and the bump on landing. */
export type Beat = "wake" | "interact" | "resolve" | "overshoot" | "land" | "loot";

/** Each beat's buzz and sound, from the lightest (a "!" waking) to the heaviest (the print resolving). */
export const BEATS: Record<Beat, Hit> = {
  /** A "!" wakes Interact: a light tick. */
  wake: { haptic: [0, 10], sound: "tick.wav" },
  /** Interact is pressed: a soft click, never a shutter (P2). */
  interact: { haptic: [0, 14], sound: "click.wav" },
  /** The print resolves into a Local: a thump. */
  resolve: { haptic: [0, 45], sound: "thump.wav" },
  /** The Local peaks above its object: a squeak. */
  overshoot: { haptic: [0, 18], sound: "squeak.wav" },
  /** The Local lands in front of its object: a bump. */
  land: { haptic: [0, 32], sound: "bump.wav" },
  /** A badge or Waypoints token lands in the loot: a plink. */
  loot: { haptic: [0, 8], sound: "plink.wav" },
};

/** An XP orb or Waypoint coin lands in the HUD after the find's beats (#409): the lightest tick and a soft blip. */
export const COLLECT: Hit = { haptic: [0, 6], sound: "collect.wav" };

/** The shake tick's buzz at latent and at full, in ms: it gets quicker as the print nears done. */
const TICK_SLOWEST = 24;
const TICK_QUICKEST = 8;

/** The haptic for a shake that brought the print to `progress` (0 to 1) (#289): a single buzz, shorter towards full. */
export function shakeTick(progress: number): readonly number[] {
  const k = Math.min(1, Math.max(0, progress));
  return [0, Math.round(TICK_SLOWEST + (TICK_QUICKEST - TICK_SLOWEST) * k)];
}

/** The wait between a pulsed beat's buzzes, in ms: long enough that each reads as its own. */
const PULSE_GAP_MS = 100;

/** A beat's haptic played `times` over (at least once), `PULSE_GAP_MS` apart: the resolve's pulses per tier step (#290). */
export function pulsed(haptic: readonly number[], times: number): readonly number[] {
  const [, ...buzz] = haptic;
  return Array.from({ length: Math.max(1, times) }, (_, i) => (i === 0 ? haptic : [PULSE_GAP_MS, ...buzz])).flat();
}

/** motion.md §3: the overshoot is the pop-out's highest key, and the land is the first key back on the ground after it. */
const overshoot = POPOUT_KEYS.reduce((top, key) => (key.lift > top.lift ? key : top));
const land = POPOUT_KEYS.find((key) => key.frame > overshoot.frame && key.lift === 0)!;

/** When the pop-out's beats fall, in ms after it starts. */
export const POPOUT_CUES: readonly { beat: Beat; at: number }[] = [
  { beat: "overshoot", at: keyMs(overshoot) },
  { beat: "land", at: keyMs(land) },
];
