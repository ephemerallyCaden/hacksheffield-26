import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { idColour } from "../../mobile/src/render/post";

// Runs the real npm script (`npm run post:preview -- <in.png> <out.png> …`) the way `npm run` does, on tiny synthetic
// images: the app's SkSL, through CanvasKit.
const REPO = fileURLToPath(new URL("../../", import.meta.url));
const SCRIPTS: Record<string, string> = JSON.parse(readFileSync(path.join(REPO, "package.json"), "utf8")).scripts;
const INK = [0x2a, 0x1f, 0x3d]; // design/map/map-style.json → ink

type Image = { width: number; height: number; rgba: Uint8Array };

function npmRun(script: string, ...args: string[]) {
  const command = SCRIPTS[script];
  if (!command) throw new Error(`package.json has no "${script}" script`);
  const [bin, ...rest] = command.trim().split(/\s+/);
  if (bin !== "node") throw new Error(`"${script}" must be a node command, got: ${command}`);
  const argv = rest.map((arg) => (arg.endsWith(".mjs") ? path.join(REPO, arg) : arg));
  const result = spawnSync(process.execPath, [...argv, ...args], { cwd: REPO, encoding: "utf8", timeout: 60_000 });
  return { code: result.status, output: (result.stdout ?? "") + (result.stderr ?? "") };
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** An 8-bit RGBA PNG, every row unfiltered. */
function encodePng({ width, height, rgba }: Image): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

/** Decodes an 8-bit, non-interlaced RGB or RGBA PNG to RGBA, undoing every row filter. */
function decodePng(bytes: Buffer): Image {
  let [width, height, type] = [0, 0, 0];
  const idat: Buffer[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const kind = bytes.toString("ascii", at + 4, at + 8);
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (kind === "IHDR") [width, height, type] = [data.readUInt32BE(0), data.readUInt32BE(4), data[9]];
    else if (kind === "IDAT") idat.push(data);
    at += 12 + length;
  }
  const channels = type === 6 ? 4 : 3;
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
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    for (let c = 0; c < channels; c++) rgba[i * 4 + c] = data[i * channels + c];
    if (channels === 3) rgba[i * 4 + 3] = 255;
  }
  return { width, height, rgba };
}

// 30 × 30 pixels at 3 pixels an art pixel: a 10 × 10 grid of blocks. The square covers pixels 7 to 22, off the
// block grid, so pixelating it moves its edges; inside it, a subtle tonal step at x = 15 (a light and a shade facet
// of one object, about 0.04 apart in RGB).
const SIZE = 30;
const PIXEL = 3;
const BLOCKS = SIZE / PIXEL;
const [SQUARE_FROM, SQUARE_TO, STEP_AT] = [7, 23, 15];
const FACETS = [
  [0x6b, 0x81, 0x36],
  [0x73, 0x88, 0x3a],
];
const GROUND = [0xef, 0xe6, 0xcf];

const inSquare = (x: number, y: number) => x >= SQUARE_FROM && x < SQUARE_TO && y >= SQUARE_FROM && y < SQUARE_TO;

/** The square on `ground`, its left of `STEP_AT` in `facets[0]` and its right in `facets[1]`. */
function scene(ground: number[] | null, facets = FACETS): Image {
  const rgba = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const colour = inSquare(x, y) ? facets[x < STEP_AT ? 0 : 1] : ground;
      if (colour) rgba.set([...colour, 255], (y * SIZE + x) * 4);
    }
  }
  return { width: SIZE, height: SIZE, rgba };
}

/** The ID layer for the square: object `left` left of `STEP_AT` and `right` right of it, the ground 0 (see-through). */
function idLayer(left: number, right: number): Image {
  const rgba = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) if (inSquare(x, y)) rgba.set([...idColour(x < STEP_AT ? left : right), 255], (y * SIZE + x) * 4);
  }
  return { width: SIZE, height: SIZE, rgba };
}

// A tonal step the colour fallback inks (about 0.66 apart in RGB), and the square in one colour.
const STRONG = [FACETS[0], [0xd8, 0xe0, 0x8a]];
const SAME = [FACETS[0], FACETS[0]];

const pixelAt = (image: Image, x: number, y: number) => Array.from(image.rgba.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4));
const block = (image: Image, bx: number, by: number) => pixelAt(image, bx * PIXEL + 1, by * PIXEL + 1);
const isInk = (image: Image, bx: number, by: number) => {
  const [r, g, b, a] = block(image, bx, by);
  return a === 255 && [r, g, b].every((value, c) => Math.abs(value - INK[c]) <= 1);
};

// The square's blocks after pixelating: those whose centre pixel (3k + 1) falls inside it, 2 to 7.
const [FIRST, LAST] = [Math.ceil((SQUARE_FROM - 1) / PIXEL), Math.floor((SQUARE_TO - 2) / PIXEL)];

// The square's blocks either side of `STEP_AT`.
const [STEP_LEFT, STEP_RIGHT] = [Math.ceil((STEP_AT - 1) / PIXEL) - 1, Math.ceil((STEP_AT - 1) / PIXEL)];

const outputs: Record<string, Image> = {};
const withIds: Record<string, Image> = {};
let strongWithoutIds: Image;
let dir = "";

/** `image`, with its ID layer if given, through `npm run post:preview` at 3 pixels an art pixel. */
function postProcess(name: string, image: Image, ids?: Image): Image {
  const [input, output, idsInput] = [path.join(dir, `${name}.png`), path.join(dir, `${name}-post.png`), path.join(dir, `${name}-ids.png`)];
  writeFileSync(input, encodePng(image));
  if (ids) writeFileSync(idsInput, encodePng(ids));
  const run = npmRun("post:preview", input, output, "--pixel", String(PIXEL), ...(ids ? ["--ids", idsInput] : []));
  expect(run.code, run.output).toBe(0);
  return decodePng(readFileSync(output));
}

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "post-"));
  for (const [name, ground] of [
    ["transparent", null],
    ["ground", GROUND],
  ] as const) {
    const [input, output] = [path.join(dir, `${name}.png`), path.join(dir, `${name}-post.png`)];
    writeFileSync(input, encodePng(scene(ground)));
    const run = npmRun("post:preview", input, output, "--pixel", String(PIXEL));
    expect(run.code, run.output).toBe(0);
    outputs[name] = decodePng(readFileSync(output));
  }
  withIds.twins = postProcess("twins", scene(GROUND, SAME), idLayer(1, 2));
  withIds.strong = postProcess("strong", scene(GROUND, STRONG), idLayer(1, 1));
  strongWithoutIds = postProcess("strong-without-ids", scene(GROUND, STRONG));
}, 120_000);

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe("post:preview, the world layer's post-process through CanvasKit (#241)", () => {
  it("pixelates to the art-pixel grid: every block is one colour", () => {
    for (const image of Object.values(outputs)) {
      expect([image.width, image.height]).toEqual([SIZE, SIZE]);
      for (let by = 0; by < BLOCKS; by++) {
        for (let bx = 0; bx < BLOCKS; bx++) {
          const first = block(image, bx, by);
          for (let y = 0; y < PIXEL; y++) {
            for (let x = 0; x < PIXEL; x++) expect(pixelAt(image, bx * PIXEL + x, by * PIXEL + y), `block ${bx},${by}`).toEqual(first);
          }
        }
      }
    }
  });

  it("inks the edge of an opaque square on a transparent background and on a ground colour", () => {
    for (const [name, image] of Object.entries(outputs)) {
      for (let k = FIRST; k <= LAST; k++) {
        const sides = [
          [[FIRST, k], [FIRST - 1, k]],
          [[LAST, k], [LAST + 1, k]],
          [[k, FIRST], [k, FIRST - 1]],
          [[k, LAST], [k, LAST + 1]],
        ];
        for (const [inside, outside] of sides) {
          expect(isInk(image, inside[0], inside[1]) || isInk(image, outside[0], outside[1]), `${name}: edge at block ${inside}`).toBe(true);
        }
      }
    }
  });

  it("doesn't ink a subtle tonal step inside the square", () => {
    for (const [name, image] of Object.entries(outputs)) {
      for (let by = FIRST + 1; by < LAST; by++) {
        for (let bx = FIRST + 1; bx < LAST; bx++) expect(isInk(image, bx, by), `${name}: block ${bx},${by}`).toBe(false);
      }
      const facet = (bx: number) => block(image, bx, FIRST + 1).slice(0, 3);
      expect(facet(FIRST + 1)).toEqual(FACETS[0]);
      expect(facet(LAST - 1)).toEqual(FACETS[1]);
    }
  });
});

describe("post:preview with an ID layer (--ids): one flat colour per object, 24-bit RGB = ID, ground 0 (#241)", () => {
  it("inks two touching objects of the same colour from the ID layer, on the front object's side", () => {
    const image = withIds.twins;
    for (let by = FIRST + 1; by < LAST; by++) {
      expect(isInk(image, STEP_RIGHT, by), `the front object (ID 2) at block ${STEP_RIGHT},${by}`).toBe(true);
      expect(isInk(image, STEP_LEFT, by), `the object behind (ID 1) at block ${STEP_LEFT},${by}`).toBe(false);
    }
    for (let k = FIRST; k <= LAST; k++) {
      for (const [inside, outside] of [
        [[FIRST, k], [FIRST - 1, k]],
        [[LAST, k], [LAST + 1, k]],
        [[k, FIRST], [k, FIRST - 1]],
        [[k, LAST], [k, LAST + 1]],
      ]) {
        expect(isInk(image, inside[0], inside[1]), `the silhouette inside, at block ${inside}`).toBe(true);
        expect(isInk(image, outside[0], outside[1]), `the ground outside, at block ${outside}`).toBe(false);
      }
    }
  });

  it("doesn't ink a tonal step inside one ID, even one the colour fallback inks", () => {
    expect([STEP_LEFT, STEP_RIGHT].some((bx) => isInk(strongWithoutIds, bx, FIRST + 2)), "without the ID layer").toBe(true);
    const image = withIds.strong;
    for (let by = FIRST + 1; by < LAST; by++) {
      for (let bx = FIRST + 1; bx < LAST; bx++) expect(isInk(image, bx, by), `block ${bx},${by}`).toBe(false);
    }
    expect(block(image, STEP_LEFT, FIRST + 1).slice(0, 3)).toEqual(STRONG[0]);
    expect(block(image, STEP_RIGHT, FIRST + 1).slice(0, 3)).toEqual(STRONG[1]);
  });
});
