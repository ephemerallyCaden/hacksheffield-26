// Animation clips (#98): a module's `export const clips` keyframes named rigid parts (the rig convention in
// design/ANIMATION.md), and each frame's pose is a pure function of the clip and the frame number, so playback is
// deterministic. Frames come out as each part's local translation, rotation (a quaternion) and scale, the same TRS a
// glTF animation channel holds.
import * as THREE from "three";
import { z } from "zod";

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
// `squash` is its own channel, interpolated as s and only then turned into a scale, so volume stays exact between keys.
const Key = z.object({
  at: z.number().min(0).max(1),
  position: vec3.optional(),
  rotation: vec3.optional(),
  scale: z.union([vec3, z.number().nonnegative().transform((s) => [s, s, s])]).optional(),
  squash: z
    .number()
    .positive()
    .transform((s) => [s])
    .optional(),
  ease: z.enum(["linear", "in", "out", "inOut"]).default("inOut"),
});
const keys = z
  .array(Key)
  .min(1)
  .refine((list) => list.every((key, i) => i === 0 || key.at > list[i - 1].at), "keys must be in order of `at`");
const Track = z.union([
  keys.transform((list) => ({ offset: 0, arc: true, keys: list })),
  z.object({ offset: z.number().default(0), arc: z.boolean().default(true), keys }),
]);
/** The rig convention in design/ANIMATION.md: the part names a clip can animate and bake keeps as glTF nodes. */
export const PART = /^(body|head|face|eyes|ear-[lr]|arm-[lr]|forearm-[lr]|leg-[lr]|shin-[lr]|extra-[a-z0-9-]+)$/;
const PART_RULE =
  "part names follow design/ANIMATION.md: body, head, face, eyes, ear-l, ear-r, arm-l, arm-r, forearm-l, forearm-r, leg-l, leg-r, shin-l, shin-r or extra-<name>";
const range = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).refine(([from, to]) => from <= to, "a jump runs from its start to its end");
const Clip = z.object({
  fps: z.number().int().min(1).max(60).default(30),
  frames: z.number().int().min(1).max(240),
  loop: z.boolean().default(true),
  jumps: z.array(range).default([]),
  tracks: z.record(z.string(), Track).superRefine((tracks, ctx) => {
    for (const part of Object.keys(tracks)) {
      if (!PART.test(part)) ctx.addIssue({ code: "custom", path: [part], message: `"${part}": ${PART_RULE}` });
    }
  }),
});

/**
 * The shape of a module's `export const clips`: clip name → { fps (default 30), frames, loop, jumps (clip-time ranges
 * when the feet may leave the ground), tracks: part → keys or { offset, arc, keys } }.
 */
export const Clips = z.record(z.string().regex(/^[a-z][a-z0-9-]*$/, "clip names are lower-case words"), Clip);

const EASE = {
  linear: (u) => u,
  in: (u) => u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
  inOut: (u) => THREE.MathUtils.smoothstep(u, 0, 1),
};
const REST = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], squash: [1] };

/** How many frame steps a clip's time 0–1 spans: a loop's frames, or one fewer for a one-shot (its last frame is t = 1). */
export const span = ({ frames, loop }) => (loop ? frames : Math.max(1, frames - 1));

/** The clip time of frame `frame`: a loop samples [0, 1) evenly, a one-shot runs from 0 to 1 inclusive. */
export const frameTime = (clip, frame) => frame / span(clip);

/**
 * One channel of a track at clip phase `t`: held before the first key and after the last, eased between keys by the
 * earlier key's `ease`. Positions follow a Catmull-Rom curve through their keys, so motion moves in arcs, unless the
 * track sets `arc: false` (a curve overshoots, which would sink a landing below the ground).
 */
function channel(track, name, t) {
  const list = track.keys.filter((key) => key[name]);
  if (list.length === 0) return REST[name];
  if (t <= list[0].at) return list[0][name];
  const j = list.findIndex((key) => t <= key.at);
  if (j < 0) return list[list.length - 1][name];
  const a = list[j - 1];
  const b = list[j];
  const u = EASE[a.ease]((t - a.at) / (b.at - a.at));
  if (name !== "position" || !track.arc) return a[name].map((value, k) => value + (b[name][k] - value) * u);
  const p0 = list[j - 2] ?? a;
  const p3 = list[j + 1] ?? b;
  return [0, 1, 2].map((k) => {
    const [v0, v1, v2, v3] = [p0[name][k], a[name][k], b[name][k], p3[name][k]];
    return 0.5 * (2 * v1 + (v2 - v0) * u + (2 * v0 - 5 * v1 + 4 * v2 - v3) * u * u + (3 * v1 - v0 - 3 * v2 + v3) * u * u * u);
  });
}

/** A track's phase at clip time `t` less its offset: wrapped round a loop, held at the ends of a one-shot. */
const phase = (clip, t) => (clip.loop ? THREE.MathUtils.euclideanModulo(t, 1) : THREE.MathUtils.clamp(t, 0, 1));

/**
 * Binds `clips` to the parts of `root` they name, remembering each part's rest pose; throws, naming the part, when a
 * clip names a part that isn't there.
 * - `pose(name, t)`: the clip at clip time `t` (0–1), as a Map from part to its local { position, quaternion,
 *   scale }. That is the rest pose with the clip's position and rotation offsets added and its scale and squash
 *   (y × s, x and z × 1/√s) multiplied in, each track shifted by its phase `offset` (follow-through and overlap).
 * - `frames(name)`: the pose at every frame of a clip.
 * - `apply(pose)`: sets the parts to a pose.
 * - `reset()`: puts the parts back at rest.
 */
export function rig(root, clips) {
  const rest = new Map();
  for (const [clipName, clip] of Object.entries(clips)) {
    for (const part of Object.keys(clip.tracks)) {
      const node = root.getObjectByName(part);
      if (!node) throw new Error(`clip "${clipName}" animates "${part}", but no part of the creature is named "${part}"`);
      if (!rest.has(part)) rest.set(part, { node, position: node.position.clone(), rotation: node.rotation.clone(), scale: node.scale.clone() });
    }
  }
  function pose(clipName, t) {
    const clip = clips[clipName];
    const parts = new Map();
    for (const [part, { position, rotation, scale }] of rest) {
      const track = clip.tracks[part];
      const [move, turn, size, [s]] = ["position", "rotation", "scale", "squash"].map((name) =>
        track ? channel(track, name, phase(clip, t - track.offset)) : REST[name],
      );
      const euler = new THREE.Euler(rotation.x + turn[0], rotation.y + turn[1], rotation.z + turn[2], rotation.order);
      const squash = new THREE.Vector3(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
      parts.set(part, {
        position: position.clone().add(new THREE.Vector3(...move)).toArray(),
        quaternion: new THREE.Quaternion().setFromEuler(euler).toArray(),
        scale: scale.clone().multiply(new THREE.Vector3(...size)).multiply(squash).toArray(),
      });
    }
    return parts;
  }
  const frames = (clipName) => Array.from({ length: clips[clipName].frames }, (_, f) => pose(clipName, frameTime(clips[clipName], f)));
  function apply(parts) {
    for (const [part, { position, quaternion, scale }] of parts) {
      const { node } = rest.get(part);
      node.position.fromArray(position);
      node.quaternion.fromArray(quaternion);
      node.scale.fromArray(scale);
    }
  }
  function reset() {
    for (const { node, position, rotation, scale } of rest.values()) {
      node.position.copy(position);
      node.rotation.copy(rotation);
      node.scale.copy(scale);
    }
  }
  return { pose, frames, apply, reset };
}
