// The shared clip library (#118): idle, popout, happy and react for whichever rig parts a creature has, in the motion
// language of design/ANIMATION.md, as clips in the same shape as a module's `export const clips` (see animate.mjs).
import { z } from "zod";
import { Clips, span } from "./animate.mjs";

/** The names of the library clips: the ones a GLB carries and the app plays. */
export const LIBRARY = ["idle", "popout", "happy", "react"];

/** A module's `export const motion`: how its library clips are tuned. */
export const Motion = z
  .object({
    amplitude: z.number().min(0.5).max(1.5).default(1),
    tempo: z.number().min(0.7).max(1.3).default(1),
    wobble: z.number().min(0).max(1).default(0),
    weight: z.number().min(0.5).max(2).default(1),
  })
  .prefault({});

const SIDES = [
  ["l", -1],
  ["r", 1],
];

/**
 * The library clips for a creature whose rig parts are `parts` (a Set of names), tuned by `motion` (see Motion):
 * - Squash and stretch go through `squash`, so they keep the volume.
 * - Big moves start with an anticipation, overshoot and settle.
 * - Secondary parts (head, ears, arms, extras) lag the body by 2–4 frames, and forearms trail their arms.
 * - Hops are eased up and down, with their airtime marked as `jumps`.
 *
 * `amplitude` scales every move, `tempo` speeds the clips up, `weight` slows them and softens the squash, and
 * `wobble` adds clumsy sway to the head.
 */
export function libraryClips(parts, motion) {
  const { amplitude, tempo, wobble, weight } = Motion.parse(motion);
  const length = (base) => Math.max(4, Math.round((base * Math.sqrt(weight)) / tempo));
  const s = (value) => 1 + ((value - 1) * amplitude) / weight;
  const turn = (value) => value * amplitude;
  const has = (part) => parts.has(part);
  const extras = [...parts].filter((part) => part.startsWith("extra-"));
  const ears = SIDES.filter(([side]) => has(`ear-${side}`));
  const arms = SIDES.filter(([side]) => has(`arm-${side}`));

  /** A track `lag` frames behind, in clip time, for a clip of `frames` frames. */
  const lagged = (frames, loop, lag, keys) => ({ offset: lag / span({ frames, loop }), keys });
  /** Keys swinging a part about z, outwards (sign = side) by `angles` at `times`. */
  const swing = (times, angles, sign) => times.map((at, i) => ({ at, rotation: [0, 0, sign * turn(angles[i])] }));
  /** What blinks: the eyes (kit.face's "eyes" part), so the mouth stays still, or the face of a creature without one. */
  const blinker = has("eyes") ? "eyes" : "face";
  /** A blink: the eyes' height squeezed to 0.1 for 2 frames from clip time `at`. */
  const blink = (at, frames, loop) => {
    const step = 1 / span({ frames, loop });
    return [at, at + step, at + 2 * step, at + 3 * step].map((t, i) => ({ at: t, scale: [1, i === 1 || i === 2 ? 0.1 : 1, 1], ease: "linear" }));
  };
  /** Tracks for the parts that swing (ears, arms, forearms, extras), lagging the body and reaching out by `angles`. */
  function secondary(tracks, frames, loop, times, angles, lag = 3) {
    for (const [side, sign] of ears) tracks[`ear-${side}`] = lagged(frames, loop, lag, swing(times, angles, sign));
    for (const [side, sign] of arms) {
      tracks[`arm-${side}`] = lagged(frames, loop, lag, swing(times, angles, sign));
      if (has(`forearm-${side}`)) tracks[`forearm-${side}`] = lagged(frames, loop, lag + 2, swing(times, angles.map((a) => a * 0.6), sign));
    }
    for (const extra of extras) tracks[extra] = lagged(frames, loop, lag, swing(times, angles.map((a) => a * 0.5), 1));
  }
  /** Knees that flex a little at each landing in `landings` (clip times). */
  function knees(tracks, landings) {
    for (const [side] of SIDES) {
      if (!has(`shin-${side}`)) continue;
      const keys = [{ at: 0, rotation: [0, 0, 0] }];
      for (const at of landings) keys.push({ at: at - 0.05, rotation: [0, 0, 0] }, { at, rotation: [turn(0.12), 0, 0] }, { at: at + 0.08, rotation: [0, 0, 0] });
      tracks[`shin-${side}`] = { offset: 0, keys };
    }
  }

  const idle = (() => {
    const frames = length(75);
    const tracks = {};
    if (has("body")) tracks.body = [{ at: 0, squash: 1 }, { at: 0.5, squash: s(1.04) }, { at: 1, squash: 1 }];
    if (has("head")) {
      const sway = turn(0.03) * (1 + 2 * wobble);
      tracks.head = lagged(frames, true, 4, [
        { at: 0, rotation: [0, 0, 0] },
        { at: 0.25, rotation: [turn(0.03), 0, sway] },
        { at: 0.75, rotation: [turn(0.03), 0, -sway] },
        { at: 1, rotation: [0, 0, 0] },
      ]);
    }
    if (has(blinker)) tracks[blinker] = blink(0.6, frames, true);
    secondary(tracks, frames, true, [0, 0.5, 1], [0, 0.08, 0]);
    return { fps: 30, frames, loop: true, tracks };
  })();

  const popout = (() => {
    const frames = length(36);
    const rise = (0.06 * amplitude) / Math.sqrt(weight);
    const tracks = {};
    if (has("body")) {
      tracks.body = {
        offset: 0,
        arc: false,
        keys: [
          { at: 0, scale: 0, ease: "out" },
          { at: 0.12, scale: 1, squash: 1, position: [0, 0, 0], rotation: [0, 0.5, 0] },
          { at: 0.25, squash: s(0.7), position: [0, 0, 0], ease: "out" },
          { at: 0.42, squash: s(1.3), position: [0, rise, 0] },
          { at: 0.55, squash: s(1.1), position: [0, rise * 1.2, 0], ease: "in" },
          { at: 0.6, rotation: [0, 0.5, 0] },
          { at: 0.68, squash: s(0.8), position: [0, 0, 0] },
          { at: 0.76, rotation: [0, -0.06, 0] },
          { at: 0.78, squash: s(1.08) },
          { at: 0.88, squash: s(0.96), rotation: [0, 0, 0] },
          { at: 1, squash: 1 },
        ],
      };
    }
    if (has("head")) {
      tracks.head = lagged(frames, false, 3, [
        { at: 0.25, rotation: [0, 0, 0] },
        { at: 0.42, rotation: [turn(-0.2), 0, 0] },
        { at: 0.68, rotation: [turn(0.15), 0, turn(0.06) * wobble] },
        { at: 0.84, rotation: [turn(-0.05), 0, -turn(0.04) * wobble] },
        { at: 1, rotation: [0, 0, 0] },
      ]);
    }
    if (has(blinker)) tracks[blinker] = blink(0.72, frames, false);
    secondary(tracks, frames, false, [0.25, 0.42, 0.68, 0.8, 0.9, 1], [0, -0.3, 0.4, -0.15, 0.06, 0]);
    knees(tracks, [0.68]);
    return { fps: 30, frames, loop: false, jumps: [[0.25, 0.68]], tracks };
  })();

  const happy = (() => {
    const frames = length(24);
    const rise = (0.07 * amplitude) / Math.sqrt(weight);
    const tracks = {};
    if (has("body")) {
      tracks.body = {
        offset: 0,
        arc: false,
        keys: [
          { at: 0, squash: 1, position: [0, 0, 0] },
          { at: 0.1, squash: s(0.8), position: [0, 0, 0], ease: "out" },
          { at: 0.2, squash: s(1.2) },
          { at: 0.25, position: [0, rise, 0], ease: "in" },
          { at: 0.4, squash: s(0.85), position: [0, 0, 0] },
          { at: 0.5, squash: s(0.82), position: [0, 0, 0], ease: "out" },
          { at: 0.6, squash: s(1.15) },
          { at: 0.65, position: [0, rise * 0.8, 0], ease: "in" },
          { at: 0.8, squash: s(0.88), position: [0, 0, 0] },
          { at: 0.9, squash: s(1.03) },
          { at: 1, squash: 1, position: [0, 0, 0] },
        ],
      };
    }
    if (has("head")) {
      tracks.head = lagged(frames, false, 2, [
        { at: 0, rotation: [0, 0, 0] },
        { at: 0.25, rotation: [turn(-0.1), 0, turn(0.05) * wobble] },
        { at: 0.4, rotation: [turn(0.08), 0, 0] },
        { at: 0.65, rotation: [turn(-0.08), 0, -turn(0.05) * wobble] },
        { at: 0.8, rotation: [turn(0.06), 0, 0] },
        { at: 1, rotation: [0, 0, 0] },
      ]);
    }
    secondary(tracks, frames, false, [0, 0.1, 0.25, 0.4, 0.5, 0.65, 0.8, 1], [0, -0.15, 0.6, -0.1, -0.1, 0.45, 0, 0]);
    knees(tracks, [0.4, 0.8]);
    return { fps: 30, frames, loop: false, jumps: [[0.1, 0.4], [0.5, 0.8]], tracks };
  })();

  const react = (() => {
    const frames = length(12);
    const tracks = {};
    if (has("body")) tracks.body = [{ at: 0, squash: 1 }, { at: 0.2, squash: s(0.82) }, { at: 0.45, squash: s(1.15) }, { at: 0.7, squash: s(0.95) }, { at: 1, squash: 1 }];
    if (has("head")) {
      tracks.head = lagged(frames, false, 2, [
        { at: 0, rotation: [0, 0, 0] },
        { at: 0.45, rotation: [turn(-0.12), 0, 0] },
        { at: 0.8, rotation: [turn(0.04), 0, 0] },
        { at: 1, rotation: [0, 0, 0] },
      ]);
    }
    if (has(blinker)) tracks[blinker] = blink(0.4, frames, false);
    secondary(tracks, frames, false, [0, 0.45, 0.8, 1], [0, 0.2, -0.05, 0], 2);
    return { fps: 30, frames, loop: false, tracks };
  })();

  return Clips.parse({ idle, popout, happy, react });
}
