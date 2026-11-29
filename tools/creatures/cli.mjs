// The creature pipeline (#26): `node tools/creatures/cli.mjs <build|check|gallery|publish> [ids…]`, run from the
// project root (npm run creatures:<command>). Paths are relative to the working directory; see design/creatures/README.md.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as THREE from "three";
import { z } from "zod";
import { Clips } from "./animate.mjs";
import { isRigged, rigParts } from "./bake.mjs";
import { LIBRARY, Motion, libraryClips } from "./clips.mjs";
import { toGlb } from "./export.mjs";
import { galleryHtml, serveGallery } from "./gallery.mjs";
import { formatKb, inspectGlb } from "./inspect.mjs";
import { createKit } from "./kit.mjs";
import { renderHero, renderSheet } from "./render.mjs";
import { hashString } from "./seed.mjs";
import { spriteSheet } from "./sprites.mjs";
import { loadStyle } from "./style.mjs";

const DEFAULT_PORT = 4646;
const ID = /^[a-z0-9][a-z0-9-]*$/;
const ID_RULE = "ids are lower-case words joined by hyphens";

const Meta = z.object({
  id: z.string().regex(ID, ID_RULE),
  name: z.string().min(1),
  object: z.string().min(1),
  family: z.string().min(1),
  notes: z.string().optional(),
});

const root = process.cwd();
const design = path.join(root, "design/creatures");
const paths = {
  style: path.join(design, "style.json"),
  src: path.join(design, "src"),
  out: path.join(design, "out"),
  gallery: path.join(design, "gallery"),
  published: path.join(root, "mobile/assets/models"),
};
const relative = (file) => path.relative(root, file).split(path.sep).join("/");
const builtGlb = (id) => path.join(paths.out, `${id}.glb`);

const idsIn = (dir, extension) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((file) => file.endsWith(extension))
        .map((file) => file.slice(0, -extension.length))
        .sort()
    : [];

/** A module's `export const sprites`: which clips its sprite sheet holds, in order. */
const Sprites = z.object({ clips: z.array(z.string()).min(1) }).optional();

/**
 * Imports `src/<id>.mjs`, checks its `meta`, `clips`, `motion` and `sprites` (if it exports them), and runs its build. `Math.random` is the kit's seeded generator for the whole time, top-level
 * module code included, so even modules that use it build the same bytes every time.
 */
async function runModule(id, style) {
  if (!ID.test(id)) throw new Error(ID_RULE);
  const file = path.join(paths.src, `${id}.mjs`);
  if (!existsSync(file)) throw new Error(`no module ${relative(file)}`);
  const kit = createKit(style, hashString(`${style.seed}:${id}`));
  const unseeded = Math.random;
  Math.random = kit.random;
  try {
    const source = await import(pathToFileURL(file).href);
    const meta = Meta.safeParse(source.meta);
    if (!meta.success) throw new Error(`${relative(file)}: export const meta is invalid: ${z.prettifyError(meta.error)}`);
    if (meta.data.id !== id) throw new Error(`${relative(file)}: meta.id is "${meta.data.id}", want "${id}" (the file name)`);
    if (typeof source.default !== "function") {
      throw new Error(`${relative(file)}: needs export default function build({ THREE, kit, style })`);
    }
    const clips = Clips.optional().safeParse(source.clips);
    if (!clips.success) throw new Error(`${relative(file)}: export const clips is invalid: ${z.prettifyError(clips.error)}`);
    const motion = Motion.safeParse(source.motion);
    if (!motion.success) throw new Error(`${relative(file)}: export const motion is invalid: ${z.prettifyError(motion.error)}`);
    const sprites = Sprites.safeParse(source.sprites);
    if (!sprites.success) throw new Error(`${relative(file)}: export const sprites is invalid: ${z.prettifyError(sprites.error)}`);
    const object = await source.default({ THREE, kit, style });
    if (!object?.isObject3D) throw new Error(`build() must return a THREE.Group, got ${typeof object}`);
    return { meta: meta.data, object, clips: clips.data ?? null, motion: motion.data, sprites: sprites.data, kit };
  } finally {
    Math.random = unseeded;
  }
}

function printTable(results) {
  const width = Math.max(2, ...results.map((r) => r.id.length));
  console.log(["id".padEnd(width), "triangles", "materials", "    KB", "height_m", "result"].join("  "));
  for (const r of results) {
    if (r.error) {
      console.log(`${r.id.padEnd(width)}  ERROR  ${r.error}`);
      continue;
    }
    console.log(
      [
        r.id.padEnd(width),
        String(r.triangles).padStart(9),
        String(r.materials).padStart(9),
        formatKb(r.kb).padStart(6),
        r.height.toFixed(3).padStart(8),
        r.pass ? "PASS" : "FAIL",
      ].join("  "),
    );
  }
  for (const r of results.filter((result) => !result.error && !result.pass)) {
    console.log(`\n${r.id} fails:`);
    for (const check of r.checks.filter((c) => !c.pass)) console.log(`  ${check.name}: ${check.message}`);
  }
}

async function inspectAll(style) {
  const results = [];
  for (const id of idsIn(paths.out, ".glb")) results.push(await inspectGlb(readFileSync(builtGlb(id)), id, style));
  return results;
}

/**
 * The clips a rigged creature's GLB carries: the library's idle, popout, happy and react for the parts it has, tuned
 * by its `motion`, with any of the four its module exports in their place. Other module clips are for sprites only.
 * Undefined for a creature without a rig.
 */
function glbClips({ object, clips, motion }) {
  const parts = rigParts(object);
  if (!isRigged(parts)) return undefined;
  const library = libraryClips(new Set(parts.map((part) => part.name)), motion);
  return Object.fromEntries(LIBRARY.map((name) => [name, clips?.[name] ?? library[name]]));
}

/**
 * The clips a creature's sprite sheet holds: for a rigged creature, the four its GLB carries in LIBRARY order, then its
 * module's other clips; for one without a rig, its module's clips. With `export const sprites = { clips }`, just those,
 * in that order. Null when there are none.
 */
function spriteClips(creature) {
  const all = { ...glbClips(creature), ...creature.clips };
  const names = creature.sprites?.clips ?? Object.keys(all);
  const missing = names.find((name) => !(name in all));
  if (missing) throw new Error(`export const sprites lists "${missing}", but the creature's clips are ${Object.keys(all).join(", ") || "none"}`);
  return names.length ? Object.fromEntries(names.map((name) => [name, all[name]])) : null;
}

/** The bake-time ink outline the style asks for, in the kit's own ink material (the face's), or undefined. */
const outlineOf = ({ outline }, kit) => (outline.enabled ? { thickness: outline.thickness, material: kit.mat(outline.color) } : undefined);

/** An error as one line, for the tables. */
const oneLine = (error) => error.message.split("\n").join(" ");

async function build(ids, style) {
  const wanted = ids.length ? ids : idsIn(paths.src, ".mjs");
  if (!wanted.length) throw new Error(`no creature modules in ${relative(paths.src)}`);
  mkdirSync(paths.out, { recursive: true });
  const results = [];
  for (const id of wanted) {
    try {
      const creature = await runModule(id, style);
      const { meta, object, kit } = creature;
      const glb = await toGlb(object, meta, { outline: outlineOf(style, kit), clips: glbClips(creature), unlit: style.material.unlit });
      writeFileSync(builtGlb(id), glb);
      const result = await inspectGlb(glb, id, style);
      if (result.model) {
        writeFileSync(path.join(paths.out, `${id}.png`), renderHero(result.model, style));
        writeFileSync(path.join(paths.out, `${id}-sheet.png`), renderSheet(result.model, style));
      }
      results.push(result);
    } catch (error) {
      results.push({ id, error: oneLine(error) });
    }
  }
  printTable(results);
  return results.every((r) => r.pass);
}

async function check(_ids, style) {
  const results = await inspectAll(style);
  if (!results.length) throw new Error(`no GLBs in ${relative(paths.out)}: run npm run creatures:build first`);
  printTable(results);
  const pass = results.every((r) => r.pass);
  const creatures = results.map((r) => ({
    id: r.id,
    pass: r.pass,
    meta: r.meta,
    triangles: r.triangles,
    outlineTriangles: r.outlineTriangles,
    materials: r.materials,
    kb: Number(formatKb(r.kb)),
    height: Number(r.height.toFixed(4)),
    checks: r.checks,
  }));
  const report = path.join(paths.out, "report.json");
  writeFileSync(report, `${JSON.stringify({ style: style.name, pass, creatures }, null, 2)}\n`);
  console.log(`\nwrote ${relative(report)}`);
  return pass;
}

async function gallery(_ids, style) {
  const results = await inspectAll(style);
  mkdirSync(paths.gallery, { recursive: true });
  const index = path.join(paths.gallery, "index.html");
  writeFileSync(index, galleryHtml(style, results));
  console.log(`wrote ${relative(index)} (${results.length} creatures)`);

  const port = Number(process.env.CREATURES_PORT ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`CREATURES_PORT must be a port number, got ${process.env.CREATURES_PORT}`);
  }
  let server;
  try {
    server = await serveGallery(paths, port);
  } catch (error) {
    if (error.code === "EADDRINUSE") throw new Error(`port ${port} is in use: set CREATURES_PORT to another one`);
    throw error;
  }
  console.log(`Gallery: http://127.0.0.1:${server.address().port}/gallery/index.html (Ctrl+C to stop)`);
  return true;
}

async function publish(ids, style) {
  const wanted = ids.length ? ids : idsIn(paths.out, ".glb");
  if (!wanted.length) throw new Error(`no GLBs in ${relative(paths.out)}: run npm run creatures:build first`);
  let ok = true;
  for (const id of wanted) {
    const source = builtGlb(id);
    if (!ID.test(id) || !existsSync(source)) {
      console.log(`skipped    ${id}: no ${relative(source)} (run npm run creatures:build -- ${id})`);
      ok = false;
      continue;
    }
    const glb = readFileSync(source);
    const result = await inspectGlb(glb, id, style);
    if (!result.pass) {
      const failed = result.checks.filter((c) => !c.pass).map((c) => `${c.name} (${c.message})`);
      console.log(`refused    ${id}: fails ${failed.join("; ")}`);
      ok = false;
      continue;
    }
    mkdirSync(paths.published, { recursive: true });
    const target = path.join(paths.published, `${id}.glb`);
    writeFileSync(target, glb);
    console.log(`published  ${id} → ${relative(target)}`);
  }
  return ok;
}

/**
 * `out/<id>-sprites.png` and `.json`: the sprite clips (see spriteClips) of each creature (all with clips or a rig,
 * with no ids) in `style.sprites`.
 */
async function sprites(ids, style) {
  const wanted = ids.length ? ids : idsIn(paths.src, ".mjs");
  if (!wanted.length) throw new Error(`no creature modules in ${relative(paths.src)}`);
  mkdirSync(paths.out, { recursive: true });
  const { directions, width, height } = style.sprites;
  let ok = true;
  for (const id of wanted) {
    try {
      const creature = await runModule(id, style);
      creature.clips = spriteClips(creature);
      if (!creature.clips) {
        console.log(`skipped  ${id}: no export const clips and no rig parts`);
        if (ids.length) ok = false;
        continue;
      }
      const { png, json } = await spriteSheet(creature, style);
      const sheet = path.join(paths.out, `${id}-sprites.png`);
      writeFileSync(sheet, png);
      writeFileSync(path.join(paths.out, `${id}-sprites.json`), json);
      const clips = Object.keys(creature.clips).length;
      console.log(`sprites  ${id}: ${clips} clip(s) × ${directions} directions at ${width}×${height} → ${relative(sheet)}`);
    } catch (error) {
      console.log(`error    ${id}: ${oneLine(error)}`);
      ok = false;
    }
  }
  return ok;
}

const COMMANDS = { build, check, gallery, publish, sprites };

const [command, ...ids] = process.argv.slice(2);
if (!Object.hasOwn(COMMANDS, command ?? "")) {
  console.error("usage: node tools/creatures/cli.mjs <build|check|gallery|publish|sprites> [ids…]");
  process.exit(2);
}
try {
  const ok = await COMMANDS[command](ids, loadStyle(paths.style));
  process.exitCode = ok ? 0 : 1;
} catch (error) {
  console.error(`creatures:${command}: ${error.message}`);
  process.exitCode = 1;
}
