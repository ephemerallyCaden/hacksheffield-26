/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import catalogue from "../../catalogue/locals.v1.json";

const ASSETS_DIR = path.join(import.meta.dirname, "..", "assets");
const MODELS_DIR = path.join(ASSETS_DIR, "models");
const FALLBACK = "family-fallback";

const entries = catalogue as readonly { id: string; model: string; sprite: string }[];
const withOwnModel = entries.filter((entry) => entry.model !== FALLBACK);
// The placeholder families with no art yet. #226 (PR #243) rewrote them and briefed each under "Later creatures"
// in design/creatures/input/creatures.md. Remove a sprite here when its PNG lands.
const AWAITING_ART = new Set([
  "buildings",
  "heritage-building",
  "statue-monument",
  "signposts",
  "plaque",
  "street-art-mural",
  "public-sculpture-mosaic",
  "ornate-door-window",
  "independent-shopfront",
  "tree",
  "wildlife",
  "water",
  "bridge",
  "industrial-relic",
  "old-transport",
  "viewpoint",
  "hidden-path",
]);
const glbIds = readdirSync(MODELS_DIR)
  .filter((name) => name.endsWith(".glb"))
  .map((name) => path.basename(name, ".glb"));

// Metro bundles a required `.glb` as an asset; Vitest runs models.ts with Node's require, which would parse
// the file as JavaScript. This loader resolves it to its path instead, so a require of a missing file still fails.
const nodeRequire = createRequire(import.meta.url);
nodeRequire.extensions[".glb"] = (module, filename) => {
  module.exports = filename;
};
afterAll(() => {
  delete nodeRequire.extensions[".glb"];
});
const { hasHappy, modelSource } = await import("./models");

describe("bundled creature models (#37)", () => {
  it("resolves every catalogue model id other than family-fallback to its GLB, and returns undefined for family-fallback and an unknown id", () => {
    expect(withOwnModel.length).toBeGreaterThan(0);
    for (const { id, model } of withOwnModel) {
      const file = path.join(MODELS_DIR, `${model}.glb`);
      expect(existsSync(file), `${id}: mobile/assets/models/${model}.glb`).toBe(true);
      expect(modelSource(model), `${id}: modelSource("${model}")`).toBe(file);
    }
    expect(modelSource(FALLBACK)).toBeUndefined();
    expect(modelSource("no-such-model")).toBeUndefined();
  });

  it("maps exactly the GLBs in mobile/assets/models, each to its own file", () => {
    expect(glbIds.length).toBeGreaterThan(0);
    for (const id of glbIds) {
      expect(modelSource(id), `models.ts has no entry for ${id}.glb`).toBe(path.join(MODELS_DIR, `${id}.glb`));
    }
  });

  it("has a card sprite PNG under mobile/assets/sprites for every catalogue entry, except the placeholder families in AWAITING_ART, none of which has one yet", () => {
    expect(entries.map((entry) => entry.sprite), "AWAITING_ART names only catalogue sprites").toEqual(
      expect.arrayContaining([...AWAITING_ART]),
    );
    for (const { id, sprite } of entries) {
      const exists = existsSync(path.join(ASSETS_DIR, "sprites", `${sprite}.png`));
      if (AWAITING_ART.has(sprite)) expect(exists, `${id}: ${sprite}.png has landed; remove it from AWAITING_ART`).toBe(false);
      else expect(exists, `${id}: mobile/assets/sprites/${sprite}.png`).toBe(true);
    }
  });
});

/** The clip names in a GLB, from its glTF JSON chunk (the first, after the 12-byte header and the chunk's own 8). */
function clipNames(file: string): string[] {
  const glb = readFileSync(file);
  const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8")) as { animations?: { name?: string }[] };
  return (gltf.animations ?? []).map((animation) => animation.name ?? "");
}

describe("the clips AR plays on a bundled model (#496)", () => {
  it("knows which bundled GLBs have the happy clip AR plays at random, and the idle it returns to", () => {
    for (const id of glbIds) {
      const clips = clipNames(path.join(MODELS_DIR, `${id}.glb`));
      expect(hasHappy(modelSource(id)!), `${id}.glb has ${clips.join(", ") || "no clips"}`).toBe(clips.includes("happy") && clips.includes("idle"));
    }
  });
});
