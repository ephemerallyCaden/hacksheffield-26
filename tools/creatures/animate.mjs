// Animation clips (#98): a module's `export const clips` keyframes named rigid parts (the rig convention in
// design/ANIMATION.md), and each frame's pose is a pure function of the clip and the frame number, so playback is
// deterministic. Frames come out as each part's local translation, rotation (a quaternion) and scale, the same TRS a
// glTF animation channel holds.
import * as THREE from "three";
import { z } from "zod";

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const Key = z
  .object({
    at: z.number().min(0).max(1),
    position: vec3.optional(),
    rotation: vec3.optional(),
    scale: z.union([vec3, z.number().positive().transform((s) => [s, s, s])]).optional(),
    squash: z.number().positive().optional(),
    ease: z.enum(["linear", "in", "out", "inOut"]).default("inOut"),
  })
  .transform(({ squash, ...key }) =>
    squash === undefined || key.scale ? key : { ...key, scale: [1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash)] },
  );
const keys = z
  .array(Key)
  .min(1)
  .refine((list) => list.every((key, i) => i === 0 || key.at > list[i - 1].at), "keys must be in order of `at`");
const Track = z.union([keys.transform((list) => ({ offset: 0, keys: list })), z.object({ offset: z.number().default(0), keys })]);
const PART = /^(body|head|face|ear-[lr]|arm-[lr]|leg-[lr]|extra-[a-z0-9-]+)$/;
const PART_RULE = "part names follow design/ANIMATION.md: body, head, face, ear-l, ear-r, arm-l, arm-r, leg-l, leg-r or extra-<name>";
const Clip = z.object({
  fps: z.number().int().min(1).max(60).default(30),
  frames: z.number().int().min(1).max(64),
  loop: z.boolean().default(true),
  tracks: z.record(z.string(), Track).superRefine((tracks, ctx) => {
    for (const part of Object.keys(tracks)) {
      if (!PART.test(part)) ctx.addIssue({ code: "custom", path: [part], message: `"${part}": ${PART_RULE}` });
    }
  }),
});

/** The shape of a module's `export const clips`: clip name → { fps (default 30), frames, loop, tracks: part → keys }. */
export const Clips = z.record(z.string().regex(/^[a-z][a-z0-9-]*$/, "clip names are lower-case words"), Clip);

const EASE = {
  linear: (u) => u,
  in: (u) => u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
  inOut: (u) => THREE.MathUtils.smoothstep(u, 0, 1),
};
const REST = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };

/** The clip time of frame `frame`: a loop samples [0, 1) evenly, a one-shot runs from 0 to 1 inclusive. */
export const frameTime = (clip, frame) => frame / (clip.loop ? clip.frames : Math.max(1, clip.frames - 1));

/**
 * One channel of a track at clip phase `t`: held before the first key and after the last, eased between keys by the
 * earlier key's `ease`. Positions follow a Catmull-Rom curve through their keys, so motion moves in arcs.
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
  if (name !== "position") return a[name].map((value, k) => value + (b[name][k] - value) * u);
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
 * - `frames(name)`: every frame of a clip, each a Map from part to its local { position, quaternion, scale }. That is
 *   the rest pose with the clip's position and rotation offsets added and its scale multiplied in, each track shifted
 *   by its phase `offset` (follow-through and overlap).
 * - `apply(frame)`: sets the parts to one of those frames.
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
  function frames(clipName) {
    const clip = clips[clipName];
    return Array.from({ length: clip.frames }, (_, f) => {
      const t = frameTime(clip, f);
      const pose = new Map();
      for (const [part, { position, rotation, scale }] of rest) {
        const track = clip.tracks[part];
        const [move, turn, size] = track
          ? ["position", "rotation", "scale"].map((name) => channel(track, name, phase(clip, t - track.offset)))
          : [REST.position, REST.rotation, REST.scale];
        const euler = new THREE.Euler(rotation.x + turn[0], rotation.y + turn[1], rotation.z + turn[2], rotation.order);
        pose.set(part, {
          position: position.clone().add(new THREE.Vector3(...move)).toArray(),
          quaternion: new THREE.Quaternion().setFromEuler(euler).toArray(),
          scale: scale.clone().multiply(new THREE.Vector3(...size)).toArray(),
        });
      }
      return pose;
    });
  }
  function apply(frame) {
    for (const [part, { position, quaternion, scale }] of frame) {
      const { node } = rest.get(part);
      node.position.fromArray(position);
      node.quaternion.fromArray(quaternion);
      node.scale.fromArray(scale);
    }
  }
  return { frames, apply };
}
