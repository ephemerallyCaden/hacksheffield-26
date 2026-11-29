#!/usr/bin/env node
// Builds the app's loot icons, family badges and card sprites from the catalogue (#38). Deterministic: no randomness.
//
//   node tools/icons/build.mjs          icons, the contact sheet and the card sprites
//   node tools/icons/build.mjs icons    32 px icons → mobile/assets/icons/, plus mobile/assets/icons/_contact.png
//   node tools/icons/build.mjs cards    card sprites and their index → mobile/assets/sprites/
//
// Card sprites need the GLBs from `npm run creatures:build` first.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { encodeRgbaPng, hexBytes } from "../creatures/png.mjs";
import { loadStyle } from "../creatures/style.mjs";
import { cardSprite } from "./cards.mjs";
import { DESIGNS } from "./designs.mjs";
import { lonePixels } from "./pixels.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const paths = {
  catalogue: path.join(root, "catalogue/locals.v1.json"),
  style: path.join(root, "design/creatures/style.json"),
  out: path.join(root, "design/creatures/out"),
  assets: path.join(root, "mobile/assets"),
};
const rel = (file) => path.relative(root, file);

/** Every icon the catalogue needs, per family: its badge (named as src/server/loot.ts names it). */
function iconTargets(catalogue) {
  return catalogue
    .filter((entry) => entry.kind === "family")
    .map((family) => [{ id: `${family.family}-badge`, icon: `icons/${family.family}-badge.png` }]);
}

const CELL = 4; // contact-sheet scale
const BACKGROUNDS = ["#dfe8d8", "#2a2f72"];

/** Each family on a row (its badge) at 4×, on a light and a dark ground, then all of them at 1×. */
function contactSheet(rows, size) {
  const cell = size * CELL + 8;
  const perRow = Math.max(...rows.map((r) => r.length));
  const width = cell * perRow * BACKGROUNDS.length;
  const height = cell * rows.length + size + 8;
  const sheet = new Uint8Array(width * height * 4);
  const blit = (rgba, x0, y0, scale) => {
    for (let y = 0; y < size * scale; y++) {
      for (let x = 0; x < size * scale; x++) {
        const from = (Math.floor(y / scale) * size + Math.floor(x / scale)) * 4;
        if (rgba[from + 3]) sheet.set(rgba.subarray(from, from + 4), ((y0 + y) * width + x0 + x) * 4);
      }
    }
  };
  const ground = (x0, y0, w, h, hexColour) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) sheet.set([...hexBytes(hexColour), 255], (y * width + x) * 4);
  };
  BACKGROUNDS.forEach((bg, half) => {
    ground(half * cell * perRow, 0, cell * perRow, height, bg);
    rows.forEach((row, r) => row.forEach(({ rgba }, i) => blit(rgba, half * cell * perRow + i * cell + 4, r * cell + 4, CELL)));
    rows.flat().forEach(({ rgba }, i) => blit(rgba, half * cell * perRow + 4 + i * (size + 4), cell * rows.length + 4, 1));
  });
  return encodeRgbaPng(width, height, sheet);
}

function buildIcons(catalogue, style) {
  const size = 32;
  const missing = [];
  const rows = iconTargets(catalogue).map((family) =>
    family.flatMap((target) => {
      const design = DESIGNS[target.id];
      if (!design) {
        missing.push(`${target.icon} (no design named ${target.id} in tools/icons/designs.mjs)`);
        return [];
      }
      const rgba = design(style.palette).render();
      const file = path.join(paths.assets, target.icon);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, encodeRgbaPng(size, size, rgba));
      const lone = lonePixels(rgba, size, style.palette.ink);
      console.log(`${rel(file).padEnd(48)} ${lone.length ? `WARN lone pixels at ${lone.join(" ")}` : "ok"}`);
      return [{ ...target, rgba }];
    }),
  );
  const sheet = path.join(paths.assets, "icons/_contact.png");
  writeFileSync(sheet, contactSheet(rows, size));
  console.log(`${rel(sheet)}: ${rows.flat().length} icons at ${CELL}×`);
  return missing;
}

async function buildCards(catalogue, style) {
  const missing = [];
  const spritesDir = path.join(paths.assets, "sprites");
  mkdirSync(spritesDir, { recursive: true });
  for (const entry of catalogue) {
    const glb = path.join(paths.out, `${entry.sprite}.glb`);
    if (!existsSync(glb)) {
      missing.push(`sprites/${entry.sprite}.png (no ${rel(glb)}; run npm run creatures:build -- ${entry.sprite})`);
      continue;
    }
    const file = path.join(spritesDir, `${entry.sprite}.png`);
    writeFileSync(file, await cardSprite(readFileSync(glb), style));
    console.log(`${rel(file)}  (${entry.kind} ${entry.id})`);
  }

  // Metro needs literal require paths. Include shipped PNGs even when their source GLBs haven't been built locally.
  const entries = [...new Set(catalogue.map(({ sprite }) => sprite))]
    .filter((sprite) => existsSync(path.join(spritesDir, `${sprite}.png`)))
    .map((sprite) => `  ${JSON.stringify(sprite)}: require(${JSON.stringify(`./${sprite}.png`)}),`);
  const index = [
    "// Generated by node tools/icons/build.mjs cards.",
    'import type { ImageSourcePropType } from "react-native";',
    "",
    "export const cardSprites: Partial<Record<string, ImageSourcePropType>> = {",
    ...entries,
    "};",
    "",
  ].join("\n");
  writeFileSync(path.join(spritesDir, "index.ts"), index);
  return missing;
}

const what = process.argv[2] ?? "all";
if (!["all", "icons", "cards"].includes(what)) {
  console.error("usage: node tools/icons/build.mjs [icons|cards]");
  process.exit(2);
}
const catalogue = JSON.parse(readFileSync(paths.catalogue, "utf8"));
const style = loadStyle(paths.style);
const missing = [
  ...(what === "cards" ? [] : buildIcons(catalogue, style)),
  ...(what === "icons" ? [] : await buildCards(catalogue, style)),
];
for (const line of missing) console.error(`MISSING ${line}`);
process.exit(missing.length ? 1 : 0);
