import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";

// Every test runs the real npm script (`node tools/map/cli.mjs …`) the way `npm run` does, with a temporary project
// root as the working directory, so nothing touches the real design/ folder.
const REPO = fileURLToPath(new URL("../../", import.meta.url));
const SCRIPTS: Record<string, string> = JSON.parse(readFileSync(path.join(REPO, "package.json"), "utf8")).scripts;
const SLOW = 90_000;

// A placeholder map palette in the map-style.json format: muted ramps, each hue-shifted into its shade.
const MAP_STYLE = {
  name: "test map",
  seed: 7,
  ink: "#2a1f3d",
  ramps: {
    grass: { light: "#b3c77a", base: "#8aa35c", shade: "#4f7a5e" },
    water: { light: "#7fc0b8", base: "#3f8a8f", shade: "#2f557f" },
    cliff: { light: "#d9b98c", base: "#a8845f", shade: "#7a5a6b" },
    log: { light: "#c99a5f", base: "#94683f", shade: "#6b3f4f" },
    "water-foam": { light: "#f4ead0", base: "#e3d3a8", shade: "#c7a88f" },
    flower: { light: "#f2a6b8", base: "#d96f8f", shade: "#a3487f" },
  },
  render: { hexWidth: 80, pixelsPerMetre: 144 },
};

// Grass in three seeded variants: toned ground with soft patches, and one to three tufts and flowers.
const GRASS = `
export const meta = { id: "grass", name: "Grass", variants: 3 };
export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("grass");
  kit.texture(ground, "patches", { colour: "grass-light" });
  root.add(ground);
  for (const [x, z] of tile.spots(1 + Math.floor(kit.random() * 3))) {
    const tuft = kit.cone(0.02, 0.06, kit.random() < 0.5 ? "grass" : "flower", { segments: 5 });
    tuft.position.set(x, 0.03, z);
    root.add(kit.tone(tuft));
  }
  return root;
}
`;

// Water: one variant, a flat toned ground and nothing on it.
const WATER = `
export const meta = { id: "water", name: "Water", variants: 1 };
export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("water", { relief: 0 });
  kit.texture(ground, "patches", { colour: "water-light", density: 0.2 });
  root.add(ground);
  return root;
}
`;

// Grass with a path laid a little above its bumps, as the demo map's walk is (#16).
const LANE = `
export const meta = { id: "lane", name: "Lane", variants: 1 };
export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  root.add(tile.ground("grass"));
  root.add(tile.path([[-0.2, 0.05], [0, 0], [0.2, -0.05]], 0.05, { lift: 0.014, colour: "grass-light" }));
  return root;
}
`;

// Breaks AGENTS.md P3: a grime texture.
const DIRTY = `
export const meta = { id: "dirty", name: "Dirty", variants: 1 };
export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("grass");
  kit.texture(ground, "grime", { colour: "grass-shade" });
  root.add(ground);
  return root;
}
`;

// Two clumps of three blades each on a grass ground: each clump is one object, its blades share its ID (#241).
const COPSE = `
export const meta = { id: "copse", name: "Copse", variants: 1 };
export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  root.add(tile.ground("grass"));
  for (const x of [-0.12, 0.12]) {
    const clump = new THREE.Group();
    for (const dx of [-0.012, 0, 0.012]) {
      const blade = kit.cone(0.012, 0.08, "grass", { segments: 5 });
      blade.position.set(x + dx, 0.04, 0);
      clump.add(blade);
    }
    root.add(kit.tone(clump));
  }
  return root;
}
`;

// Three posts in a row from north (behind) to south (in front), added front first: their IDs go back to front (#241).
const POSTS = `
export const meta = { id: "posts", name: "Posts", variants: 1 };
export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  root.add(tile.ground("grass"));
  for (const z of [0.14, 0, -0.14]) {
    const post = kit.box(0.05, 0.05, 0.05, "log");
    post.position.set(0, 0.025, z);
    root.add(kit.tone(post));
  }
  return root;
}
`;

type Rect = { x: number; y: number; w: number; h: number };
type Atlas = {
  frame: [number, number];
  anchor: [number, number];
  sides: string[];
  tiles: Record<string, Rect[]>;
  edges: Record<string, Rect[]>;
};
type Image = { width: number; height: number; rgb: Uint8Array; alpha: Uint8Array };

const workspaces: string[] = [];
afterEach(() => {
  for (const dir of workspaces.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function workspace(tiles: Record<string, string>, style: object | null = MAP_STYLE): string {
  const root = mkdtempSync(path.join(tmpdir(), "map-"));
  workspaces.push(root);
  mkdirSync(path.join(root, "design/map/src"), { recursive: true });
  if (style) writeFileSync(path.join(root, "design/map/map-style.json"), JSON.stringify(style, null, 2));
  for (const [id, source] of Object.entries(tiles)) writeFileSync(path.join(root, `design/map/src/${id}.mjs`), source);
  return root;
}

function npmRun(cwd: string, script: string, ...args: string[]) {
  const command = SCRIPTS[script];
  if (!command) throw new Error(`package.json has no "${script}" script`);
  const [bin, entry, ...rest] = command.trim().split(/\s+/);
  if (bin !== "node") throw new Error(`"${script}" must be a node command, got: ${command}`);
  const result = spawnSync(process.execPath, [path.join(REPO, entry), ...rest, ...args], { cwd, encoding: "utf8", timeout: 80_000 });
  return { code: result.status, output: (result.stdout ?? "") + (result.stderr ?? "") };
}

const out = (root: string, file: string) => path.join(root, "design/map/out", file);

/** Decodes an 8-bit, non-interlaced RGB, palette or RGBA PNG into RGB and alpha bytes, undoing every row filter. */
function decodePng(bytes: Buffer): Image {
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  let [width, height, type] = [0, 0, 0];
  let palette: Uint8Array = new Uint8Array();
  const idat: Uint8Array[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const kind = bytes.toString("ascii", at + 4, at + 8);
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (kind === "IHDR") [width, height, type] = [data.readUInt32BE(0), data.readUInt32BE(4), data[9]];
    else if (kind === "PLTE") palette = data;
    else if (kind === "IDAT") idat.push(data);
    at += 12 + length;
  }
  const channels = ({ 2: 3, 3: 1, 6: 4 } as Record<number, number>)[type];
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const data = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? data[y * stride + x - channels] : 0;
      const up = y ? data[(y - 1) * stride + x] : 0;
      const corner = y && x >= channels ? data[(y - 1) * stride + x - channels] : 0;
      const p = left + up - corner;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      data[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + [0, left, up, (left + up) >> 1, paeth][filter]) & 255;
    }
  }
  const rgb = new Uint8Array(width * height * 3);
  const alpha = new Uint8Array(width * height).fill(255);
  for (let i = 0; i < width * height; i++) {
    for (let c = 0; c < 3; c++) rgb[i * 3 + c] = type === 3 ? palette[data[i] * 3 + c] : data[i * channels + c];
    if (channels === 4) alpha[i] = data[i * 4 + 3];
  }
  return { width, height, rgb, alpha };
}

function crop(image: Image, { x, y, w, h }: Rect): Image {
  const rgb = new Uint8Array(w * h * 3);
  const alpha = new Uint8Array(w * h);
  for (let row = 0; row < h; row++) {
    for (let column = 0; column < w; column++) {
      const from = (y + row) * image.width + x + column;
      rgb.set(image.rgb.subarray(from * 3, from * 3 + 3), (row * w + column) * 3);
      alpha[row * w + column] = image.alpha[from];
    }
  }
  return { width: w, height: h, rgb, alpha };
}

/** The opaque pixels of an image: their bounding box and their mean row. */
function opaque(image: Image) {
  let [left, right, top, bottom, rows, count] = [Infinity, -Infinity, Infinity, -Infinity, 0, 0];
  for (let i = 0; i < image.width * image.height; i++) {
    if (!image.alpha[i]) continue;
    const [x, y] = [i % image.width, Math.floor(i / image.width)];
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
    rows += y;
    count++;
  }
  return { left, right, top, bottom, count, row: rows / count };
}

const INK = [0x2a, 0x1f, 0x3d];
const inked = (image: Image) => {
  let n = 0;
  for (let i = 0; i < image.width * image.height; i++) {
    if (image.alpha[i] && [0, 1, 2].every((c) => image.rgb[i * 3 + c] === INK[c])) n++;
  }
  return n;
};
const same = (a: Image, b: Image) => Buffer.from(a.rgb).equals(Buffer.from(b.rgb)) && Buffer.from(a.alpha).equals(Buffer.from(b.alpha));

describe("map tile pipeline (#99)", () => {
  it(
    "map:tiles renders every tile type and seeded variant from design/map/src as a flat-top hex at the sprite camera and pixel density, with the ink outline, into tiles.png and tiles.json",
    () => {
      const root = workspace({ grass: GRASS, water: WATER });
      const run = npmRun(root, "map:tiles");
      expect(run.code, run.output).toBe(0);
      const png = readFileSync(out(root, "tiles.png"));
      const json = readFileSync(out(root, "tiles.json"));
      const atlas = decodePng(png);
      const meta: Atlas = JSON.parse(json.toString("utf8"));

      expect(meta.tiles.grass).toHaveLength(3);
      expect(meta.tiles.water).toHaveLength(1);
      const rects = [...Object.values(meta.tiles), ...Object.values(meta.edges)].flat();
      for (const { x, y, w, h } of rects) {
        expect([w, h]).toEqual(meta.frame);
        expect(x + w).toBeLessThanOrEqual(atlas.width);
        expect(y + h).toBeLessThanOrEqual(atlas.height);
      }
      expect(new Set(rects.map((r) => `${r.x},${r.y}`)).size).toBe(rects.length);

      // A flat-top hex as wide as render.hexWidth, foreshortened by the 35° top-down 3/4 camera, centred on the anchor.
      const water = crop(atlas, meta.tiles.water[0]);
      const box = opaque(water);
      expect(box.right - box.left + 1).toBeGreaterThanOrEqual(78);
      expect(box.right - box.left + 1).toBeLessThanOrEqual(88);
      const depth = 80 * (Math.sqrt(3) / 2) * Math.sin((35 * Math.PI) / 180);
      expect(box.bottom - box.top + 1).toBeGreaterThanOrEqual(depth - 4);
      expect(box.bottom - box.top + 1).toBeLessThanOrEqual(depth + 8);
      expect(Math.abs((box.left + box.right) / 2 - meta.anchor[0])).toBeLessThanOrEqual(2);
      expect(Math.abs((box.top + box.bottom) / 2 - meta.anchor[1])).toBeLessThanOrEqual(3);

      // Ink round the hex, more of it where the decor props stand, and the seeded variants differ.
      expect(inked(water)).toBeGreaterThan(40);
      const grass = meta.tiles.grass.map((rect) => crop(atlas, rect));
      for (const variant of grass) expect(inked(variant)).toBeGreaterThan(inked(water));
      expect(same(grass[0], grass[1]) || same(grass[1], grass[2])).toBe(false);

      npmRun(root, "map:tiles");
      expect(readFileSync(out(root, "tiles.png")).equals(png)).toBe(true);
      expect(readFileSync(out(root, "tiles.json")).equals(json)).toBe(true);
    },
    SLOW,
  );

  it(
    "edge pieces: a cliff and a log edge for each of the 6 hex sides, and shoreline pieces, each in the tile frame so the app can lay them over a tile",
    () => {
      const root = workspace({ grass: GRASS, water: WATER });
      const run = npmRun(root, "map:tiles");
      expect(run.code, run.output).toBe(0);
      const atlas = decodePng(readFileSync(out(root, "tiles.png")));
      const meta: Atlas = JSON.parse(readFileSync(out(root, "tiles.json"), "utf8"));

      expect(meta.sides).toEqual(["n", "ne", "se", "s", "sw", "nw"]);
      for (const style of ["cliff", "log", "shore"]) {
        const pieces = meta.edges[style].map((rect) => crop(atlas, rect));
        expect(pieces, style).toHaveLength(6);
        for (const piece of pieces) {
          expect(opaque(piece).count, style).toBeGreaterThan(0);
          expect(inked(piece), `${style} is inked`).toBeGreaterThan(0);
        }
        for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) expect(same(pieces[i], pieces[j]), `${style} ${i} ${j}`).toBe(false);
        // Each piece sits on its side: the south one in front of (below) the hex centre, the north one behind it.
        expect(opaque(pieces[3]).row, style).toBeGreaterThan(meta.anchor[1]);
        expect(opaque(pieces[0]).row, style).toBeLessThan(meta.anchor[1]);
      }
    },
    SLOW,
  );

  it(
    "the map palette is read from design/map/map-style.json, each ramp with light, base and shade, and tiles follow AGENTS.md P3",
    () => {
      const missing = workspace({ grass: GRASS }, null);
      const none = npmRun(missing, "map:tiles");
      expect(none.code).not.toBe(0);
      expect(none.output).toContain("map-style.json");

      const partial = { light: MAP_STYLE.ramps.grass.light, base: MAP_STYLE.ramps.grass.base };
      const broken = workspace({ grass: GRASS }, { ...MAP_STYLE, ramps: { ...MAP_STYLE.ramps, grass: partial } });
      const bad = npmRun(broken, "map:tiles");
      expect(bad.code).not.toBe(0);
      expect(bad.output).toMatch(/grass/);
      expect(bad.output).toMatch(/shade/);

      const dirty = workspace({ dirty: DIRTY });
      const grimy = npmRun(dirty, "map:tiles");
      expect(grimy.code).not.toBe(0);
      expect(grimy.output).toContain("grime");

      const good = workspace({ grass: GRASS });
      const fine = npmRun(good, "map:tiles");
      expect(fine.code, fine.output).toBe(0);
    },
    SLOW,
  );

  it(
    "map:preview renders a 7×7 sample board of mixed terrain, with height edges and shorelines, to design/map/out/preview.png, the same bytes every time",
    () => {
      const root = workspace({ grass: GRASS, water: WATER });
      const run = npmRun(root, "map:preview");
      expect(run.code, run.output).toBe(0);
      const png = readFileSync(out(root, "preview.png"));
      const board = JSON.parse(readFileSync(out(root, "preview.json"), "utf8")) as {
        hexes: { q: number; r: number; tile: string; height: number }[];
        edges: { q: number; r: number; side: string; piece: string }[];
      };
      expect(board.hexes).toHaveLength(49);
      expect(new Set(board.hexes.map((hex) => hex.tile))).toEqual(new Set(["grass", "water"]));
      expect(new Set(board.hexes.map((hex) => hex.height)).size).toBeGreaterThan(1);
      expect(new Set(board.edges.map((edge) => edge.piece.split("-")[0]))).toEqual(new Set(["cliff", "shore", "bank"]));

      const image = decodePng(png);
      expect(image.width).toBeGreaterThanOrEqual(7 * 60);
      expect(image.height).toBeGreaterThanOrEqual(7 * 35);
      const colours = new Set(Array.from({ length: image.width * image.height }, (_, i) => image.rgb.subarray(i * 3, i * 3 + 3).join(",")));
      expect(colours.size).toBeGreaterThan(8);

      const again = workspace({ grass: GRASS, water: WATER });
      npmRun(again, "map:preview");
      expect(existsSync(out(again, "preview.png"))).toBe(true);
      expect(readFileSync(out(again, "preview.png")).equals(png)).toBe(true);
    },
    SLOW,
  );

  it(
    "a ground layer's dashed border stays on the hex's outline: no ink marks inside the hex, even along a path laid on the ground (#16)",
    () => {
      const root = workspace({ lane: LANE });
      const run = npmRun(root, "map:tiles");
      expect(run.code, run.output).toBe(0);
      const atlas = decodePng(readFileSync(out(root, "tiles.png")));
      const meta: Atlas & { hex: { width: number }; board: { row: number }; layers: { ground: Record<string, Rect[]> } } = JSON.parse(
        readFileSync(out(root, "tiles.json"), "utf8"),
      );
      const ground = crop(atlas, meta.layers.ground.lane[0]);
      const radius = meta.hex.width / 2;
      const squash = meta.board.row / (Math.sqrt(3) * radius);
      const normals = Array.from({ length: 6 }, (_, k) => [Math.sin((k * Math.PI) / 3), -Math.cos((k * Math.PI) / 3)]);
      let [inside, border] = [0, 0];
      for (let i = 0; i < ground.width * ground.height; i++) {
        if (!ground.alpha[i] || ![0, 1, 2].every((c) => ground.rgb[i * 3 + c] === INK[c])) continue;
        const [u, v] = [(i % ground.width) + 0.5 - meta.anchor[0], (Math.floor(i / ground.width) + 0.5 - meta.anchor[1]) / squash];
        const depth = Math.min(...normals.map(([nx, nz]) => ((radius * Math.sqrt(3)) / 2 - (u * nx + v * nz)) / Math.hypot(nx, nz / squash)));
        if (depth > 2) inside++;
        else border++;
      }
      expect(inside).toBe(0);
      expect(border).toBeGreaterThan(40);
    },
    SLOW,
  );
});

describe("object-ID atlas (#241)", () => {
  it(
    "map:tiles writes tiles-ids.png beside a smooth tiles.png, in the same layout: each object one flat 24-bit ID with no antialiasing, the ground 0, every object its own ID, and a clump's blades sharing it",
    () => {
      const smooth = { ...MAP_STYLE, render: { ...MAP_STYLE.render, smooth: true } };
      const root = workspace({ copse: COPSE, grass: GRASS, water: WATER }, smooth);
      const run = npmRun(root, "map:tiles");
      expect(run.code, run.output).toBe(0);
      expect(existsSync(out(root, "tiles-ids.png"))).toBe(true);
      const atlas = decodePng(readFileSync(out(root, "tiles.png")));
      const ids = decodePng(readFileSync(out(root, "tiles-ids.png")));
      const meta: Atlas & { layers: { ground: Record<string, Rect[]>; props: Record<string, Rect[]> } } = JSON.parse(
        readFileSync(out(root, "tiles.json"), "utf8"),
      );
      expect([ids.width, ids.height]).toEqual([atlas.width, atlas.height]);
      expect(ids.alpha.every((a) => a === 0 || a === 255)).toBe(true);

      /** The IDs in `rect` of the ID atlas, by pixel (-1 where clear), and the set of them. */
      const idsIn = (rect: Rect) => {
        const frame = crop(ids, rect);
        const each = Array.from({ length: frame.width * frame.height }, (_, i) =>
          frame.alpha[i] ? (frame.rgb[i * 3] << 16) | (frame.rgb[i * 3 + 1] << 8) | frame.rgb[i * 3 + 2] : -1,
        );
        return { each, found: new Set(each.filter((id) => id >= 0)) };
      };

      // The ground is 0; the two clumps are two IDs, neither 0, their blades sharing them; the whole tile is both.
      expect([...idsIn(meta.layers.ground.copse[0]).found]).toEqual([0]);
      const clumps = idsIn(meta.layers.props.copse[0]);
      expect(clumps.found.size).toBe(2);
      expect(clumps.found.has(0)).toBe(false);
      expect(idsIn(meta.tiles.copse[0]).found).toEqual(new Set([0, ...clumps.found]));

      // Same layout: a props frame's ID covers exactly the pixels its colour frame covers at least half.
      const colour = crop(atlas, meta.layers.props.copse[0]);
      clumps.each.forEach((id, i) => expect(id >= 0, `pixel ${i}`).toBe(colour.alpha[i] >= 128));

      // Every object in the atlas has its own ID: no two props frames share one.
      const seen = new Map<number, string>();
      for (const [tile, rects] of Object.entries(meta.layers.props)) {
        rects.forEach((rect, variant) => {
          for (const id of idsIn(rect).found) {
            expect(seen.get(id), `${tile} ${variant} reuses ${id}`).toBeUndefined();
            seen.set(id, `${tile}:${variant}`);
          }
        });
      }
      expect(seen.size).toBeGreaterThanOrEqual(2 + 3);
    },
    SLOW,
  );

  it(
    "a tile's objects take IDs in draw order, back to front, so the post-process inks the one in front",
    () => {
      const smooth = { ...MAP_STYLE, render: { ...MAP_STYLE.render, smooth: true } };
      const root = workspace({ posts: POSTS }, smooth);
      const run = npmRun(root, "map:tiles");
      expect(run.code, run.output).toBe(0);
      const ids = decodePng(readFileSync(out(root, "tiles-ids.png")));
      const meta: Atlas & { layers: { props: Record<string, Rect[]> } } = JSON.parse(readFileSync(out(root, "tiles.json"), "utf8"));
      const frame = crop(ids, meta.layers.props.posts[0]);
      const rows = new Map<number, number[]>();
      for (let i = 0; i < frame.width * frame.height; i++) {
        if (!frame.alpha[i]) continue;
        const id = (frame.rgb[i * 3] << 16) | (frame.rgb[i * 3 + 1] << 8) | frame.rgb[i * 3 + 2];
        rows.set(id, [...(rows.get(id) ?? []), Math.floor(i / frame.width)]);
      }
      expect(rows.size).toBe(3);
      // By ID, the posts' mean rows run down the screen: north (behind) first.
      const meanRows = [...rows].sort(([a], [b]) => a - b).map(([, ys]) => ys.reduce((sum, y) => sum + y, 0) / ys.length);
      expect(meanRows).toEqual([...meanRows].sort((a, b) => a - b));
    },
    SLOW,
  );
});
