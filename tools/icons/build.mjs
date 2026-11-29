#!/usr/bin/env node
// Builds the app's family badge icons and card sprites from the catalogue (#38), the shop's placeholder cosmetic
// sprites (#237) and item icons (#440), and the leaderboard's avatars (#439). Deterministic: no randomness.
//
//   node tools/icons/build.mjs            icons, the contact sheet, the card sprites, the cosmetics and their item
//                                         icons, and the avatars
//   node tools/icons/build.mjs icons      32 px icons → mobile/assets/icons/, plus mobile/assets/icons/_contact.png
//   node tools/icons/build.mjs cards      card sprites and their index → mobile/assets/sprites/
//   node tools/icons/build.mjs cosmetics  cosmetic sprites and their index → mobile/assets/sprites/cosmetics/
//   node tools/icons/build.mjs items      the shop's item icons and their index → mobile/assets/icons/cosmetics/
//   node tools/icons/build.mjs avatars    the avatars' atlas and its layout → mobile/assets/sprites/avatars/
//
// Card sprites need the GLBs from `npm run creatures:build` first. The avatars are cropped from the player sheet and
// the cosmetic sprites, so rebuild them after either changes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { encodeRgbaPng, hexBytes } from "../creatures/png.mjs";
import { loadStyle } from "../creatures/style.mjs";
import { loadMapStyle } from "../map/style.mjs";
import { avatarArt } from "./avatars.mjs";
import { cardSprite, opaqueBounds } from "./cards.mjs";
import { ANCHOR, COSMETICS, drawCosmetic } from "./cosmetics.mjs";
import { DESIGNS } from "./designs.mjs";
import { cosmeticPalette, itemIconPng } from "./items.mjs";
import { lonePixels } from "./pixels.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const paths = {
  catalogue: path.join(root, "catalogue/locals.v1.json"),
  economy: path.join(root, "catalogue/economy.v1.json"),
  style: path.join(root, "design/creatures/style.json"),
  mapStyle: path.join(root, "design/map/map-style.json"),
  player: path.join(root, "mobile/assets/sprites/player-sprites.json"),
  out: path.join(root, "design/creatures/out"),
  assets: path.join(root, "mobile/assets"),
};
const rel = (file) => path.relative(root, file);

/** Badge designs shipped for catalogue families, in catalogue order. */
function iconTargets(catalogue) {
  return catalogue
    .filter((entry) => entry.kind === "family")
    .map(({ family }) => `${family}-badge`)
    .filter((id) => Object.hasOwn(DESIGNS, id))
    .map((id) => ({ id, icon: `icons/${id}.png` }));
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
  const rows = iconTargets(catalogue).map((target) => {
    const rgba = DESIGNS[target.id](style.palette).render();
    const file = path.join(paths.assets, target.icon);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, encodeRgbaPng(size, size, rgba));
    const lone = lonePixels(rgba, size, style.palette.ink);
    console.log(`${rel(file).padEnd(48)} ${lone.length ? `WARN lone pixels at ${lone.join(" ")}` : "ok"}`);
    return [{ ...target, rgba }];
  });
  const sheet = path.join(paths.assets, "icons/_contact.png");
  writeFileSync(sheet, contactSheet(rows, size));
  console.log(`${rel(sheet)}: ${rows.flat().length} icons at ${CELL}×`);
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

/** Each shop cosmetic's sprite, on the player's idle frame, and their index with each sprite's box for the shop. */
function buildCosmetics(economy, style) {
  const player = JSON.parse(readFileSync(paths.player, "utf8"));
  const [size, height] = player.size;
  if (size !== height) throw new Error(`${rel(paths.player)}: cosmetics need a square frame, not ${size}×${height}`);
  // The creature palette plus the map's, every map colour named `map-<colour>` ("map-town-roof-shade").
  const mapPalette = Object.entries(loadMapStyle(paths.mapStyle).kitStyle.palette).map(([name, colour]) => [`map-${name}`, colour]);
  const palette = { ...style.palette, ...Object.fromEntries(mapPalette) };
  const dir = path.join(paths.assets, "sprites/cosmetics");
  mkdirSync(dir, { recursive: true });
  const missing = [];
  const entries = [];
  for (const { id, sprite } of economy.cosmetics) {
    if (!Object.hasOwn(COSMETICS, sprite)) {
      missing.push(`sprites/cosmetics/${sprite}.png (no design for it in tools/icons/cosmetics.mjs)`);
      continue;
    }
    const rgba = drawCosmetic(palette, COSMETICS[sprite], { size, supersample: style.sprites.supersample });
    const file = path.join(dir, `${sprite}.png`);
    writeFileSync(file, encodeRgbaPng(size, size, rgba));
    const { x0, y0, x1, y1 } = opaqueBounds(rgba, size, size);
    console.log(`${rel(file)}  (cosmetic ${id}, ${x1 - x0}×${y1 - y0} at ${x0},${y0})`);
    const box = `{ x: ${x0}, y: ${y0}, width: ${x1 - x0}, height: ${y1 - y0} }`;
    entries.push(`  ${JSON.stringify(sprite)}: { source: require(${JSON.stringify(`./${sprite}.png`)}), box: ${box} },`);
  }
  const index = [
    "// Generated by node tools/icons/build.mjs cosmetics.",
    'import type { ImageSourcePropType } from "react-native";',
    "",
    "/** A cosmetic's sprite, drawn on the player's idle frame (its size and anchor), and the box the cosmetic fills in it. */",
    "type CosmeticSprite = { source: ImageSourcePropType; box: { x: number; y: number; width: number; height: number } };",
    "",
    "/** The side of the player sprite's square frame, in px, which every cosmetic sprite shares. */",
    `export const COSMETIC_FRAME = ${size};`,
    "",
    "/** The pixel of every cosmetic sprite that stands on the player's point (the idle frame's anchor, before packing). */",
    `export const COSMETIC_ANCHOR = [${ANCHOR.join(", ")}];`,
    "",
    "export const cosmeticSprites: Partial<Record<string, CosmeticSprite>> = {",
    ...entries,
    "};",
    "",
  ].join("\n");
  writeFileSync(path.join(dir, "index.ts"), index);
  return missing;
}

/** Each shop cosmetic's item icon, the cosmetic by itself framed for the shop row (#440), and their index. */
function buildItems(economy, style) {
  const [frame] = JSON.parse(readFileSync(paths.player, "utf8")).size;
  const palette = cosmeticPalette(style, loadMapStyle(paths.mapStyle));
  const dir = path.join(paths.assets, "icons/cosmetics");
  mkdirSync(dir, { recursive: true });
  const missing = [];
  const entries = [];
  for (const { id, sprite } of economy.cosmetics) {
    if (!Object.hasOwn(COSMETICS, sprite)) {
      missing.push(`icons/cosmetics/${sprite}.png (no design for it in tools/icons/cosmetics.mjs)`);
      continue;
    }
    const file = path.join(dir, `${sprite}.png`);
    writeFileSync(file, itemIconPng(palette, COSMETICS[sprite], { frame, supersample: style.sprites.supersample }));
    console.log(`${rel(file)}  (cosmetic ${id})`);
    entries.push(`  ${JSON.stringify(sprite)}: require(${JSON.stringify(`./${sprite}.png`)}),`);
  }
  const index = [
    "// Generated by node tools/icons/build.mjs items.",
    'import type { ImageSourcePropType } from "react-native";',
    "",
    "/** Each cosmetic's item icon for its shop row, by sprite: the cosmetic by itself, 56 dp square at 3 px a dp. */",
    "export const cosmeticIcons: Partial<Record<string, ImageSourcePropType>> = {",
    ...entries,
    "};",
    "",
  ].join("\n");
  writeFileSync(path.join(dir, "index.ts"), index);
  return missing;
}

/** The avatars' atlas and layout (#439), from the player sheet and the cosmetic sprites as they stand. */
function buildAvatars() {
  const { png, json, missing } = avatarArt(root);
  const dir = path.join(paths.assets, "sprites/avatars");
  mkdirSync(dir, { recursive: true });
  for (const [name, bytes] of [["avatars.png", png], ["avatars.json", json]]) {
    writeFileSync(path.join(dir, name), bytes);
    console.log(rel(path.join(dir, name)));
  }
  return missing;
}

const TARGETS = ["icons", "cards", "cosmetics", "items", "avatars"];
const what = process.argv[2] ?? "all";
if (what !== "all" && !TARGETS.includes(what)) {
  console.error(`usage: node tools/icons/build.mjs [${TARGETS.join("|")}]`);
  process.exit(2);
}
const builds = (target) => what === "all" || what === target;
const catalogue = JSON.parse(readFileSync(paths.catalogue, "utf8"));
const style = loadStyle(paths.style);
const missing = [];
if (builds("icons")) buildIcons(catalogue, style);
if (builds("cards")) missing.push(...(await buildCards(catalogue, style)));
if (builds("cosmetics")) missing.push(...buildCosmetics(JSON.parse(readFileSync(paths.economy, "utf8")), style));
if (builds("items")) missing.push(...buildItems(JSON.parse(readFileSync(paths.economy, "utf8")), style));
if (builds("avatars")) missing.push(...buildAvatars());
for (const line of missing) console.error(`MISSING ${line}`);
process.exit(missing.length ? 1 : 0);
