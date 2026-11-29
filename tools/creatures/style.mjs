import { readFileSync } from "node:fs";
import { z } from "zod";

/** A ramp step's suffix: "<hue>-light" and "<hue>-shade" are the light and shade tones of "<hue>". */
export const RAMP_STEP = /-(light|shade)$/;

export const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "expected a #rrggbb colour");
const metres = z.number().positive();

/** The shape of `design/creatures/style.json`: the house style every creature is built and checked against. */
const Style = z
  .object({
    name: z.string().min(1),
    mode: z.enum(["lowpoly", "voxel"]),
    seed: z.number().int(),
    palette: z.record(z.string().regex(/^[a-z][a-z0-9-]*$/, "palette names are lower-case words"), hex),
    material: z.object({
      roughness: z.number().min(0).max(1),
      metalness: z.number().min(0).max(1),
      // KHR_materials_unlit on every GLB material: Viro renders it with Constant lighting, so the baked tones show flat in AR (#241).
      unlit: z.boolean().default(false),
    }),
    segments: z.object({
      radial: z.number().int().min(3).max(32),
      height: z.number().int().min(1).max(8),
      sphereDetail: z.number().int().min(0).max(3),
    }),
    jitter: z.number().min(0),
    voxel: z.object({ size: metres }),
    face: z.object({ type: z.enum(["dots", "pixel"]), color: z.string(), eyeSize: metres, eyeSpacing: metres }),
    outline: z.object({
      color: z.string(),
      thickness: metres,
      enabled: z.boolean().default(false),
      pixels: z.number().int().min(1).max(16).default(2),
    }),
    budgets: z.object({
      triangles: z.number().int().positive(),
      materials: z.number().int().positive(),
      kb: z.number().positive(),
      height: z.object({ min: metres, max: metres }).refine((h) => h.min < h.max, "height.min must be below height.max"),
      baseTolerance: z.number().min(0),
      centreTolerance: z.number().min(0),
    }),
    render: z.object({ background: hex, hero: z.number().int().min(64).max(2048), tile: z.number().int().min(64).max(1024) }),
    sprites: z
      .object({
        directions: z.number().int().min(1).max(16).default(8),
        width: z.number().int().min(8).max(256).default(32),
        height: z.number().int().min(8).max(256).default(32),
        elevation: z.number().min(0).max(90).default(35),
        supersample: z.number().int().min(1).max(8).default(4),
        outline: z.number().int().min(0).max(4).default(1),
        // Smooth frames with no ink, for the app's live pixel-and-ink post-process (#241), instead of baked pixel art.
        smooth: z.boolean().default(false),
        // "sheet": one scale for the whole sheet; "clip": each clip framed on its own to fill `fill` of the frame.
        framing: z.enum(["sheet", "clip"]).default("sheet"),
        fill: z.number().min(0.25).max(1).default(0.75),
        // Each frame trimmed to its framing's bounds and the frames packed tight, so the app decodes a smaller sheet (#365).
        pack: z.boolean().default(false),
      })
      .prefault({}),
  })
  .superRefine((style, ctx) => {
    if (Object.keys(style.palette).length === 0) ctx.addIssue({ code: "custom", path: ["palette"], message: "the palette is empty" });
    for (const key of ["face", "outline"]) {
      if (!(style[key].color in style.palette)) {
        ctx.addIssue({ code: "custom", path: [key, "color"], message: `"${style[key].color}" is not in the palette` });
      }
    }
  });

function deepFreeze(value) {
  if (value && typeof value === "object") Object.values(Object.freeze(value)).forEach(deepFreeze);
  return value;
}

/** Reads and validates style.json, frozen so no creature module can change it for the next; throws with every problem. */
export function loadStyle(file) {
  return parseStyle(readJson(file), file);
}

/** A JSON file's contents; throws, naming the file, when it can't be read or parsed. */
export function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`can't read ${file}: ${error.message}`);
  }
}

/** Validates a style object (`source` names it in errors), with defaults filled in, frozen; throws with every problem. */
export function parseStyle(raw, source) {
  const parsed = Style.safeParse(raw);
  if (!parsed.success) throw new Error(`${source} is invalid:\n${z.prettifyError(parsed.error)}`);
  return deepFreeze(parsed.data);
}
