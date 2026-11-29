import validator from "gltf-validator";
import * as THREE from "three";
import { PART } from "./animate.mjs";
import { LIBRARY } from "./clips.mjs";
import { LINEAR, readModel } from "./model.mjs";
import { hexBytes } from "./png.mjs";
import { RAMP_STEP } from "./style.mjs";
import { PATTERNS, SMALLEST_FEATURE } from "./texture.mjs";

/** Size in KB with one decimal: the same string in every table and card. */
export const formatKb = (kb) => kb.toFixed(1);

/** The one extension the app's GLBs may use: Viro renders KHR_materials_unlit with Constant lighting (#241). */
const VIRO_EXTENSIONS = new Set(["KHR_materials_unlit"]);

const CHECKS = ["validator", "viro", "palette", "motion", "triangles", "materials", "kb", "height", "origin", "facing"];
const m = (value) => `${(Math.abs(value) < 0.0005 ? 0 : value).toFixed(3)} m`;
// The palette check (AGENTS.md P3), in OKLCH: below this chroma a colour reads as grey, below this lightness as
// near-black, and a shade must turn at least this far in hue from its base. Neutral textures at least this light
// (white sparkles, cream) are decoration, not grey.
const GREY_CHROMA = 0.03;
const BLACK_LIGHTNESS = 0.25;
const HUE_SHIFT = 8;
const LIGHT_NEUTRAL = 0.9;

/** A #rrggbb colour in OKLCH: lightness 0–1, chroma, and hue in degrees. */
function oklch(hex) {
  const [r, g, b] = hexBytes(hex).map((byte) => LINEAR[byte]);
  const [cl, cm, cs] = [
    0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b,
    0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b,
    0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b,
  ].map(Math.cbrt);
  const green = 1.9779984951 * cl - 2.428592205 * cm + 0.4505937099 * cs;
  const yellow = 0.0259040371 * cl + 0.7827717662 * cm - 0.808675766 * cs;
  const hue = THREE.MathUtils.euclideanModulo(THREE.MathUtils.radToDeg(Math.atan2(yellow, green)), 360);
  return { lightness: 0.2104542553 * cl + 0.793617785 * cm - 0.0040720468 * cs, chroma: Math.hypot(green, yellow), hue };
}

/**
 * What the palette check (AGENTS.md P3) has against a model, entry by entry: each ramp the body uses must have a
 * saturated, not too dark, hue-shifted `-shade`; texture layers must be decoration (no grime or scuffs) with no
 * single-pixel noise (no grain, nothing under 0.012 m) in a palette colour that is neither ink nor grey; and ink, the
 * face and outline colour, appears only in the face and outline.
 */
export function paletteProblems(model, style) {
  const { palette } = style;
  const inks = new Set([style.face.color, style.outline.color]);
  const nameOf = (hex) => Object.keys(palette).find((name) => palette[name].toLowerCase() === hex.toLowerCase()) ?? hex;
  const problems = new Set();
  const layers = new Map();
  const ramps = new Set();
  for (const { part, name, textures } of model.paints) {
    if (part !== "body") continue;
    const colour = name.split("+")[0].replace(/-glow$/, "");
    if (inks.has(colour)) problems.add(`ink "${colour}" on the body: ink is only for faces`);
    const hue = colour.replace(RAMP_STEP, "");
    if (palette[`${hue}-shade`] && palette[hue]) ramps.add(hue);
    for (const { pattern, colour: hex, size } of textures) {
      const key = `${pattern} ${hex} ${size}`;
      if (!layers.has(key)) layers.set(key, { pattern, colour: hex, size, on: [] });
      layers.get(key).on.push(name);
    }
  }
  for (const { pattern, colour: hex, size, on } of layers.values()) {
    const name = nameOf(hex);
    const layer = `texture "${pattern}" in ${name} (on ${on.join(", ")})`;
    const { rejected } = PATTERNS[pattern] ?? {};
    if (rejected) problems.add(`${layer}: ${rejected}`);
    else if (size < SMALLEST_FEATURE) problems.add(`${layer}: size ${size} m is under ${SMALLEST_FEATURE} m, which reads as noise`);
    const tone = oklch(hex);
    if (inks.has(name)) problems.add(`${layer} uses ink: ink is only for faces`);
    else if (tone.lightness < BLACK_LIGHTNESS) problems.add(`${layer} is near-black ${hex}`);
    else if (tone.chroma < GREY_CHROMA && tone.lightness < LIGHT_NEUTRAL) problems.add(`${layer} is grey ${hex}`);
  }
  for (const hue of ramps) {
    const entry = `${hue}-shade`;
    const shade = oklch(palette[entry]);
    const base = oklch(palette[hue]);
    const turn = Math.abs(((shade.hue - base.hue + 540) % 360) - 180);
    if (shade.lightness < BLACK_LIGHTNESS) {
      problems.add(`${entry} ${palette[entry]} is near-black (lightness ${shade.lightness.toFixed(2)} < ${BLACK_LIGHTNESS})`);
    } else if (shade.chroma < GREY_CHROMA) {
      problems.add(`${entry} ${palette[entry]} is grey (chroma ${shade.chroma.toFixed(3)} < ${GREY_CHROMA}): shift shades towards a hue`);
    } else if (base.chroma >= GREY_CHROMA && turn < HUE_SHIFT) {
      problems.add(`${entry} ${palette[entry]} turns only ${turn.toFixed(1)}° from ${hue} ${palette[hue]} (at least ${HUE_SHIFT}°): shift it towards cool or red-purple`);
    }
  }
  return [...problems];
}

// The motion check (design/ANIMATION.md rules 1 and 11): a scale whose axes differ by more than UNIFORM is a squash
// or stretch, and must keep the volume within VOLUME.
const UNIFORM = 1.02;
const VOLUME = 0.1;

/** A channel's value at time `t`: held before its first key and after its last, linear between (slerp for rotations). */
function sample({ path, times, values }, t) {
  const j = times.findIndex((time) => time >= t);
  if (j <= 0) return values[j < 0 ? values.length - 1 : 0];
  const u = (t - times[j - 1]) / (times[j] - times[j - 1]);
  if (path !== "rotation") return values[j - 1].map((value, k) => value + (values[j][k] - value) * u);
  const out = [0, 0, 0, 1];
  THREE.Quaternion.slerpFlat(out, 0, values[j - 1], 0, values[j], 0, u);
  return out;
}

/**
 * The lowest point of the model (outline aside) at time `t` of an animation whose channels, grouped by node index, are
 * `moves`; the rest pose where they don't reach.
 */
function lowest(nodes, moves, t) {
  const world = [];
  const point = new THREE.Vector3();
  let low = Infinity;
  nodes.forEach((node, i) => {
    const trs = { translation: node.translation, rotation: node.rotation, scale: node.scale };
    for (const channel of moves.get(i) ?? []) if (channel.path in trs) trs[channel.path] = sample(channel, t);
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...trs.translation), new THREE.Quaternion(...trs.rotation), new THREE.Vector3(...trs.scale));
    world[i] = node.parent === null ? local : world[node.parent].clone().multiply(local);
    for (let k = 0; k < node.vertices.length; k += 3) low = Math.min(low, point.fromArray(node.vertices, k).applyMatrix4(world[i]).y);
  });
  return low;
}

/**
 * What the motion check has against a model's animations: feet that leave (or sink into) the ground, by more than
 * `tolerance`, outside the jumps in an animation's extras, and squash or stretch on any part but the face that
 * changes its volume by more than 10%.
 */
function motionProblems(model, tolerance) {
  const problems = [];
  const ground = lowest(model.nodes, new Map(), 0);
  for (const { name, extras, channels } of model.animations) {
    const moves = Map.groupBy(channels, (channel) => channel.node);
    const jumps = Array.isArray(extras.jumps) ? extras.jumps : [];
    const airborne = (t) => jumps.some(([from, to]) => t >= from - 1e-4 && t <= to + 1e-4);
    const times = [...new Set(channels.flatMap((channel) => channel.times))].sort((a, b) => a - b);
    for (const t of times.filter((time) => !airborne(time))) {
      const off = lowest(model.nodes, moves, t) - ground;
      if (Math.abs(off) <= tolerance) continue;
      problems.push(`${name}: the feet are ${m(Math.abs(off))} ${off > 0 ? "off" : "into"} the ground at ${t.toFixed(2)} s, outside a jump`);
      break;
    }
    for (const { node, path, values } of channels) {
      const part = model.nodes[node];
      if (path !== "scale" || !part || part.part === "face" || part.scale.some((s) => s === 0)) continue;
      const ratios = values.map((value) => value.map((s, k) => s / part.scale[k]));
      const squashed = ratios.filter((ratio) => Math.max(...ratio) > UNIFORM * Math.min(...ratio));
      const volume = squashed.map(([x, y, z]) => x * y * z).reduce((worst, v) => (Math.abs(v - 1) > Math.abs(worst - 1) ? v : worst), 1);
      if (Math.abs(volume - 1) <= VOLUME) continue;
      problems.push(`${name}: "${part.name}" goes to ${volume.toFixed(2)}× its volume (keep it within ${VOLUME * 100}%: x and z scale by 1/√s)`);
    }
  }
  return problems;
}

/** The centre, on X/Z, of the vertices that touch the ground (within `tolerance` of the lowest one). */
function footprintCentre(model, tolerance) {
  const footprint = new THREE.Box3();
  const point = new THREE.Vector3();
  for (let i = 0; i < model.positions.length; i += 3) {
    if (model.positions[i + 1] <= model.box.min.y + tolerance) footprint.expandByPoint(point.fromArray(model.positions, i));
  }
  return footprint.getCenter(point);
}

/**
 * Everything known about one GLB, checked against the style: { id, pass, meta, triangles (outline aside),
 * outlineTriangles, materials, kb, height, checks: [{ name, pass, message }], model } (model is null when the GLB
 * can't be read).
 */
export async function inspectGlb(glb, id, style) {
  const bytes = new Uint8Array(glb); // a copy: Node Buffers can be views into a shared pool
  const { budgets } = style;
  const checks = [];
  const add = (name, pass, message) => checks.push({ name, pass, message });
  const result = (model) => ({
    id,
    pass: checks.every((check) => check.pass),
    meta: model?.meta ?? {},
    triangles: model?.triangles ?? 0,
    outlineTriangles: model?.outlineTriangles ?? 0,
    materials: model?.materials ?? 0,
    kb: bytes.length / 1024,
    height: model && !model.box.isEmpty() ? model.box.max.y - model.box.min.y : 0,
    checks,
    model,
  });
  const failRest = (message) => CHECKS.slice(checks.length).forEach((name) => add(name, false, message));

  try {
    const { issues } = await validator.validateBytes(bytes, { maxIssues: 20 });
    const errors = issues.messages.filter((issue) => issue.severity === 0);
    const detail = errors.slice(0, 3).map((issue) => `${issue.code} at ${issue.pointer ?? "?"}`).join("; ");
    add("validator", issues.numErrors === 0, `${issues.numErrors} glTF-Validator error(s)${detail ? `: ${detail}` : ""}`);
  } catch (error) {
    add("validator", false, `glTF-Validator couldn't read it: ${error}`);
  }

  let model;
  try {
    model = await readModel(bytes);
  } catch (error) {
    failRest(`unreadable GLB: ${error.message}`);
    return result(null);
  }

  const viro = [];
  if (model.roots.length !== 1 || model.roots[0] !== id) viro.push(`root nodes ${JSON.stringify(model.roots)}, want ["${id}"]`);
  viro.push(...model.textureProblems);
  if (model.vertexColours) viro.push("vertex colours");
  if (model.otherModes) viro.push("non-triangle primitives");
  const unknown = model.extensions.filter((name) => !VIRO_EXTENSIONS.has(name));
  if (unknown.length) viro.push(`extensions ${unknown.join(", ")}`);
  if (model.skins) viro.push(`${model.skins} skin(s): rigs are rigid parts, without skinning`);
  if (model.morphs) viro.push("morph targets");
  const animationProblems = new Set();
  for (const { name, channels } of model.animations) {
    if (!LIBRARY.includes(name)) animationProblems.add(`animation "${name}": the app plays only ${LIBRARY.join(", ")}`);
    for (const { node, path } of channels) {
      const target = model.nodes[node]?.name;
      if (!["translation", "rotation", "scale"].includes(path)) animationProblems.add(`animation "${name}" has a ${path} channel: only translation, rotation and scale`);
      if (!target || !PART.test(target)) animationProblems.add(`animation "${name}" moves "${target ?? "no node"}", which isn't a rig part (design/ANIMATION.md)`);
    }
  }
  viro.push(...animationProblems);
  const played = model.animations.length ? `, TRS clips ${model.animations.map(({ name }) => name).join(", ")}` : "";
  const unlit = model.extensions.length ? `, ${model.extensions.join(", ")}` : "";
  add("viro", viro.length === 0, viro.join("; ") || `one root node "${id}", flat colours or one embedded PNG baseColorTexture per material${unlit}${played}`);

  const palette = paletteProblems(model, style);
  add("palette", palette.length === 0, palette.join("; ") || "hue-shifted shades, cartoon textures, ink only in the face (P3)");

  const motion = motionProblems(model, budgets.baseTolerance);
  const moving = model.animations.length ? `${model.animations.length} clip(s): feet planted outside jumps, volume kept` : "no clips";
  add("motion", motion.length === 0, motion.join("; ") || moving);

  const rim = model.outlineTriangles ? `, plus ${model.outlineTriangles} in the outline` : "";
  add("triangles", model.triangles <= budgets.triangles, `${model.triangles} triangles (budget ${budgets.triangles})${rim}`);
  add("materials", model.materials <= budgets.materials, `${model.materials} materials (max ${budgets.materials})`);
  add("kb", bytes.length / 1024 <= budgets.kb, `${formatKb(bytes.length / 1024)} KB (max ${budgets.kb})`);

  if (model.box.isEmpty()) {
    failRest("no triangles");
    return result(model);
  }
  const size = model.box.getSize(new THREE.Vector3());
  const { min, max } = budgets.height;
  add("height", size.y >= min && size.y <= max, `${m(size.y)} tall (range ${min}–${max} m)`);

  const base = footprintCentre(model, budgets.baseTolerance);
  const allowed = budgets.centreTolerance * Math.max(size.x, size.z);
  const grounded = Math.abs(model.box.min.y) <= budgets.baseTolerance;
  const centred = Math.abs(base.x) <= allowed && Math.abs(base.z) <= allowed;
  add(
    "origin",
    grounded && centred,
    `base at y = ${m(model.box.min.y)} (within ±${budgets.baseTolerance} m), its centre at x = ${m(base.x)}, z = ${m(base.z)} (within ±${m(allowed)})`,
  );

  if (model.faceBox.isEmpty()) {
    add("facing", false, 'no "face" node: build the face with kit.face()');
  } else {
    const face = model.faceBox.getCenter(new THREE.Vector3());
    add("facing", face.z > 0 && face.z >= Math.abs(face.x), `face is ${m(face.z)} towards +Z and ${m(face.x)} along X from the origin`);
  }
  return result(model);
}
