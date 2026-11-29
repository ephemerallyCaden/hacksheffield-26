import validator from "gltf-validator";
import * as THREE from "three";
import { LINEAR, readModel } from "./model.mjs";
import { hexBytes } from "./png.mjs";
import { RAMP_STEP } from "./style.mjs";
import { PATTERNS, SMALLEST_FEATURE } from "./texture.mjs";

/** Size in KB with one decimal: the same string in every table and card. */
export const formatKb = (kb) => kb.toFixed(1);

const CHECKS = ["validator", "viro", "palette", "triangles", "materials", "kb", "height", "origin", "facing"];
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
  if (model.extensions.length) viro.push(`extensions ${model.extensions.join(", ")}`);
  add("viro", viro.length === 0, viro.join("; ") || `one root node "${id}", flat colours or one embedded PNG baseColorTexture per material`);

  const palette = paletteProblems(model, style);
  add("palette", palette.length === 0, palette.join("; ") || "hue-shifted shades, cartoon textures, ink only in the face (P3)");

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
