import { z } from "zod";
import { hex, parseStyle, readJson } from "../creatures/style.mjs";
import { EDGE_RAMPS } from "./edges.mjs";

// `alpha` is an overlay's fill opacity (highlight, hint, deadzone); toning ignores it.
const ramp = z.object({ light: hex, base: hex, shade: hex, alpha: z.number().min(0).max(1).optional() });
// Ramp names are lower-case words joined by hyphens ("water-foam"), but never end like the kit's tone names do.
const RAMP_NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const TONE_SUFFIX = /-(light|shade|glow)$/;

/** The shape of `design/map/map-style.json`: the map's palette (muted ramps plus ink) and how tiles are rendered. */
const MapStyle = z
  .object({
    name: z.string().min(1),
    seed: z.number().int(),
    ink: hex,
    ramps: z.record(
      z
        .string()
        .regex(RAMP_NAME, "ramp names are lower-case words joined by hyphens")
        .refine((name) => !TONE_SUFFIX.test(name), "ramp names can't end in -light, -shade or -glow"),
      ramp,
    ),
    render: z
      .object({
        hexWidth: z.number().int().min(16).max(256).default(80),
        pixelsPerMetre: z.number().positive().default(144),
        elevation: z.number().min(0).max(90).default(35),
        outline: z.number().int().min(0).max(4).default(2),
        supersample: z.number().int().min(1).max(8).default(4),
        step: z.number().positive().default(0.08),
        background: hex.default("#efe6cf"),
        // Antialiased frames with no ink, for the app's pixel and ink post-process (#241).
        smooth: z.boolean().default(false),
      })
      .prefault({}),
  })
  .superRefine((map, ctx) => {
    for (const name of EDGE_RAMPS) {
      if (!map.ramps[name]) ctx.addIssue({ code: "custom", path: ["ramps", name], message: `the edge pieces need a "${name}" ramp` });
    }
  });

/**
 * Reads and validates `map-style.json`. Returns `map`, the map style, and `kitStyle`, the style its tile modules build
 * with: every ramp becomes the palette colours `<name>`, `<name>-light` and `<name>-shade` (so kit.tone and the
 * palette check work unchanged), plus `ink`.
 */
export function loadMapStyle(file) {
  const parsed = MapStyle.safeParse(readJson(file));
  if (!parsed.success) throw new Error(`${file} is invalid:\n${z.prettifyError(parsed.error)}`);
  const map = parsed.data;
  const palette = { ink: map.ink };
  for (const [name, { light, base, shade }] of Object.entries(map.ramps)) {
    Object.assign(palette, { [name]: base, [`${name}-light`]: light, [`${name}-shade`]: shade });
  }
  const kitStyle = parseStyle(
    {
      name: map.name,
      mode: "lowpoly",
      seed: map.seed,
      palette,
      material: { roughness: 1, metalness: 0 },
      segments: { radial: 8, height: 1, sphereDetail: 1 },
      jitter: 0,
      voxel: { size: 0.02 },
      face: { type: "dots", color: "ink", eyeSize: 0.02, eyeSpacing: 0.05 },
      outline: { color: "ink", thickness: 0.003 },
      budgets: { triangles: 4000, materials: 40, kb: 400, height: { min: 0.001, max: 2 }, baseTolerance: 1, centreTolerance: 1 },
      render: { background: map.render.background, hero: 256, tile: 160 },
    },
    file,
  );
  return { map, kitStyle };
}
