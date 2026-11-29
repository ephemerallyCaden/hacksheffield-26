import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { networkInterfaces, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { Accessor, Document, NodeIO } from "@gltf-transform/core";
import { afterEach, describe, expect, it } from "vitest";

// Every test runs the real npm script (`node tools/creatures/cli.mjs …`) the way `npm run` does, with a temporary
// project root as the working directory, so nothing touches the real design/ or mobile/ folders.
const REPO = fileURLToPath(new URL("../../", import.meta.url));
const SCRIPTS: Record<string, string> = JSON.parse(readFileSync(path.join(REPO, "package.json"), "utf8")).scripts;
const SLOW = 90_000;

const STYLE = {
  name: "test style",
  mode: "lowpoly",
  seed: 7,
  palette: {
    ink: "#222034",
    white: "#f4f1e8",
    cream: "#e8d9b5",
    orange: "#f26b1d",
    red: "#c8323a",
    yellow: "#f2c14e",
    leaf: "#6aa84f",
    moss: "#3f6b3a",
    sky: "#5fa8d3",
    navy: "#2c4a7a",
    stone: "#8f8f88",
    wood: "#8b5a33",
  },
  material: { roughness: 0.9, metalness: 0 },
  segments: { radial: 8, height: 1, sphereDetail: 1 },
  jitter: 0.002,
  voxel: { size: 0.02 },
  face: { type: "dots", color: "ink", eyeSize: 0.012, eyeSpacing: 0.04 },
  outline: { color: "ink", thickness: 0.003 },
  budgets: {
    triangles: 800,
    materials: 6,
    kb: 150,
    height: { min: 0.12, max: 0.35 },
    baseTolerance: 0.005,
    centreTolerance: 0.1,
  },
  render: { background: "#dfe8d8", hero: 256, tile: 160 },
};

const GOOD_BLOB = `
export const meta = { id: "good-blob", name: "Good Blob", object: "a test block", family: "oddity", notes: "Fixture <b>notes</b>" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.box(0.1, 0.16, 0.08, "orange");
  body.position.y = 0.08;
  kit.jitter(body);
  root.add(body);
  root.add(kit.face({ y: 0.11, z: 0.04 }));
  return root;
}
`;

const GOOD_POT = `
export const meta = { id: "good-pot", name: "Good Pot", object: "a test pot", family: "flower/plant", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const pot = kit.cylinder(0.05, 0.04, 0.08, "wood");
  pot.position.y = 0.04;
  root.add(pot);
  const leaves = kit.sphere(0.05, "leaf");
  leaves.position.y = 0.12;
  root.add(leaves);
  root.add(kit.face({ y: 0.045, z: 0.046 }));
  return root;
}
`;

// Breaks every budget: 7 materials, ~0.8 m tall, 0.3 m off-centre, a 20k-triangle ball, and a face on its back.
const BAD_TOWER = `
export const meta = { id: "bad-tower", name: "Bad Tower", object: "a test tower", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  ["ink", "white", "cream", "orange", "red", "yellow", "leaf"].forEach((colour, i) => {
    const block = kit.box(0.05, 0.1, 0.05, colour);
    block.position.set(0.3, 0.05 + i * 0.1, 0);
    root.add(block);
  });
  const ball = kit.mesh(new THREE.IcosahedronGeometry(0.05, 31), "ink");
  ball.position.set(0.3, 0.75, 0);
  root.add(ball);
  root.add(kit.face({ x: 0.3, y: 0.3, z: -0.03 }));
  return root;
}
`;

// Uses unseeded-looking randomness on purpose: the build must still be byte-identical.
const RANDOM_ROCK = `
export const meta = { id: "random-rock", name: "Random Rock", object: "a test rock", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const lump = kit.sphere(0.03 + Math.random() * 0.02, "stone");
    lump.position.set((kit.random() - 0.5) * 0.04, 0.05 + i * 0.04, (Math.random() - 0.5) * 0.02);
    kit.jitter(lump, 0.004);
    root.add(lump);
  }
  root.add(kit.face({ y: 0.1, z: 0.04 }));
  return root;
}
`;

type Row = { triangles: number; materials: number; kb: string; height: number; result: string };
type Check = { name: string; pass: boolean };
type ReportEntry = { id: string; pass: boolean; checks: Check[] };

const workspaces: string[] = [];
const servers: ChildProcess[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map(stopServer));
  for (const dir of workspaces.splice(0)) rmSync(dir, { recursive: true, force: true });
});

// Windows keeps a process's working directory locked until the process has exited, so the
// gallery (spawned with cwd = its temp workspace) must be gone before rmSync runs (#83).
function stopServer(server: ChildProcess): Promise<void> {
  if (server.exitCode !== null || server.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    server.once("exit", () => resolve());
    server.kill();
  });
}

function workspace(creatures: Record<string, string>, style: object = STYLE): string {
  const root = mkdtempSync(path.join(tmpdir(), "creatures-"));
  workspaces.push(root);
  mkdirSync(path.join(root, "design/creatures/src"), { recursive: true });
  writeFileSync(path.join(root, "design/creatures/style.json"), JSON.stringify(style, null, 2));
  for (const [id, source] of Object.entries(creatures)) {
    writeFileSync(path.join(root, `design/creatures/src/${id}.mjs`), source);
  }
  return root;
}

/** The argv of `npm run <script> -- <args>`: the script must be a plain `node <entry> …` command. */
function scriptArgv(script: string, args: string[]): string[] {
  const command = SCRIPTS[script];
  if (!command) throw new Error(`package.json has no "${script}" script`);
  const [bin, entry, ...rest] = command.trim().split(/\s+/);
  if (bin !== "node") throw new Error(`"${script}" must be a node command, got: ${command}`);
  return [path.join(REPO, entry), ...rest, ...args];
}

function npmRun(cwd: string, script: string, ...args: string[]) {
  const result = spawnSync(process.execPath, scriptArgv(script, args), { cwd, encoding: "utf8", timeout: 80_000 });
  return { code: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

function rows(stdout: string): Record<string, Row> {
  const found: Record<string, Row> = {};
  const re = /^(\S+)\s+(\d+)\s+(\d+)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(PASS|FAIL)\s*$/;
  for (const line of stdout.split("\n")) {
    const m = re.exec(line);
    if (m) found[m[1]] = { triangles: +m[2], materials: +m[3], kb: m[4], height: +m[5], result: m[6] };
  }
  return found;
}

function out(root: string, file: string): string {
  return path.join(root, "design/creatures/out", file);
}

/** Width, height and the number of distinct bytes in the decompressed image data (1–3 for a blank image). */
function png(file: string): { width: number; height: number; distinct: number } {
  const bytes = readFileSync(file);
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const idat: Buffer[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    if (bytes.toString("ascii", at + 4, at + 8) === "IDAT") idat.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const pixels = inflateSync(Buffer.concat(idat));
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), distinct: new Set(pixels).size };
}

function report(root: string): { creatures: ReportEntry[] } {
  return JSON.parse(readFileSync(out(root, "report.json"), "utf8"));
}

function entry(root: string, id: string): ReportEntry {
  const found = report(root).creatures.find((c) => c.id === id);
  if (!found) throw new Error(`report.json has no entry for ${id}`);
  return found;
}

/** A GLB container whose JSON references a material that doesn't exist: a glTF-validator error. */
function brokenGlb(): Buffer {
  let json = JSON.stringify({
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "broken", mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 5 }] }],
    accessors: [{ componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [0, 0, 0] }],
  });
  while (json.length % 4) json += " ";
  const header = Buffer.alloc(20);
  header.write("glTF", 0, "ascii");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + json.length, 8);
  header.writeUInt32LE(json.length, 12);
  header.write("JSON", 16, "ascii");
  return Buffer.concat([header, Buffer.from(json, "ascii")]);
}

function startGallery(cwd: string): Promise<{ server: ChildProcess; base: URL }> {
  const server = spawn(process.execPath, scriptArgv("creatures:gallery", []), {
    cwd,
    env: { ...process.env, CREATURES_PORT: "0" },
  });
  servers.push(server);
  return new Promise((resolve, reject) => {
    let seen = "";
    const timer = setTimeout(() => reject(new Error(`gallery never printed its URL:\n${seen}`)), 60_000);
    const onData = (chunk: Buffer) => {
      seen += chunk.toString();
      const m = /http:\/\/[^\s/]+:\d+\//.exec(seen);
      if (m) {
        clearTimeout(timer);
        resolve({ server, base: new URL(m[0]) });
      }
    };
    server.stdout.on("data", onData);
    server.stderr.on("data", onData);
    server.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`gallery exited with ${code}:\n${seen}`));
    });
  });
}

function card(html: string, id: string): string {
  const found = html.split("<article").find((chunk) => chunk.includes(`data-id="${id}"`));
  if (!found) throw new Error(`no card for ${id}`);
  return found.slice(0, found.indexOf("</article>"));
}

describe("creature pipeline (#26)", () => {
  it(
    "creatures:build turns src/<id>.mjs into out/<id>.glb, a 3/4 hero render and a turnaround sheet, builds every module with no ids, and prints one row per creature",
    () => {
      const root = workspace({ "good-blob": GOOD_BLOB, "good-pot": GOOD_POT });

      const one = npmRun(root, "creatures:build", "good-blob");
      expect(one.code, one.stderr).toBe(0);
      expect(readFileSync(out(root, "good-blob.glb")).toString("ascii", 0, 4)).toBe("glTF");
      expect(existsSync(out(root, "good-pot.glb"))).toBe(false);

      const blob = rows(one.stdout)["good-blob"];
      expect(blob).toBeDefined();
      expect(blob.triangles).toBeGreaterThan(12);
      expect(blob.materials).toBe(2);
      expect(Number(blob.kb)).toBeGreaterThan(0);
      expect(blob.height).toBeGreaterThan(0.15);
      expect(blob.height).toBeLessThan(0.17);
      expect(blob.result).toBe("PASS");

      const hero = png(out(root, "good-blob.png"));
      expect(hero.width).toBe(hero.height);
      expect(hero.distinct).toBeGreaterThan(16);
      const sheet = png(out(root, "good-blob-sheet.png"));
      expect(sheet.width).toBe(sheet.height * 4);
      expect(sheet.distinct).toBeGreaterThan(16);

      const all = npmRun(root, "creatures:build");
      expect(all.code, all.stderr).toBe(0);
      expect(Object.keys(rows(all.stdout)).sort()).toEqual(["good-blob", "good-pot"]);
      for (const file of ["good-pot.glb", "good-pot.png", "good-pot-sheet.png"]) {
        expect(existsSync(out(root, file)), file).toBe(true);
      }
    },
    SLOW,
  );

  it(
    "creatures:check validates every out/*.glb against style.json, writes out/report.json and exits non-zero on any failure",
    () => {
      const clean = workspace({ "good-blob": GOOD_BLOB });
      npmRun(clean, "creatures:build");
      const passing = npmRun(clean, "creatures:check");
      expect(passing.code, passing.stdout + passing.stderr).toBe(0);
      const checks = entry(clean, "good-blob").checks;
      expect(checks.map((c) => c.name).sort()).toEqual(
        expect.arrayContaining(["facing", "height", "kb", "materials", "origin", "triangles", "validator"]),
      );
      expect(checks.filter((c) => !c.pass)).toEqual([]);

      const dirty = workspace({ "good-blob": GOOD_BLOB, "bad-tower": BAD_TOWER });
      npmRun(dirty, "creatures:build");
      writeFileSync(out(dirty, "broken.glb"), brokenGlb());
      const failing = npmRun(dirty, "creatures:check");
      expect(failing.code).not.toBe(0);

      expect(entry(dirty, "good-blob").pass).toBe(true);
      const tower = entry(dirty, "bad-tower");
      expect(tower.pass).toBe(false);
      const towerFailures = tower.checks.filter((c) => !c.pass).map((c) => c.name);
      expect(towerFailures).toEqual(
        expect.arrayContaining(["triangles", "materials", "kb", "height", "origin", "facing"]),
      );
      expect(towerFailures).not.toContain("validator");
      const broken = entry(dirty, "broken");
      expect(broken.pass).toBe(false);
      expect(broken.checks.find((c) => c.name === "validator")?.pass).toBe(false);
    },
    SLOW,
  );

  it(
    "creatures:gallery writes gallery/index.html and serves it on 127.0.0.1 only, one card per creature with an orbitable 3D view and the hero PNG as a fallback",
    async () => {
      const root = workspace({ "good-blob": GOOD_BLOB, "bad-tower": BAD_TOWER });
      const built = rows(npmRun(root, "creatures:build").stdout);

      const { base } = await startGallery(root);
      expect(base.hostname).toBe("127.0.0.1");

      const page = new URL("gallery/index.html", base);
      const response = await fetch(page);
      expect(response.status).toBe(200);
      const html = await response.text();
      expect(readFileSync(path.join(root, "design/creatures/gallery/index.html"), "utf8")).toBe(html);
      expect(html).not.toMatch(/https?:\/\//);

      const blob = card(html, "good-blob");
      for (const text of ["Good Blob", "a test block", "oddity", String(built["good-blob"].triangles), built["good-blob"].kb, "PASS"]) {
        expect(blob).toContain(text);
      }
      expect(blob).toContain("Fixture &lt;b&gt;notes&lt;/b&gt;");
      expect(card(html, "bad-tower")).toContain("FAIL");

      const glb = /data-glb="([^"]+)"/.exec(blob)?.[1];
      const img = /<img[^>]+src="([^"]+)"/.exec(blob)?.[1];
      expect(glb).toBeDefined();
      expect(img).toBeDefined();
      const model = await fetch(new URL(glb!, page));
      expect(Buffer.from(await model.arrayBuffer()).toString("ascii", 0, 4)).toBe("glTF");
      const heroPng = await fetch(new URL(img!, page));
      expect(heroPng.headers.get("content-type")).toBe("image/png");

      const importMap = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "{}");
      const three = await fetch(new URL(importMap.imports.three, page));
      expect(three.status).toBe(200);
      expect(await three.text()).toContain("WebGLRenderer");

      const external = Object.values(networkInterfaces())
        .flat()
        .find((address) => address && address.family === "IPv4" && !address.internal);
      if (external) {
        const elsewhere = `http://${external.address}:${base.port}/gallery/index.html`;
        await expect(fetch(elsewhere, { signal: AbortSignal.timeout(5_000) })).rejects.toThrow();
      }
    },
    SLOW,
  );

  it(
    "creatures:publish copies only passing GLBs to mobile/assets/models/<id>.glb",
    () => {
      const root = workspace({ "good-blob": GOOD_BLOB, "bad-tower": BAD_TOWER });
      npmRun(root, "creatures:build");
      npmRun(root, "creatures:publish", "good-blob", "bad-tower");

      const published = path.join(root, "mobile/assets/models");
      expect(readFileSync(path.join(published, "good-blob.glb"))).toEqual(readFileSync(out(root, "good-blob.glb")));
      expect(existsSync(path.join(published, "bad-tower.glb"))).toBe(false);
    },
    SLOW,
  );

  it(
    "builds are deterministic: the same module and style.json give byte-identical GLBs",
    () => {
      const first = workspace({ "random-rock": RANDOM_ROCK });
      const second = workspace({ "random-rock": RANDOM_ROCK });

      npmRun(first, "creatures:build", "random-rock");
      const a = readFileSync(out(first, "random-rock.glb"));
      expect(a.toString("ascii", 0, 4)).toBe("glTF");
      expect(a.length).toBeGreaterThan(1024);

      npmRun(first, "creatures:build", "random-rock");
      npmRun(second, "creatures:build", "random-rock");
      expect(readFileSync(out(first, "random-rock.glb")).equals(a)).toBe(true);
      expect(readFileSync(out(second, "random-rock.glb")).equals(a)).toBe(true);
    },
    SLOW,
  );
});

// ---- Creature kit v2 (#85) -------------------------------------------------------------------------------------

// The test style plus one full ramp: orange, orange-light and orange-shade, its shade hue-shifted as AGENTS.md P3
// requires. Wood has no ramp.
const RAMP_STYLE = {
  ...STYLE,
  palette: { ...STYLE.palette, "orange-light": "#ffa15c", "orange-shade": "#d63a3a" },
};

// A box toned with the default key light, and one toned with options (key light from +X, tight thresholds).
const TONED_BOX = `
export const meta = { id: "toned-box", name: "Toned Box", object: "a test box", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.box(0.1, 0.16, 0.08, "orange");
  body.position.y = 0.08;
  root.add(body);
  root.add(kit.face({ y: 0.11, z: 0.04 }));
  return kit.tone(root);
}
`;

const TONED_OPTIONS = `
export const meta = { id: "toned-options", name: "Toned Options", object: "a test box", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.box(0.1, 0.16, 0.08, "orange");
  body.position.y = 0.08;
  root.add(kit.tone(body, { key: [1, 0, 0], light: 0.9, shade: -0.9 }));
  root.add(kit.face({ y: 0.11, z: 0.04 }));
  return root;
}
`;

const TONED_WOOD = `
export const meta = { id: "toned-wood", name: "Toned Wood", object: "a test plank", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.box(0.1, 0.16, 0.08, "wood");
  body.position.y = 0.08;
  root.add(kit.tone(body));
  root.add(kit.face({ y: 0.11, z: 0.04 }));
  return root;
}
`;

// A lamp with two glowing parts: one through kit.mesh's glow option, one through kit.glow's material.
const GLOW_LAMP = `
export const meta = { id: "glow-lamp", name: "Glow Lamp", object: "a test lamp", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.box(0.1, 0.14, 0.08, "orange");
  body.position.y = 0.07;
  root.add(body);
  const bulb = kit.mesh(new THREE.IcosahedronGeometry(0.02, 0), "yellow", { glow: true });
  bulb.position.set(0, 0.16, 0);
  root.add(bulb);
  const material = kit.glow("sky");
  if (!material.isMaterial) throw new Error("kit.glow must return a material");
  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.015), material);
  lamp.position.set(0.035, 0.155, 0);
  root.add(lamp);
  root.add(kit.face({ y: 0.09, z: 0.04 }));
  return root;
}
`;

// One of each new shape helper, each in its own colour so the GLB keeps them apart.
const SHAPES = `
export const meta = { id: "shapes", name: "Shapes", object: "a test shelf", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const flat = kit.leaf(0.1, 0.04, "leaf");
  flat.position.set(-0.03, 0.04, 0);
  const curled = kit.leaf(0.08, 0.03, "moss", { curl: 0.8 });
  curled.position.set(0.04, 0.04, 0);
  const ring = kit.torus(0.03, 0.006, "yellow");
  ring.position.set(0, 0.2, 0);
  const arch = kit.torus(0.03, 0.006, "sky", { arc: Math.PI, segments: 6 });
  arch.position.set(0, 0.26, 0);
  const wire = kit.tube([[-0.05, 0.05, 0.05], [-0.03, 0.1, 0.05], [0, 0.12, 0.05]], 0.004, "red", { segments: 6 });
  root.add(flat, curled, ring, arch, wire);
  root.add(kit.face({ y: 0.02, z: 0.04 }));
  return root;
}
`;

// Two stacked boxes sharing a face, deformed together: wider, with seeded random wobble.
const SQUASH = `
export const meta = { id: "squash", name: "Squash", object: "a test stack", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const stack = new THREE.Group();
  const low = kit.box(0.1, 0.08, 0.1, "stone");
  low.position.y = 0.04;
  const high = kit.box(0.1, 0.08, 0.1, "stone");
  high.position.y = 0.12;
  stack.add(low, high);
  kit.deform(stack, (vertex) => {
    vertex.x *= 1.5;
    vertex.z += (kit.random() - 0.5) * 0.004;
  });
  root.add(stack);
  root.add(kit.face({ y: 0.1, z: 0.055 }));
  return root;
}
`;

// GOOD_BLOB, GOOD_POT and RANDOM_ROCK as built before kit v2 (the #26 code at 281c418, with STYLE), decoded by
// glbData() with floats rounded to 7 decimals. Not raw bytes: three turns palette sRGB into linear with Math.pow,
// whose last bit differs between Node versions (Node 22 and 26 give 0.8879231178794775 and …776 for #f2), so the
// same build is byte-identical on one runtime but not across them.
const PRE_V2 = JSON.parse(readFileSync(new URL("./pre-v2-glbs.json", import.meta.url), "utf8"));

/** A GLB as plain data: each node's name and extras, and each primitive's semantics, material, vertices and indices. */
async function glbData(file: string) {
  const doc = await new NodeIO().readBinary(new Uint8Array(readFileSync(file)));
  return doc.getRoot().listNodes().map((node) => ({
    node: node.getName(),
    extras: node.getExtras(),
    primitives: (node.getMesh()?.listPrimitives() ?? []).map((primitive) => {
      const material = primitive.getMaterial()!;
      return {
        attributes: primitive.listSemantics(),
        material: {
          name: material.getName(),
          baseColor: material.getBaseColorFactor(),
          emissive: material.getEmissiveFactor(),
          metallic: material.getMetallicFactor(),
          roughness: material.getRoughnessFactor(),
          doubleSided: material.getDoubleSided(),
        },
        position: Array.from(primitive.getAttribute("POSITION")!.getArray()!),
        normal: Array.from(primitive.getAttribute("NORMAL")!.getArray()!),
        indices: Array.from(primitive.getIndices()!.getArray()!),
      };
    }),
  }));
}

/** `value` with every number replaced by a matcher that accepts it to 6 decimal places. */
const approximately = (value: unknown): unknown =>
  typeof value === "number"
    ? expect.closeTo(value, 6)
    : Array.isArray(value)
      ? value.map(approximately)
      : value && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, approximately(entry)]))
        : value;

type Vec = [number, number, number];
type Triangle = { node: string; colour: string; emissive: Vec; normal: Vec; points: Vec[] };

/** A #rrggbb palette colour as the linear RGB glTF stores in baseColorFactor and emissiveFactor. */
function linear(hex: string): Vec {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((byte) => {
    const c = byte / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Vec;
}

const near = (a: number[], b: number[], tolerance = 1e-4) => a.every((value, i) => Math.abs(value - b[i]) <= tolerance);

/** Every triangle in a GLB, with its node, its palette colour (by baseColorFactor), emissive factor and normal. */
async function glbTriangles(file: string, palette: Record<string, string>): Promise<Triangle[]> {
  const doc = await new NodeIO().readBinary(new Uint8Array(readFileSync(file)));
  const triangles: Triangle[] = [];
  for (const node of doc.getRoot().listNodes()) {
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const material = primitive.getMaterial();
      const base = (material?.getBaseColorFactor() ?? [1, 1, 1, 1]).slice(0, 3);
      const colour = Object.keys(palette).find((name) => near(linear(palette[name]), base)) ?? "?";
      const emissive = (material?.getEmissiveFactor() ?? [0, 0, 0]) as Vec;
      const position = primitive.getAttribute("POSITION")!;
      const indices = primitive.getIndices();
      const count = indices ? indices.getCount() : position.getCount();
      for (let i = 0; i + 2 < count; i += 3) {
        const points = [0, 1, 2].map((k) => position.getElement(indices ? indices.getScalar(i + k) : i + k, [0, 0, 0]) as Vec);
        const [a, b, c] = points;
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const length = Math.hypot(n[0], n[1], n[2]) || 1;
        triangles.push({ node: node.getName(), colour, emissive, normal: n.map((x) => x / length) as Vec, points });
      }
    }
  }
  return triangles;
}

/** The axis-aligned bounds of some triangles: min, max and size per axis. */
function bounds(triangles: Triangle[]) {
  const min: Vec = [Infinity, Infinity, Infinity];
  const max: Vec = [-Infinity, -Infinity, -Infinity];
  for (const point of triangles.flatMap((t) => t.points)) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], point[k]);
      max[k] = Math.max(max[k], point[k]);
    }
  }
  return { min, max, size: [0, 1, 2].map((k) => max[k] - min[k]) as Vec };
}

const facing = (triangles: Triangle[], axis: number, sign: 1 | -1) => triangles.filter((t) => t.normal[axis] * sign > 0.9);

describe("creature kit v2 (#85)", () => {
  it(
    "kit.tone repaints each face by facet direction: top and front get <hue>-light, underside and back <hue>-shade, the rest <hue>; thresholds are options, a face is left alone, and a missing ramp entry is a clear error",
    async () => {
      const root = workspace({ "toned-box": TONED_BOX, "toned-options": TONED_OPTIONS, "toned-wood": TONED_WOOD }, RAMP_STYLE);
      const built = npmRun(root, "creatures:build");
      const row = rows(built.stdout);

      const toned = await glbTriangles(out(root, "toned-box.glb"), RAMP_STYLE.palette);
      const body = toned.filter((t) => t.node === "body");
      expect(body).toHaveLength(12);
      const colours = (axis: number, sign: 1 | -1) => [...new Set(facing(body, axis, sign).map((t) => t.colour))];
      expect(colours(1, 1)).toEqual(["orange-light"]);
      expect(colours(2, 1)).toEqual(["orange-light"]);
      expect(colours(1, -1)).toEqual(["orange-shade"]);
      expect(colours(2, -1)).toEqual(["orange-shade"]);
      expect(colours(0, 1)).toEqual(["orange"]);
      expect(colours(0, -1)).toEqual(["orange"]);
      const face = toned.filter((t) => t.node === "face");
      expect(face.length).toBeGreaterThan(0);
      expect(new Set(face.map((t) => t.colour))).toEqual(new Set(["ink"]));
      expect(row["toned-box"]).toMatchObject({ materials: 4, result: "PASS" });

      const options = (await glbTriangles(out(root, "toned-options.glb"), RAMP_STYLE.palette)).filter((t) => t.node === "body");
      expect([...new Set(facing(options, 0, 1).map((t) => t.colour))]).toEqual(["orange-light"]);
      expect([...new Set(facing(options, 0, -1).map((t) => t.colour))]).toEqual(["orange-shade"]);
      for (const [axis, sign] of [[1, 1], [1, -1], [2, 1], [2, -1]] as const) {
        expect([...new Set(facing(options, axis, sign).map((t) => t.colour))]).toEqual(["orange"]);
      }

      expect(built.code).not.toBe(0);
      expect(row["toned-wood"]).toBeUndefined();
      expect(built.stdout).toMatch(/^toned-wood\s+ERROR\s+.*"?wood-light"?/m);
    },
    SLOW,
  );

  it(
    "kit.glow(colour) and kit.mesh(geometry, colour, { glow: true }) are emissive in the palette colour through core emissiveFactor, with no extensions; the viro check passes and creatures:check counts glow materials",
    async () => {
      const root = workspace({ "glow-lamp": GLOW_LAMP });
      const built = npmRun(root, "creatures:build");
      expect(built.code, built.stdout + built.stderr).toBe(0);
      const checked = npmRun(root, "creatures:check");
      expect(checked.code, checked.stdout).toBe(0);
      const lamp = report(root).creatures.find((c) => c.id === "glow-lamp") as ReportEntry & { materials: number };
      expect(lamp.materials).toBe(4);
      expect(lamp.checks.find((c) => c.name === "viro")?.pass).toBe(true);
      expect(lamp.checks.find((c) => c.name === "materials")?.pass).toBe(true);

      const bytes = new Uint8Array(readFileSync(out(root, "glow-lamp.glb")));
      const { json } = await new NodeIO().binaryToJSON(bytes);
      expect(json.extensionsUsed ?? []).toEqual([]);
      expect(json.extensionsRequired ?? []).toEqual([]);

      const triangles = await glbTriangles(out(root, "glow-lamp.glb"), STYLE.palette);
      const glowing = (colour: string) => triangles.filter((t) => t.colour === colour);
      for (const colour of ["yellow", "sky"]) {
        expect(glowing(colour).length, colour).toBeGreaterThan(0);
        for (const t of glowing(colour)) expect(near(t.emissive, linear(STYLE.palette[colour as "sky"])), colour).toBe(true);
      }
      for (const t of glowing("orange")) expect(t.emissive).toEqual([0, 0, 0]);
    },
    SLOW,
  );

  it(
    "the new shape helpers kit.leaf, kit.torus and kit.tube build palette-coloured shapes with a flat front facet, and kit.deform reshapes vertices with fn(vertex), deterministic and crack-free",
    async () => {
      const root = workspace({ shapes: SHAPES, squash: SQUASH });
      const built = npmRun(root, "creatures:build");
      expect(rows(built.stdout).shapes, built.stdout).toBeDefined();
      const shapes = await glbTriangles(out(root, "shapes.glb"), STYLE.palette);
      const part = (colour: string) => shapes.filter((t) => t.colour === colour);

      const flat = bounds(part("leaf"));
      expect(near([flat.min[1], flat.max[1], flat.size[0]], [0.04, 0.14, 0.04], 2e-4), JSON.stringify(flat)).toBe(true);
      expect(facing(part("leaf"), 2, 1).length).toBeGreaterThan(0);
      const curled = bounds(part("moss"));
      expect(curled.max[2]).toBeGreaterThan(0.015);
      expect(curled.size[1]).toBeLessThan(0.078);

      const ring = bounds(part("yellow"));
      expect(ring.size[0]).toBeGreaterThan(0.066);
      expect(ring.size[0]).toBeLessThan(0.073);
      expect(Math.abs(ring.size[1] - ring.size[0])).toBeLessThan(0.004);
      expect(ring.size[2]).toBeLessThanOrEqual(0.0121);
      expect(facing(part("yellow"), 2, 1).length).toBeGreaterThan(0);
      const arch = bounds(part("sky"));
      expect(arch.size[1]).toBeLessThan(arch.size[0] * 0.7);

      const wire = part("red");
      const along = bounds(wire);
      for (const point of [[-0.05, 0.05, 0.05], [-0.03, 0.1, 0.05], [0, 0.12, 0.05]]) {
        for (let k = 0; k < 3; k++) {
          expect(point[k]).toBeGreaterThanOrEqual(along.min[k]);
          expect(point[k]).toBeLessThanOrEqual(along.max[k]);
        }
      }
      expect(along.size[2]).toBeLessThanOrEqual(0.0081);
      expect(facing(wire, 2, 1).length).toBeGreaterThan(0);

      const first = readFileSync(out(root, "squash.glb"));
      const squash = (await glbTriangles(out(root, "squash.glb"), STYLE.palette)).filter((t) => t.colour === "stone");
      expect(bounds(squash).size[0]).toBeGreaterThan(0.149);
      expect(bounds(squash).size[0]).toBeLessThan(0.151);
      const corners = new Set(squash.flatMap((t) => t.points).map((p) => p.map((x) => x.toFixed(5)).join(",")));
      expect(corners.size).toBe(12);
      npmRun(root, "creatures:build", "squash");
      expect(readFileSync(out(root, "squash.glb")).equals(first)).toBe(true);
    },
    SLOW,
  );

  it(
    "in the gallery, clicking a card opens that creature full-screen in an overlay viewer; it works offline and binds 127.0.0.1 only",
    async () => {
      const root = workspace({ "good-blob": GOOD_BLOB, "good-pot": GOOD_POT });
      npmRun(root, "creatures:build");
      const { base } = await startGallery(root);
      expect(base.hostname).toBe("127.0.0.1");

      const page = new URL("gallery/index.html", base);
      const html = await (await fetch(page)).text();
      expect(html).toMatch(/<dialog[^>]*\bid="viewer"/);
      for (const id of ["good-blob", "good-pot"]) expect(card(html, id)).toMatch(/<button[^>]*class="open"/);
      expect(html).not.toMatch(/https?:\/\//);

      const viewer = await fetch(new URL("/gallery/viewer.mjs", base));
      expect(viewer.status).toBe(200);
      const importMap = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "{}");
      const controls = await fetch(new URL(`${importMap.imports["three/addons/"]}controls/OrbitControls.js`, page));
      expect(controls.status).toBe(200);
    },
    SLOW,
  );

  it(
    "existing behaviour is unchanged: an unchanged module and style build the same GLB as before kit v2, to float precision",
    async () => {
      const root = workspace({ "good-blob": GOOD_BLOB, "good-pot": GOOD_POT, "random-rock": RANDOM_ROCK });
      npmRun(root, "creatures:build");
      for (const id of Object.keys(PRE_V2)) expect(await glbData(out(root, `${id}.glb`)), id).toEqual(approximately(PRE_V2[id]));
    },
    SLOW,
  );
});

// ---- Creature kit v2: texture pass (#85) -----------------------------------------------------------------------

const TEXTURE_STYLE = { ...RAMP_STYLE, budgets: { ...STYLE.budgets, kb: 400, materials: 15 } };

// A toned box with two stacked patterns, and its untextured twin.
const textureBox = (id: string, textures: string) => `
export const meta = { id: "${id}", name: "Textured Box", object: "a test box", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.box(0.1, 0.16, 0.08, "orange");
  body.position.y = 0.08;
  ${textures}
  root.add(kit.tone(body));
  root.add(kit.face({ y: 0.11, z: 0.04 }));
  return root;
}
`;
const TEXTURED_BOX = textureBox("textured-box", `kit.texture(body, "specks", { colour: "white", strength: 1, size: 0.012 });\n  kit.texture(body, "dots", { colour: "yellow" });`);
const PLAIN_BOX = textureBox("plain-box", "");

// The same specked box under two ids: the pattern is seeded per creature.
const specked = (id: string) => `
export const meta = { id: "${id}", name: "Specked", object: "a test box", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.texture(kit.box(0.1, 0.16, 0.08, "cream"), "specks");
  body.position.y = 0.08;
  root.add(body, kit.face({ y: 0.11, z: 0.04 }));
  return root;
}
`;

// One box per pattern, each in its own colour and size; grime's is tall so its bottom and top can be compared.
const PATTERNS = `
export const meta = { id: "patterns", name: "Patterns", object: "a test shelf", family: "oddity", notes: "" };
const BOXES = [
  ["specks", "cream", 0.1, 0.1, 0.08],
  ["grime", "red", 0.06, 0.16, 0.04],
  ["scuffs", "yellow", 0.08, 0.06, 0.06],
  ["grain", "leaf", 0.04, 0.04, 0.04],
  ["dots", "sky", 0.1, 0.12, 0.06],
  ["stripes", "navy", 0.07, 0.14, 0.05],
];
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  BOXES.forEach(([pattern, colour, w, h, d], i) => {
    const box = kit.texture(kit.box(w, h, d, colour), pattern);
    box.position.set((i - 2.5) * 0.12, h / 2, 0);
    root.add(box);
  });
  root.add(kit.face({ y: 0.05, z: 0.05 }));
  return root;
}
`;

const BAD_PATTERN = `
export const meta = { id: "bad-pattern", name: "Bad Pattern", object: "a test box", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  root.add(kit.texture(kit.box(0.1, 0.16, 0.08, "orange"), "plaid"));
  return root;
}
`;

type Image = { width: number; height: number; rgb: Uint8Array; alpha: Uint8Array };
type UvTriangle = { points: Vec[]; uvs: [number, number][]; normal: Vec };
type Primitive = { node: string; factor: number[]; mime: string | null; png: Uint8Array | null; texture: Image | null; triangles: UvTriangle[] };

/** Decodes an 8-bit, non-interlaced RGB, palette or RGBA PNG into RGB and alpha bytes, undoing every row filter. */
function decodePng(bytes: Uint8Array): Image {
  const file = Buffer.from(bytes);
  expect(file.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  let width = 0;
  let height = 0;
  let type = 0;
  let palette = Buffer.alloc(0);
  const idat: Buffer[] = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const kind = file.toString("ascii", at + 4, at + 8);
    const data = file.subarray(at + 8, at + 8 + length);
    if (kind === "IHDR") {
      [width, height, type] = [data.readUInt32BE(0), data.readUInt32BE(4), data[9]];
      expect([data[8], data[12]]).toEqual([8, 0]);
    } else if (kind === "PLTE") palette = data;
    else if (kind === "IDAT") idat.push(data);
    at += 12 + length;
  }
  const channels = ({ 2: 3, 3: 1, 6: 4 } as Record<number, number>)[type];
  if (!channels) throw new Error(`unsupported PNG colour type ${type}`);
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

const texel = (image: Image, i: number) => Array.from(image.rgb.subarray(i * 3, i * 3 + 3), (c) => c.toString(16).padStart(2, "0")).join("");

/** The most common colour in an image, as "#rrggbb". */
function dominant(image: Image): string {
  const counts = new Map<string, number>();
  for (let i = 0; i < image.width * image.height; i++) counts.set(texel(image, i), (counts.get(texel(image, i)) ?? 0) + 1);
  return `#${[...counts].sort((a, b) => b[1] - a[1])[0][0]}`;
}

/** Which texels differ from the image's most common colour: the pattern's overlay. */
const overlay = (image: Image) => {
  const base = dominant(image).slice(1);
  return Array.from({ length: image.width * image.height }, (_, i) => texel(image, i) !== base);
};

/** Every primitive in a GLB with its baseColorFactor, its decoded baseColorTexture and its triangles with UVs. */
async function primitives(file: string): Promise<Primitive[]> {
  const doc = await new NodeIO().readBinary(new Uint8Array(readFileSync(file)));
  const found: Primitive[] = [];
  for (const node of doc.getRoot().listNodes()) {
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const material = primitive.getMaterial();
      const image = material?.getBaseColorTexture() ?? null;
      const position = primitive.getAttribute("POSITION")!;
      const uv = primitive.getAttribute("TEXCOORD_0");
      const indices = primitive.getIndices()!;
      const triangles: UvTriangle[] = [];
      for (let i = 0; i + 2 < indices.getCount(); i += 3) {
        const corners = [0, 1, 2].map((k) => indices.getScalar(i + k));
        const points = corners.map((at) => position.getElement(at, [0, 0, 0]) as Vec);
        const uvs = corners.map((at) => (uv ? uv.getElement(at, [0, 0]) : [0, 0]) as [number, number]);
        const [a, b, c] = points;
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const length = Math.hypot(n[0], n[1], n[2]) || 1;
        triangles.push({ points, uvs, normal: n.map((x) => x / length) as Vec });
      }
      const png = image?.getImage() ?? null;
      found.push({
        node: node.getName(),
        factor: material?.getBaseColorFactor() ?? [1, 1, 1, 1],
        mime: image?.getMimeType() ?? null,
        png,
        texture: png ? decodePng(png) : null,
        triangles,
      });
    }
  }
  return found;
}

/** Texture texels per metre along X on a primitive's front and back faces, from its UVs. */
function texelsPerMetre({ triangles, texture }: Primitive): number {
  for (const { points, uvs, normal } of triangles) {
    if (Math.abs(normal[2]) < 0.9) continue;
    for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) {
      const dx = points[j][0] - points[i][0];
      if (Math.abs(dx) > 1e-3) return Math.abs(((uvs[j][0] - uvs[i][0]) * texture!.width) / dx);
    }
  }
  throw new Error("no front face with an X extent");
}

const hexOf = (name: string) => (TEXTURE_STYLE.palette as Record<string, string>)[name];

describe("creature kit v2: texture pass (#85)", () => {
  it(
    "kit.texture is a seeded procedural texture pass: stacked patterns bake into one embedded power-of-two PNG baseColorTexture per tone material, with box-projected UVs at a constant scale in metres, shown in the renders and passing the viro check",
    async () => {
      const root = workspace(
        { "textured-box": TEXTURED_BOX, "plain-box": PLAIN_BOX, "specks-a": specked("specks-a"), "specks-b": specked("specks-b"), patterns: PATTERNS, "bad-pattern": BAD_PATTERN },
        TEXTURE_STYLE,
      );
      const built = npmRun(root, "creatures:build");
      expect(rows(built.stdout)["textured-box"]?.result, built.stdout).toBe("PASS");
      expect(built.stdout).toMatch(/^bad-pattern\s+ERROR\s+.*plaid/m);

      // One texture per tone material, made from that tone's colour plus the same overlay of both patterns.
      const body = (await primitives(out(root, "textured-box.glb"))).filter((p) => p.node === "body");
      expect(body).toHaveLength(3);
      const tones = body.map((p) => {
        expect(p.factor).toEqual([1, 1, 1, 1]);
        expect(p.mime).toBe("image/png");
        const { width, height } = p.texture!;
        expect(width).toBe(height);
        expect(width & (width - 1)).toBe(0);
        expect(width).toBeLessThanOrEqual(256);
        return dominant(p.texture!);
      });
      expect(tones.sort()).toEqual(["orange", "orange-light", "orange-shade"].map(hexOf).sort());
      const masks = body.map((p) => overlay(p.texture!).join(""));
      expect(masks[0]).toContain("true");
      expect(masks[1]).toBe(masks[0]);
      expect(masks[2]).toBe(masks[0]);
      const colours = new Set(Array.from({ length: body[0].texture!.width ** 2 }, (_, i) => texel(body[0].texture!, i)));
      expect(colours.has(hexOf("white").slice(1))).toBe(true);
      expect(colours.size).toBeGreaterThanOrEqual(3);

      // Every pattern draws something; grime is heavier at the bottom than the top; the scale in metres is constant.
      const patterns = (await primitives(out(root, "patterns.glb"))).filter((p) => p.texture);
      const byColour = new Map(patterns.map((p) => [dominant(p.texture!), p]));
      for (const colour of ["cream", "red", "yellow", "leaf", "sky", "navy"]) {
        const found = byColour.get(hexOf(colour));
        expect(found, colour).toBeDefined();
        expect(overlay(found!.texture!).some(Boolean), colour).toBe(true);
      }
      const grime = byColour.get(hexOf("red"))!;
      const size = grime.texture!.width;
      const vs = grime.triangles.flatMap((t) => t.uvs.map(([, v]) => v * size));
      const [low, high] = [Math.min(...vs), Math.max(...vs)];
      const mask = overlay(grime.texture!);
      const share = (from: number, to: number) => {
        let marked = 0;
        let all = 0;
        for (let row = Math.floor(from); row < Math.ceil(to); row++) {
          for (let x = 0; x < size; x++) {
            all++;
            if (mask[(((row % size) + size) % size) * size + x]) marked++;
          }
        }
        return marked / all;
      };
      const quarter = (high - low) / 4;
      expect(share(low, low + quarter)).toBeGreaterThan(share(high - quarter, high));
      const densities = patterns.map(texelsPerMetre);
      for (const density of densities) expect(Math.abs(density / densities[0] - 1)).toBeLessThan(0.01);

      // Seeded per creature, deterministic, and the hero render shows the texture.
      const [a, b] = await Promise.all(["specks-a", "specks-b"].map(async (id) => (await primitives(out(root, `${id}.glb`)))[0].png));
      expect(Buffer.from(a!).equals(Buffer.from(b!))).toBe(false);
      const first = readFileSync(out(root, "textured-box.glb"));
      npmRun(root, "creatures:build", "textured-box");
      expect(readFileSync(out(root, "textured-box.glb")).equals(first)).toBe(true);
      const hero = (id: string) => decodePng(new Uint8Array(readFileSync(out(root, `${id}.png`))));
      const distinct = (image: Image) => new Set(Array.from({ length: image.width * image.height }, (_, i) => texel(image, i))).size;
      expect(distinct(hero("textured-box"))).toBeGreaterThan(distinct(hero("plain-box")));

      // The viro check allows one embedded PNG baseColorTexture per material, and nothing else.
      const doc = new Document();
      const buffer = doc.createBuffer();
      const accessor = (type: "VEC2" | "VEC3", array: number[]) =>
        doc.createAccessor().setBuffer(buffer).setType(Accessor.Type[type]).setArray(new Float32Array(array));
      const image = () => doc.createTexture().setImage(body[0].png!).setMimeType("image/png");
      const material = doc.createMaterial("bumpy").setBaseColorTexture(image()).setNormalTexture(image());
      const primitive = doc
        .createPrimitive()
        .setAttribute("POSITION", accessor("VEC3", [-0.05, 0, 0.02, 0.05, 0, 0.02, 0, 0.15, 0.04]))
        .setAttribute("TEXCOORD_0", accessor("VEC2", [0, 0, 1, 0, 0.5, 1]))
        .setMaterial(material);
      doc.getRoot().setDefaultScene(doc.createScene().addChild(doc.createNode("bumpy").setMesh(doc.createMesh().addPrimitive(primitive))));
      writeFileSync(out(root, "bumpy.glb"), await new NodeIO().writeBinary(doc));
      npmRun(root, "creatures:check");
      expect(entry(root, "textured-box").checks.find((c) => c.name === "viro")?.pass).toBe(true);
      expect(entry(root, "bumpy").checks.find((c) => c.name === "viro")).toMatchObject({ pass: false });
    },
    SLOW,
  );
});

// ---- Creature pipeline v3 (#98) ---------------------------------------------------------------------------------

const OUTLINE_STYLE = { ...STYLE, outline: { color: "ink", thickness: 0.003, enabled: true, pixels: 3 } };
const thinOutline = { ...OUTLINE_STYLE, outline: { ...OUTLINE_STYLE.outline, pixels: 1 } };

// A box body, a glowing bulb and a face: only the box gets an outline hull.
const OUTLINED = `
export const meta = { id: "outlined", name: "Outlined", object: "a test lamp", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.box(0.1, 0.16, 0.08, "orange");
  body.position.y = 0.08;
  const bulb = kit.mesh(new THREE.IcosahedronGeometry(0.02, 0), "yellow", { glow: true });
  bulb.position.set(0, 0.18, 0);
  root.add(body, bulb, kit.face({ y: 0.11, z: 0.04 }));
  return root;
}
`;

// A creature with two clips on named part groups: a looping bob and a one-shot squash.
const HOPPER = `
export const meta = { id: "hopper", name: "Hopper", object: "a test hopper", family: "oddity", notes: "" };
export const sprites = { clips: ["bob", "squash"] };
export const clips = {
  bob: {
    fps: 8,
    frames: 4,
    loop: true,
    tracks: {
      body: [{ at: 0, position: [0, 0, 0] }, { at: 0.5, position: [0, 0.06, 0] }, { at: 1, position: [0, 0, 0] }],
      "arm-r": { offset: 0.25, keys: [{ at: 0, rotation: [0, 0, 0] }, { at: 0.5, rotation: [0, 0, 1] }, { at: 1, rotation: [0, 0, 0] }] },
    },
  },
  squash: {
    fps: 12,
    frames: 3,
    loop: false,
    tracks: { body: [{ at: 0, scale: [1, 1, 1] }, { at: 0.5, scale: [1.4, 0.5, 1.4], ease: "out" }, { at: 1, scale: [1, 1, 1] }] },
  },
};
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = "body";
  const torso = kit.box(0.08, 0.16, 0.06, "orange");
  torso.position.y = 0.08;
  const arm = kit.box(0.08, 0.02, 0.02, "sky");
  arm.name = "arm-r";
  arm.position.set(0.08, 0.1, 0);
  body.add(torso, arm, kit.face({ y: 0.11, z: 0.03 }));
  root.add(body);
  return root;
}
`;

const LOST_PART = `
export const meta = { id: "lost-part", name: "Lost Part", object: "a test box", family: "oddity", notes: "" };
export const clips = { wag: { fps: 8, frames: 2, loop: true, tracks: { "extra-tail": [{ at: 0, rotation: [0, 0, 0] }, { at: 0.5, rotation: [0, 1, 0] }] } } };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.box(0.1, 0.16, 0.08, "orange");
  body.position.y = 0.08;
  root.add(body, kit.face({ y: 0.11, z: 0.04 }));
  return root;
}
`;

// A big untoned ball, for reading the lighting off the renders.
const BALL = `
export const meta = { id: "ball", name: "Ball", object: "a test ball", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const ball = kit.sphere(0.1, "sky", { detail: 3 });
  ball.position.y = 0.1;
  root.add(ball);
  return root;
}
`;

// Ramps for the palette check: one good (hue-shifted) and three bad shades, plus grey and ink texture colours.
const PALETTE_STYLE = {
  ...STYLE,
  budgets: { ...STYLE.budgets, materials: 60, triangles: 5000, kb: 400 },
  palette: {
    ...STYLE.palette,
    plum: "#8a6cff",
    "plum-light": "#d6a6ff",
    "plum-shade": "#4a3fbf",
    slate: "#7a8fa3",
    "slate-light": "#a9bccc",
    "slate-shade": "#6b6b6b",
    coal: "#a8401f",
    "coal-light": "#ff9a3c",
    "coal-shade": "#140a08",
    flat: "#ff6a1a",
    "flat-light": "#ffb347",
    "flat-shade": "#d9480f",
  },
};

// The art owner's v2.1 hue-shifted palette (design/creatures/style.json on the #10 branch): it must pass.
const V21_PALETTE = {
  "orange": "#ff6a1a",
  "orange-light": "#ffb347",
  "orange-shade": "#d63a3a",
  "yellow": "#ffc21a",
  "yellow-light": "#fff07a",
  "yellow-shade": "#f07c1a",
  "green": "#3fbf5a",
  "green-light": "#b8ec6a",
  "green-shade": "#1c8a7a",
  "purple": "#8a6cff",
  "purple-light": "#d6a6ff",
  "purple-shade": "#4a3fbf",
  "cream": "#fff1d6",
  "cream-light": "#fffbe8",
  "cream-shade": "#f0b98a",
  "pink": "#ff6fa3",
  "pink-light": "#ffc8b8",
  "pink-shade": "#c23a8a",
  "red": "#f2392b",
  "red-light": "#ff9a5c",
  "red-shade": "#b8225a",
  "sky": "#3fb6f2",
  "sky-light": "#b8f5e8",
  "sky-shade": "#3a5fd1",
  "stone": "#b8a894",
  "stone-light": "#efe3c8",
  "stone-shade": "#7a6a8a",
  "terracotta": "#e0663a",
  "terracotta-light": "#ffb07a",
  "terracotta-shade": "#a8344a",
  "wire": "#3a2f5a",
  "wire-light": "#6a5a8a",
  "wire-shade": "#24204a",
  "white": "#f7f3ea",
  "white-light": "#ffffff",
  "white-shade": "#d8c8e0",
  "rust": "#d9631a",
  "rust-light": "#ff9a3c",
  "rust-shade": "#a8401f",
  "moss": "#6aa832",
  "moss-light": "#a8d84a",
  "moss-shade": "#3a7a3a",
  "ink": "#2a1f3d",
  "navy": "#2c4f9e",
  "navy-light": "#5a86d6",
  "navy-shade": "#2a2f72",
};

/** A creature with one toned box per colour, side by side, then `extra` (texture layers or more parts), and a face. */
const paletteModule = (id: string, colours: string[], extra = "") => `
export const meta = { id: "${id}", name: "${id}", object: "a test shelf", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  ${JSON.stringify(colours)}.forEach((colour, i) => {
    const box = kit.box(0.04, 0.16, 0.04, colour);
    box.name = "box-" + i;
    box.position.set((i - ${(colours.length - 1) / 2}) * 0.05, 0.08, 0);
    root.add(box);
  });
  kit.tone(root);
  ${extra}
  root.add(kit.face({ y: 0.12, z: 0.021 }));
  return root;
}
`;

const V21_HUES = Object.keys(V21_PALETTE).filter((name) => `${name}-shade` in V21_PALETTE);

const sameColour = (image: Image, i: number, rgb: number[]) => [0, 1, 2].every((c) => image.rgb[i * 3 + c] === rgb[c]);
const countColour = (image: Image, rgb: number[]) => {
  let n = 0;
  for (let i = 0; i < image.width * image.height; i++) if (sameColour(image, i, rgb)) n++;
  return n;
};
const hexRgb = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const INK = hexRgb(STYLE.palette.ink);

type Rect = { x: number; y: number; w: number; h: number };
type SpriteSheet = {
  size: [number, number];
  directions: string[];
  anchor: [number, number];
  clips: Record<string, { fps: number; loop: boolean; frames: Rect[][] }>;
};

/** One frame of a sprite sheet as its own image. */
function crop(sheet: Image, { x, y, w, h }: Rect): Image {
  const rgb = new Uint8Array(w * h * 3);
  const alpha = new Uint8Array(w * h);
  for (let row = 0; row < h; row++) {
    for (let column = 0; column < w; column++) {
      const from = (y + row) * sheet.width + x + column;
      rgb.set(sheet.rgb.subarray(from * 3, from * 3 + 3), (row * w + column) * 3);
      alpha[row * w + column] = sheet.alpha[from];
    }
  }
  return { width: w, height: h, rgb, alpha };
}

/** The rows a frame's opaque pixels span, top and bottom. */
function opaqueRows(frame: Image): [number, number] {
  let [top, bottom] = [Infinity, -Infinity];
  for (let i = 0; i < frame.width * frame.height; i++) {
    if (!frame.alpha[i]) continue;
    const row = Math.floor(i / frame.width);
    [top, bottom] = [Math.min(top, row), Math.max(bottom, row)];
  }
  return [top, bottom];
}

const samePixels = (a: Image, b: Image) => Buffer.from(a.rgb).equals(Buffer.from(b.rgb)) && Buffer.from(a.alpha).equals(Buffer.from(b.alpha));

describe("creature pipeline v3 (#98)", () => {
  it(
    "ink outline in GLBs: with style.outline.enabled, bake adds an inverted-hull outline to every mesh except faces and glow, budgeted apart from the model, and the viro check still passes",
    async () => {
      const root = workspace({ outlined: OUTLINED }, OUTLINE_STYLE);
      const plain = workspace({ outlined: OUTLINED });
      npmRun(root, "creatures:build");
      npmRun(plain, "creatures:build");
      npmRun(root, "creatures:check");
      npmRun(plain, "creatures:check");

      const withOutline = report(root).creatures[0] as ReportEntry & { triangles: number; outlineTriangles: number };
      const without = report(plain).creatures[0] as ReportEntry & { triangles: number; outlineTriangles: number };
      expect(withOutline.triangles).toBe(without.triangles);
      expect(withOutline.outlineTriangles).toBe(12);
      expect(without.outlineTriangles).toBe(0);
      expect(withOutline.checks.find((c) => c.name === "viro")?.pass).toBe(true);
      expect(withOutline.pass, JSON.stringify(withOutline.checks)).toBe(true);

      const triangles = await glbTriangles(out(root, "outlined.glb"), OUTLINE_STYLE.palette);
      const hull = triangles.filter((t) => t.node === "outline");
      expect(hull).toHaveLength(12);
      expect(new Set(hull.map((t) => t.colour))).toEqual(new Set(["ink"]));
      const body = bounds(triangles.filter((t) => t.node === "body" && t.colour === "orange"));
      const rim = bounds(hull);
      for (let k = 0; k < 3; k++) {
        expect(rim.min[k]).toBeLessThan(body.min[k]);
        expect(rim.max[k]).toBeGreaterThan(body.max[k]);
        expect(body.min[k] - rim.min[k]).toBeLessThanOrEqual(0.003 + 1e-6);
      }
      const volume = hull.reduce((sum, { points: [a, b, c] }) => {
        const cross = [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]];
        return sum + (a[0] * cross[0] + a[1] * cross[1] + a[2] * cross[2]) / 6;
      }, 0);
      expect(volume).toBeLessThan(0);
    },
    SLOW,
  );

  it(
    "ink outline in renders: the hero PNG and sheet get a crisp outline-coloured rim, as thick in pixels as style.json says",
    () => {
      const thick = workspace({ outlined: OUTLINED }, OUTLINE_STYLE);
      const thin = workspace({ outlined: OUTLINED }, thinOutline);
      const none = workspace({ outlined: OUTLINED });
      for (const root of [thick, thin, none]) npmRun(root, "creatures:build");
      const inked = (root: string, file: string) => countColour(decodePng(new Uint8Array(readFileSync(out(root, file)))), INK);

      expect(inked(thin, "outlined.png")).toBeGreaterThan(100);
      expect(inked(thin, "outlined.png")).toBeGreaterThan(10 * inked(none, "outlined.png"));
      expect(inked(thick, "outlined.png")).toBeGreaterThan(2 * inked(thin, "outlined.png"));
      expect(inked(thin, "outlined-sheet.png")).toBeGreaterThan(10 * inked(none, "outlined-sheet.png"));
    },
    SLOW,
  );

  it(
    "animation: a module's named clips keyframe part groups' position, rotation and scale at a set fps, looping or one-shot, and play back deterministically",
    () => {
      const root = workspace({ hopper: HOPPER, "lost-part": LOST_PART });
      const run = npmRun(root, "creatures:sprites", "hopper");
      expect(run.code, run.stdout + run.stderr).toBe(0);
      const sheet = decodePng(new Uint8Array(readFileSync(out(root, "hopper-sprites.png"))));
      const meta: SpriteSheet = JSON.parse(readFileSync(out(root, "hopper-sprites.json"), "utf8"));
      expect(meta.clips.bob).toMatchObject({ fps: 8, loop: true });
      expect(meta.clips.squash).toMatchObject({ fps: 12, loop: false });
      const frame = (clip: string, f: number, direction = 0) => crop(sheet, meta.clips[clip].frames[direction][f]);

      // A loop samples t = i / frames: bob is at its top at frame 2. Its body is at the same height at frames 1 and 3,
      // so they differ only through the arm's phase offset (follow-through).
      expect(opaqueRows(frame("bob", 2))[0]).toBeLessThan(opaqueRows(frame("bob", 0))[0]);
      expect(opaqueRows(frame("bob", 2))[1]).toBeLessThan(opaqueRows(frame("bob", 0))[1]);
      expect(samePixels(frame("bob", 1), frame("bob", 3))).toBe(false);
      // A one-shot runs from its first key to its last: squash is flattest in the middle and back at rest at the end.
      // Squash shows as shape (height over width): from the 3/4 camera the widened top face adds height of its own.
      const aspect = (image: Image) => {
        const [top, bottom] = opaqueRows(image);
        const columns = Array.from({ length: image.width }, (_, x) => x).filter((x) =>
          Array.from({ length: image.height }, (_, y) => image.alpha[y * image.width + x]).some(Boolean),
        );
        return (bottom - top) / (columns[columns.length - 1] - columns[0]);
      };
      expect(aspect(frame("squash", 1))).toBeLessThan(aspect(frame("squash", 0)) * 0.75);
      expect(samePixels(frame("squash", 2), frame("squash", 0))).toBe(true);

      const again = workspace({ hopper: HOPPER });
      npmRun(again, "creatures:sprites", "hopper");
      expect(readFileSync(out(again, "hopper-sprites.png")).equals(readFileSync(out(root, "hopper-sprites.png")))).toBe(true);

      const lost = npmRun(root, "creatures:sprites", "lost-part");
      expect(lost.code).not.toBe(0);
      expect(lost.stdout + lost.stderr).toMatch(/extra-tail/);

      // Parts follow the rig convention in design/ANIMATION.md, so #118 can export the same clips as glTF channels.
      writeFileSync(path.join(root, "design/creatures/src/lost-part.mjs"), LOST_PART.replace('"extra-tail"', "tail"));
      const unnamed = npmRun(root, "creatures:sprites", "lost-part");
      expect(unnamed.code).not.toBe(0);
      expect(unnamed.stdout + unnamed.stderr).toMatch(/extra-<name>/);
    },
    SLOW,
  );

  it(
    "sprite sheets: creatures:sprites renders every clip in 8 directions at 32×32 px with the outline and nearest pixels, into out/<id>-sprites.png and a JSON of frame rects, byte for byte the same each time",
    () => {
      const root = workspace({ hopper: HOPPER });
      const first = npmRun(root, "creatures:sprites", "hopper");
      expect(first.code, first.stdout + first.stderr).toBe(0);
      const png = readFileSync(out(root, "hopper-sprites.png"));
      const json = readFileSync(out(root, "hopper-sprites.json"));
      const sheet = decodePng(new Uint8Array(png));
      const meta: SpriteSheet = JSON.parse(json.toString("utf8"));

      expect(meta.size).toEqual([32, 32]);
      expect(meta.directions).toHaveLength(8);
      expect(Object.keys(meta.clips)).toEqual(["bob", "squash"]);
      expect(sheet.width).toBe(4 * 32);
      expect(sheet.height).toBe(2 * 8 * 32);
      const rects = Object.values(meta.clips).flatMap((clip) => clip.frames.flat());
      expect(rects).toHaveLength(8 * 4 + 8 * 3);
      expect(new Set(rects.map((r) => `${r.x},${r.y}`)).size).toBe(rects.length);
      for (const { x, y, w, h } of rects) {
        expect([w, h]).toEqual([32, 32]);
        expect(x + w).toBeLessThanOrEqual(sheet.width);
        expect(y + h).toBeLessThanOrEqual(sheet.height);
      }
      for (const clip of Object.values(meta.clips)) expect(clip.frames).toHaveLength(8);

      expect(new Set(sheet.alpha)).toEqual(new Set([0, 255]));
      for (const rect of rects) {
        const frame = crop(sheet, rect);
        expect(frame.alpha.some(Boolean)).toBe(true);
        for (const corner of [0, 31, 32 * 31, 32 * 32 - 1]) expect(frame.alpha[corner]).toBe(0);
        for (let i = 0; i < 32 * 32; i++) {
          if (!frame.alpha[i]) continue;
          const [x, y] = [i % 32, Math.floor(i / 32)];
          const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !frame.alpha[(y + dy) * 32 + x + dx]);
          if (edge) expect(sameColour(frame, i, INK), `rim pixel ${x},${y}`).toBe(true);
        }
      }
      const south = crop(sheet, meta.clips.bob.frames[0][0]);
      const north = crop(sheet, meta.clips.bob.frames[4][0]);
      expect(samePixels(south, north)).toBe(false);

      npmRun(root, "creatures:sprites", "hopper");
      expect(readFileSync(out(root, "hopper-sprites.png")).equals(png)).toBe(true);
      expect(readFileSync(out(root, "hopper-sprites.json")).equals(json)).toBe(true);
    },
    SLOW,
  );

  it(
    "palette check (AGENTS.md P3): creatures:check fails, naming the entry, on grey, near-black or unshifted shades, on grime and scuffs, and on ink or grey textures or ink outside the face; the v2.1 palette passes",
    () => {
      const root = workspace(
        {
          "good-paint": paletteModule("good-paint", ["plum"], `kit.texture(root, "dots", { colour: "yellow" });\n  kit.texture(root, "specks", { colour: "white", size: 0.012 });`),
          "grey-shade": paletteModule("grey-shade", ["slate"]),
          "dark-shade": paletteModule("dark-shade", ["coal"]),
          "flat-shade": paletteModule("flat-shade", ["flat"]),
          grimy: paletteModule("grimy", ["plum"], `kit.texture(root, "grime", { colour: "plum-shade" });`),
          scuffed: paletteModule("scuffed", ["plum"], `kit.texture(root, "scuffs", { colour: "plum-light" });`),
          "ink-texture": paletteModule("ink-texture", ["plum"], `kit.texture(root, "grain", { colour: "ink" });`),
          "grey-texture": paletteModule("grey-texture", ["plum"], `kit.texture(root, "dots", { colour: "stone" });`),
          "ink-body": paletteModule("ink-body", ["plum"], `const boot = kit.box(0.03, 0.02, 0.04, "ink");\n  boot.position.y = 0.01;\n  root.add(boot);`),
        },
        PALETTE_STYLE,
      );
      npmRun(root, "creatures:build");
      const checked = npmRun(root, "creatures:check");
      expect(checked.code).not.toBe(0);
      const palette = (id: string) => (entry(root, id).checks as (Check & { message: string })[]).find((c) => c.name === "palette");

      expect(palette("good-paint"), JSON.stringify(palette("good-paint"))).toMatchObject({ pass: true });
      for (const [id, named] of [
        ["grey-shade", "slate-shade"],
        ["dark-shade", "coal-shade"],
        ["flat-shade", "flat-shade"],
        ["grimy", "grime"],
        ["scuffed", "scuffs"],
        ["ink-texture", "ink"],
        ["grey-texture", "stone"],
        ["ink-body", "ink"],
      ]) {
        const check = palette(id);
        expect(check?.pass, id).toBe(false);
        expect(check?.message, id).toContain(named);
      }

      const v21 = workspace(
        { "v21-ramps": paletteModule("v21-ramps", V21_HUES, `kit.texture(root, "dots", { colour: "yellow-light" });`) },
        { ...PALETTE_STYLE, palette: V21_PALETTE },
      );
      npmRun(v21, "creatures:build");
      npmRun(v21, "creatures:check");
      const v21Check = (entry(v21, "v21-ramps").checks as (Check & { message: string })[]).find((c) => c.name === "palette");
      expect(v21Check, JSON.stringify(v21Check)).toMatchObject({ pass: true });
    },
    SLOW,
  );

  it(
    "lighting for painted art: renders use a high ambient and a soft key from kit.tone's upper front-right, with no near-black terminator, and the gallery uses the same",
    async () => {
      const root = workspace({ ball: BALL });
      npmRun(root, "creatures:build");
      const front = crop(decodePng(new Uint8Array(readFileSync(out(root, "ball-sheet.png")))), { x: 0, y: 0, w: 160, h: 160 });
      const background = hexRgb(STYLE.render.background);
      const luminance = (i: number) => {
        const [r, g, b] = linear(`#${texel(front, i)}`);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      // The ball's inside only: its rim pixels are anti-aliased into the (lighter) background, so they aren't paint.
      const outside = (i: number) => i < 0 || i >= 160 * 160 || sameColour(front, i, background);
      const ball: { i: number; l: number }[] = [];
      for (let i = 0; i < 160 * 160; i++) {
        if ([i, i - 1, i + 1, i - 160, i + 160].some(outside)) continue;
        ball.push({ i, l: luminance(i) });
      }
      const levels = ball.map((p) => p.l).sort((a, b) => a - b);
      const [darkest, brightest] = [levels[Math.floor(levels.length * 0.02)], levels[levels.length - 1]];
      expect(darkest / brightest).toBeGreaterThan(0.6);

      const centre = ball.reduce((sum, { i }) => [sum[0] + (i % 160), sum[1] + Math.floor(i / 160)], [0, 0]).map((v) => v / ball.length);
      const lit = ball.filter((p) => p.l >= levels[Math.floor(levels.length * 0.95)]);
      const spot = lit.reduce((sum, { i }) => [sum[0] + (i % 160), sum[1] + Math.floor(i / 160)], [0, 0]).map((v) => v / lit.length);
      expect(spot[0]).toBeGreaterThan(centre[0]);
      expect(spot[1]).toBeLessThan(centre[1]);

      const { base } = await startGallery(root);
      const html = await (await fetch(new URL("gallery/index.html", base))).text();
      const lighting = JSON.parse((/data-lighting="([^"]+)"/.exec(html)?.[1] ?? "{}").replaceAll("&quot;", '"'));
      expect(lighting.ambient).toBeGreaterThanOrEqual(0.7);
      expect(lighting.key.strength).toBeLessThanOrEqual(0.4);
      const key = lighting.key.direction as number[];
      const length = Math.hypot(0.35, 0.8, 0.5);
      expect(near(key.map((v) => v / Math.hypot(...key)), [0.35 / length, 0.8 / length, 0.5 / length], 1e-3)).toBe(true);
    },
    SLOW,
  );
});

// ---- No single-pixel noise (#98, AGENTS.md P3, STYLE rule 14) -----------------------------------------------------

/** A toned box with one texture layer, for reading a pattern off its texture. */
const layered = (id: string, layer: string) => `
export const meta = { id: "${id}", name: "${id}", object: "a test box", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = kit.box(0.12, 0.16, 0.1, "orange");
  body.position.y = 0.08;
  kit.texture(body, ${layer});
  root.add(kit.tone(body), kit.face({ y: 0.11, z: 0.05 }));
  return root;
}
`;

/** The overlay's 4-connected regions on a repeating tile, as their sizes in texels. */
function regions(mask: boolean[], n: number): number[] {
  const seen = new Uint8Array(n * n);
  const sizes: number[] = [];
  for (let start = 0; start < n * n; start++) {
    if (!mask[start] || seen[start]) continue;
    let size = 0;
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const at = stack.pop()!;
      size++;
      const [x, y] = [at % n, Math.floor(at / n)];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = ((y + dy + n) % n) * n + ((x + dx + n) % n);
        if (mask[next] && !seen[next]) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    sizes.push(size);
  }
  return sizes;
}

describe("creature pipeline v3: no single-pixel noise (#98)", () => {
  it(
    "the palette check fails a texture layer that uses grain or a feature size under 0.012 m, and the patches pattern paints a few large, clean-edged, seeded blobs that pass",
    async () => {
      const root = workspace(
        {
          grainy: layered("grainy", `"grain", { colour: "yellow" }`),
          "tiny-specks": layered("tiny-specks", `"specks", { colour: "yellow", size: 0.006 }`),
          patchy: layered("patchy", `"patches", { colour: "yellow" }`),
        },
        TEXTURE_STYLE,
      );
      const built = npmRun(root, "creatures:build");
      expect(rows(built.stdout).patchy, built.stdout).toBeDefined();
      npmRun(root, "creatures:check");
      const palette = (id: string) => (entry(root, id).checks as (Check & { message: string })[]).find((c) => c.name === "palette");

      expect(palette("grainy")?.pass).toBe(false);
      expect(palette("grainy")?.message).toContain("grain");
      expect(palette("tiny-specks")?.pass).toBe(false);
      expect(palette("tiny-specks")?.message).toContain("0.012");
      expect(palette("patchy"), JSON.stringify(palette("patchy"))).toMatchObject({ pass: true });

      const textured = (await primitives(out(root, "patchy.glb"))).filter((p) => p.texture);
      expect(textured).toHaveLength(3);
      for (const { texture } of textured) {
        const image = texture!;
        const mask = overlay(image);
        const blobs = regions(mask, image.width);
        expect(blobs.length, "some patches").toBeGreaterThan(0);
        expect(blobs.length, "a few patches, not noise").toBeLessThanOrEqual(24);
        expect(Math.min(...blobs), "no tiny fragments").toBeGreaterThanOrEqual(16);
        const isolated = mask.filter((on, at) => {
          if (!on) return false;
          const [x, y, n] = [at % image.width, Math.floor(at / image.width), image.width];
          return ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => mask[((y + dy + n) % n) * n + ((x + dx + n) % n)]);
        });
        expect(isolated, "no lone texels").toHaveLength(0);
        const colours = new Set(Array.from({ length: image.width * image.height }, (_, i) => texel(image, i)));
        expect(colours.size, "flat painted steps, no dithering").toBeLessThanOrEqual(3);
      }

      const again = workspace({ patchy: layered("patchy", `"patches", { colour: "yellow" }`) }, TEXTURE_STYLE);
      npmRun(again, "creatures:build");
      expect(readFileSync(out(again, "patchy.glb")).equals(readFileSync(out(root, "patchy.glb")))).toBe(true);
    },
    SLOW,
  );
});

// ---- Creature rigs and animation (#118) -------------------------------------------------------------------------

// A rigged creature (design/ANIMATION.md): body, a head with the face on it, and arms with forearms at the elbows.
const rigged = (id: string, extra = "") => `
export const meta = { id: "${id}", name: "Rigged", object: "a test bot", family: "oddity", notes: "" };
${extra}
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = "body";
  const torso = kit.box(0.1, 0.12, 0.08, "orange");
  torso.position.y = 0.06;
  const belly = kit.box(0.06, 0.04, 0.02, "orange");
  belly.position.set(0, 0.05, 0.045);
  body.add(torso, belly);
  const head = new THREE.Group();
  head.name = "head";
  head.position.y = 0.12;
  const skull = kit.box(0.08, 0.06, 0.07, "sky");
  skull.position.y = 0.03;
  head.add(skull, kit.face({ y: 0.03, z: 0.036 }));
  body.add(head);
  for (const [side, sign] of [["l", -1], ["r", 1]]) {
    const arm = new THREE.Group();
    arm.name = "arm-" + side;
    arm.position.set(sign * 0.05, 0.1, 0);
    const upper = kit.box(0.03, 0.012, 0.012, "sky");
    upper.position.x = sign * 0.015;
    const forearm = new THREE.Group();
    forearm.name = "forearm-" + side;
    forearm.position.x = sign * 0.03;
    const lower = kit.box(0.03, 0.01, 0.01, "sky");
    lower.position.x = sign * 0.015;
    forearm.add(lower);
    arm.add(upper, forearm);
    body.add(arm);
  }
  root.add(body);
  return root;
}
`;

// A creature on legs, with knees: leg-* at the hips and shin-* below them, reaching the ground.
const LEGGED = `
export const meta = { id: "legged", name: "Legged", object: "a test walker", family: "oddity", notes: "" };
export const sprites = { clips: ["walk"] };
export const clips = {
  walk: { frames: 4, loop: true, tracks: { "shin-l": [{ at: 0, rotation: [0, 0, 0] }, { at: 0.5, rotation: [0.6, 0, 0] }, { at: 1, rotation: [0, 0, 0] }] } },
};
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = "body";
  const torso = kit.box(0.1, 0.1, 0.08, "orange");
  torso.position.y = 0.11;
  body.add(torso, kit.face({ y: 0.12, z: 0.041 }));
  for (const [side, sign] of [["l", -1], ["r", 1]]) {
    const leg = new THREE.Group();
    leg.name = "leg-" + side;
    leg.position.set(sign * 0.025, 0.06, 0);
    const thigh = kit.box(0.02, 0.03, 0.02, "sky");
    thigh.position.y = -0.015;
    const shin = new THREE.Group();
    shin.name = "shin-" + side;
    shin.position.y = -0.03;
    const calf = kit.box(0.02, 0.03, 0.02, "sky");
    calf.position.y = -0.015;
    shin.add(calf);
    leg.add(thigh, shin);
    body.add(leg);
  }
  root.add(body);
  return root;
}
`;

// A forearm that isn't under its arm: the rig convention puts the elbow inside the arm.
const LOOSE_ELBOW = rigged("loose-elbow").replace("arm.add(upper, forearm);", "arm.add(upper);\n    body.add(forearm);");

const motionOf = (id: string, motion: string) => rigged(id, `export const motion = ${motion};`);
const withClips = (id: string, clips: string) => rigged(id, `export const clips = ${clips};`);

const FLOATY = withClips("floaty", `{ idle: { frames: 10, loop: true, tracks: { body: [{ at: 0, position: [0, 0, 0] }, { at: 0.5, position: [0, 0.05, 0] }, { at: 1, position: [0, 0, 0] }] } } }`);
const BLOATED = withClips("bloated", `{ react: { frames: 6, loop: false, tracks: { body: [{ at: 0, scale: [1, 1, 1] }, { at: 0.5, scale: [1.4, 1.4, 1] }, { at: 1, scale: [1, 1, 1] }] } } }`);
const JUMPER = withClips("jumper", `{ idle: { frames: 10, loop: true, jumps: [[0.1, 0.9]], tracks: { body: [{ at: 0, position: [0, 0, 0] }, { at: 0.5, position: [0, 0.05, 0] }, { at: 1, position: [0, 0, 0] }] } } }`);
const SHORT_REACT = withClips("short-react", `{ react: { frames: 6, loop: false, tracks: { body: [{ at: 0, squash: 1 }, { at: 0.5, squash: 0.9 }, { at: 1, squash: 1 }] } } }`);

// Clips for per-clip sprite framing: a gentle idle and run, and a cheer with a big jump.
const CHEERFUL = rigged(
  "cheerful",
  `export const sprites = { clips: ["idle", "run", "cheer"] };
export const clips = {
  idle: { frames: 4, loop: true, tracks: { body: [{ at: 0, squash: 1 }, { at: 0.5, squash: 1.04 }, { at: 1, squash: 1 }] } },
  run: { frames: 4, loop: true, tracks: { body: [{ at: 0, position: [0, 0, 0] }, { at: 0.5, position: [0, 0.01, 0] }, { at: 1, position: [0, 0, 0] }] } },
  cheer: { frames: 6, loop: false, jumps: [[0.1, 0.9]], tracks: { body: [{ at: 0, position: [0, 0, 0] }, { at: 0.5, position: [0, 0.2, 0] }, { at: 1, position: [0, 0, 0] }] } },
};`,
);

type Channel = { node: string; path: string; times: number[]; values: number[][] };
type Clip = { name: string; extras: Record<string, unknown>; channels: Channel[] };

/** A GLB's node tree (name → parent name, translation, primitive count) and its animations, read back. */
async function glbRig(file: string) {
  const doc = await new NodeIO().readBinary(new Uint8Array(readFileSync(file)));
  const root = doc.getRoot();
  const nodes = new Map<string, { parent: string | null; translation: number[]; primitives: number }>();
  for (const scene of root.listScenes()) {
    const visit = (node: import("@gltf-transform/core").Node, parent: string | null) => {
      nodes.set(node.getName(), { parent, translation: node.getTranslation(), primitives: node.getMesh()?.listPrimitives().length ?? 0 });
      for (const child of node.listChildren()) visit(child, node.getName());
    };
    for (const node of scene.listChildren()) visit(node, null);
  }
  const clips: Clip[] = root.listAnimations().map((animation) => ({
    name: animation.getName(),
    extras: animation.getExtras(),
    channels: animation.listChannels().map((channel) => {
      const sampler = channel.getSampler()!;
      const input = sampler.getInput()!;
      const output = sampler.getOutput()!;
      return {
        node: channel.getTargetNode()!.getName(),
        path: channel.getTargetPath()!,
        times: Array.from({ length: input.getCount() }, (_, i) => input.getScalar(i)),
        values: Array.from({ length: output.getCount() }, (_, i) => output.getElement(i, [])),
      };
    }),
  }));
  const morphs = root.listMeshes().some((mesh) => mesh.listPrimitives().some((primitive) => primitive.listTargets().length));
  return { nodes, clips, skins: root.listSkins().length, morphs };
}

const channelOf = (clip: Clip | undefined, node: string, path: string) => clip?.channels.find((c) => c.node === node && c.path === path);
const RIG_PARTS = ["body", "head", "face", "eyes", "arm-l", "arm-r", "forearm-l", "forearm-r"];

// Two rig parts sharing one toned, textured hue: each tone's painted texture is the same, so it is one material.
const TEXTURED_RIG = `
export const meta = { id: "textured-rig", name: "Textured Rig", object: "a test bot", family: "oddity", notes: "" };
export default function build({ THREE, kit }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = "body";
  const torso = kit.texture(kit.box(0.1, 0.12, 0.08, "orange"), "specks", { colour: "white", strength: 1, size: 0.012 });
  torso.position.y = 0.06;
  body.add(kit.tone(torso));
  const head = new THREE.Group();
  head.name = "head";
  head.position.y = 0.12;
  const skull = kit.texture(kit.box(0.08, 0.06, 0.07, "orange"), "specks", { colour: "white", strength: 1, size: 0.012 });
  skull.position.y = 0.03;
  head.add(kit.tone(skull), kit.face({ y: 0.03, z: 0.036 }));
  body.add(head);
  root.add(body);
  return root;
}
`;

// Sprite clips: a rigged module that overrides only idle and adds a sprite-only wave, and one that picks two clips.
const ONLY_IDLE = withClips(
  "only-idle",
  `{ idle: { frames: 4, loop: true, tracks: { body: [{ at: 0, squash: 1 }, { at: 0.5, squash: 1.04 }, { at: 1, squash: 1 }] } }, wave: { frames: 2, loop: true, tracks: { "arm-l": [{ at: 0, rotation: [0, 0, 0] }, { at: 0.5, rotation: [0, 0, 0.5] }] } } }`,
);
const PICKY = rigged(
  "picky",
  `export const clips = { run: { frames: 4, loop: true, tracks: { body: [{ at: 0, position: [0, 0, 0] }, { at: 0.5, position: [0, 0.01, 0] }, { at: 1, position: [0, 0, 0] }] } } };
export const sprites = { clips: ["run", "react"] };`,
);
// The textured rig's sprites, popout only: its first frame has the body at scale 0.
const HIDDEN_START = TEXTURED_RIG.replace("export default", 'export const sprites = { clips: ["popout"] };\nexport default');

describe("creature rigs and animation (#118)", () => {
  it(
    "rig: bake keeps a module's named rig parts as glTF nodes with their pivots, merged by material within each part; a module without rig parts builds as before",
    async () => {
      const root = workspace({ rigged: rigged("rigged"), "good-blob": GOOD_BLOB });
      const built = npmRun(root, "creatures:build");
      expect(rows(built.stdout).rigged?.result, built.stdout).toBe("PASS");

      const { nodes } = await glbRig(out(root, "rigged.glb"));
      for (const part of RIG_PARTS) expect(nodes.has(part), part).toBe(true);
      expect(nodes.get("body")?.parent).toBe("rigged");
      expect(nodes.get("head")?.parent).toBe("body");
      expect(nodes.get("face")?.parent).toBe("head");
      expect(nodes.get("forearm-l")?.parent).toBe("arm-l");
      expect(near(nodes.get("head")!.translation, [0, 0.12, 0])).toBe(true);
      expect(near(nodes.get("arm-l")!.translation, [-0.05, 0.1, 0])).toBe(true);
      expect(near(nodes.get("forearm-r")!.translation, [0.03, 0, 0])).toBe(true);
      expect(nodes.get("body")?.primitives).toBe(1);

      const plain = await glbRig(out(root, "good-blob.glb"));
      expect([...plain.nodes.keys()]).toEqual(["good-blob", "body", "face"]);
      expect(plain.clips).toEqual([]);
    },
    SLOW,
  );

  it(
    "clip library: idle, popout, happy and react for whichever rig parts a creature has, preserving volume, with anticipation, overshoot, settle and lagging secondary parts, tuned by export const motion and overridable",
    async () => {
      const root = workspace({ rigged: rigged("rigged"), slow: motionOf("slow", "{ tempo: 0.7 }"), big: motionOf("big", "{ amplitude: 1.5 }"), "short-react": SHORT_REACT });
      npmRun(root, "creatures:build");
      const { clips } = await glbRig(out(root, "rigged.glb"));
      expect(clips.map((clip) => clip.name).sort()).toEqual(["happy", "idle", "popout", "react"]);
      const clip = (name: string, list = clips) => list.find((c) => c.name === name)!;
      for (const { channels } of clips) {
        for (const { node } of channels) expect(RIG_PARTS, node).toContain(node);
        expect(channels.some((c) => c.node === "body"), "the body moves").toBe(true);
      }
      expect(clip("happy").channels.some((c) => c.node === "arm-l")).toBe(true);

      // Squash and stretch keep the body's volume.
      for (const { channels } of clips) {
        for (const [sx, sy, sz] of channelOf({ name: "", extras: {}, channels }, "body", "scale")?.values ?? []) {
          if (Math.abs(sx - sy) > 1e-3) expect(Math.abs(sx * sy * sz - 1)).toBeLessThan(0.01);
        }
      }
      // Pop-out: it grows in from nothing, squashes in anticipation, stretches past 1.2, then settles at rest.
      const pop = channelOf(clip("popout"), "body", "scale")!.values.map(([, y]) => y);
      expect(pop[0]).toBeLessThan(0.05);
      const grown = pop.findIndex((y) => y > 0.95);
      const squash = pop.findIndex((y, i) => i > grown && y < 0.8);
      const stretch = pop.findIndex((y, i) => i > squash && y > 1.2);
      expect(grown).toBeGreaterThan(0);
      expect(squash).toBeGreaterThan(grown);
      expect(stretch).toBeGreaterThan(squash);
      expect(pop.at(-1)).toBeCloseTo(1, 3);
      // Secondary parts lag the body by 2–4 frames: the arm swings to its widest after the body hops highest.
      const hop = channelOf(clip("happy"), "body", "translation")!.values.map(([, y]) => y);
      const swing = channelOf(clip("happy"), "arm-l", "rotation")!.values.map(([x, y, z]) => Math.hypot(x, y, z));
      const lag = swing.indexOf(Math.max(...swing)) - hop.indexOf(Math.max(...hop));
      expect(lag).toBeGreaterThanOrEqual(2);
      expect(lag).toBeLessThanOrEqual(4);

      const length = (list: Clip[], name: string) => Math.max(...clip(name, list).channels.flatMap((c) => c.times));
      const slow = (await glbRig(out(root, "slow.glb"))).clips;
      expect(length(slow, "idle") / length(clips, "idle")).toBeGreaterThan(1.3);
      const big = (await glbRig(out(root, "big.glb"))).clips;
      const peak = (list: Clip[]) => Math.max(...channelOf(clip("popout", list), "body", "scale")!.values.map(([, y]) => y));
      expect(peak(big)).toBeGreaterThan(peak(clips));
      const short = (await glbRig(out(root, "short-react.glb"))).clips;
      expect(length(short, "react")).toBeCloseTo(5 / 30, 3);
      expect(length(clips, "react")).toBeGreaterThan(0.25);
    },
    SLOW,
  );

  it(
    "glTF export: clips are TRS animation channels on part nodes, named idle, popout, happy and react, sampled at 30 fps, with no skins or morph targets; the viro check allows exactly these and the validator reports no errors",
    async () => {
      const root = workspace({ rigged: rigged("rigged") });
      npmRun(root, "creatures:build");
      const first = readFileSync(out(root, "rigged.glb"));
      const rig = await glbRig(out(root, "rigged.glb"));
      expect(rig.skins).toBe(0);
      expect(rig.morphs).toBe(false);
      for (const { channels } of rig.clips) {
        for (const { path: target, times } of channels) {
          expect(["translation", "rotation", "scale"]).toContain(target);
          expect(times[0]).toBe(0);
          for (const t of times) expect(Math.abs(t * 30 - Math.round(t * 30))).toBeLessThan(1e-3);
        }
      }

      // The same bytes every time.
      npmRun(root, "creatures:build", "rigged");
      expect(readFileSync(out(root, "rigged.glb")).equals(first)).toBe(true);

      // A GLB with an animation the app doesn't know fails the viro check, naming it.
      const doc = await new NodeIO().readBinary(new Uint8Array(first));
      doc.getRoot().listAnimations()[0].setName("dance");
      writeFileSync(out(root, "dancer.glb"), await new NodeIO().writeBinary(doc));
      npmRun(root, "creatures:check");
      const checks = (id: string) => entry(root, id).checks as (Check & { message: string })[];
      expect(checks("rigged").find((c) => c.name === "viro")?.pass).toBe(true);
      expect(checks("rigged").find((c) => c.name === "validator")?.pass).toBe(true);
      const dancer = checks("dancer").find((c) => c.name === "viro");
      expect(dancer?.pass).toBe(false);
      expect(dancer?.message).toContain("dance");
    },
    SLOW,
  );

  it(
    "motion check: fails when a clip's feet leave the ground outside a jump, or when squash and stretch don't preserve volume within 10%",
    () => {
      const root = workspace({ rigged: rigged("rigged"), floaty: FLOATY, bloated: BLOATED, jumper: JUMPER, "good-blob": GOOD_BLOB });
      npmRun(root, "creatures:build");
      npmRun(root, "creatures:check");
      const motion = (id: string) => (entry(root, id).checks as (Check & { message: string })[]).find((c) => c.name === "motion");
      expect(motion("rigged"), JSON.stringify(motion("rigged"))).toMatchObject({ pass: true });
      expect(motion("jumper"), JSON.stringify(motion("jumper"))).toMatchObject({ pass: true });
      expect(motion("good-blob")).toMatchObject({ pass: true });
      expect(motion("floaty")?.pass).toBe(false);
      expect(motion("floaty")?.message).toMatch(/idle/);
      expect(motion("floaty")?.message).toMatch(/ground/);
      expect(motion("bloated")?.pass).toBe(false);
      expect(motion("bloated")?.message).toMatch(/react/);
      expect(motion("bloated")?.message).toMatch(/volume/);
    },
    SLOW,
  );

  it(
    "gallery: the full-screen view has clip buttons and plays the creature's clips, offline on 127.0.0.1",
    async () => {
      const root = workspace({ rigged: rigged("rigged") });
      npmRun(root, "creatures:build");
      const { base } = await startGallery(root);
      expect(base.hostname).toBe("127.0.0.1");
      const html = await (await fetch(new URL("gallery/index.html", base))).text();
      const dialog = /<dialog[^>]*id="viewer"[\s\S]*?<\/dialog>/.exec(html)?.[0] ?? "";
      expect(dialog).toMatch(/class="clips"/);
      const glb = /data-glb="([^"]+)"/.exec(card(html, "rigged"))?.[1];
      const model = Buffer.from(await (await fetch(new URL(glb!, new URL("gallery/index.html", base)))).arrayBuffer());
      const doc = await new NodeIO().readBinary(new Uint8Array(model));
      expect(doc.getRoot().listAnimations().map((a) => a.getName()).sort()).toEqual(["happy", "idle", "popout", "react"]);
    },
    SLOW,
  );

  it(
    "joints: forearm-l/-r under arm-* and shin-l/-r under leg-* work for clips, sprites and glTF; a joint outside its limb errors",
    async () => {
      const root = workspace({ legged: LEGGED, "loose-elbow": LOOSE_ELBOW });
      const built = npmRun(root, "creatures:build");
      expect(rows(built.stdout).legged, built.stdout).toBeDefined();
      expect(built.stdout).toMatch(/^loose-elbow\s+ERROR\s+.*forearm-l/m);
      const { nodes, clips } = await glbRig(out(root, "legged.glb"));
      expect(nodes.get("shin-l")?.parent).toBe("leg-l");
      expect(nodes.get("shin-r")?.parent).toBe("leg-r");
      const happy = clips.find((clip) => clip.name === "happy")!;
      expect(happy.channels.some((c) => c.node === "shin-l")).toBe(true);
      const sprites = npmRun(root, "creatures:sprites", "legged");
      expect(sprites.code, sprites.stdout + sprites.stderr).toBe(0);
      const sheet: SpriteSheet = JSON.parse(readFileSync(out(root, "legged-sprites.json"), "utf8"));
      expect(Object.keys(sheet.clips)).toEqual(["walk"]);
    },
    SLOW,
  );

  it(
    "per-clip sprite framing: with style.sprites.framing \"clip\", each clip is framed on its own at a constant scale, so idle and run fill about 75% of the frame and cheer keeps its jump headroom; the JSON records each clip's scale and anchor",
    () => {
      const style = { ...STYLE, sprites: { framing: "clip", width: 32, height: 32 } };
      const root = workspace({ cheerful: CHEERFUL }, style);
      const run = npmRun(root, "creatures:sprites", "cheerful");
      expect(run.code, run.stdout + run.stderr).toBe(0);
      const sheet = decodePng(new Uint8Array(readFileSync(out(root, "cheerful-sprites.png"))));
      const meta = JSON.parse(readFileSync(out(root, "cheerful-sprites.json"), "utf8")) as {
        clips: Record<string, { pixelsPerMetre: number; anchor: [number, number]; frames: Rect[][] }>;
      };
      for (const clip of Object.values(meta.clips)) {
        expect(clip.pixelsPerMetre).toBeGreaterThan(0);
        expect(clip.anchor).toHaveLength(2);
      }
      expect(meta.clips.idle.pixelsPerMetre).toBeGreaterThan(meta.clips.cheer.pixelsPerMetre * 1.3);
      const tallest = (name: string) =>
        Math.max(...meta.clips[name].frames.flat().map((rect) => {
          const [top, bottom] = opaqueRows(crop(sheet, rect));
          return bottom - top + 1;
        }));
      for (const name of ["idle", "run"]) {
        expect(tallest(name) / 32, name).toBeGreaterThan(0.65);
        expect(tallest(name) / 32, name).toBeLessThan(0.88);
      }
    },
    SLOW,
  );

  it(
    "rig: parts that share a textured, toned hue share its materials and textures, one per tone",
    async () => {
      const root = workspace({ "textured-rig": TEXTURED_RIG }, TEXTURE_STYLE);
      const built = npmRun(root, "creatures:build");
      expect(rows(built.stdout)["textured-rig"]?.result, built.stdout).toBe("PASS");
      const doc = await new NodeIO().readBinary(new Uint8Array(readFileSync(out(root, "textured-rig.glb"))));
      const textured = doc.getRoot().listMaterials().filter((material) => material.getBaseColorTexture());
      expect(textured.map((material) => material.getName()).sort()).toEqual(["orange+specks", "orange-light+specks", "orange-shade+specks"]);
      expect(doc.getRoot().listTextures()).toHaveLength(3);
    },
    SLOW,
  );

  it(
    "sprites: a rigged creature's sheet has the four library clips in order, its module's overrides in their place, then its other clips; export const sprites picks which clips, in its order",
    () => {
      const root = workspace({ "only-idle": ONLY_IDLE, picky: PICKY }, { ...STYLE, sprites: { directions: 1 } });
      const run = npmRun(root, "creatures:sprites", "only-idle", "picky");
      expect(run.code, run.stdout + run.stderr).toBe(0);
      const sheet = (id: string): SpriteSheet => JSON.parse(readFileSync(out(root, `${id}-sprites.json`), "utf8"));
      expect(Object.keys(sheet("only-idle").clips)).toEqual(["idle", "popout", "happy", "react", "wave"]);
      expect(sheet("only-idle").clips.idle.frames[0]).toHaveLength(4);
      expect(Object.keys(sheet("picky").clips)).toEqual(["run", "react"]);
    },
    SLOW,
  );

  it(
    "sprites: a textured rigged creature's popout starts at scale 0 as an empty frame, then shows",
    () => {
      const root = workspace({ "textured-rig": HIDDEN_START }, { ...TEXTURE_STYLE, sprites: { directions: 1 } });
      const run = npmRun(root, "creatures:sprites", "textured-rig");
      expect(run.code, run.stdout + run.stderr).toBe(0);
      const sheet = decodePng(new Uint8Array(readFileSync(out(root, "textured-rig-sprites.png"))));
      const meta: SpriteSheet = JSON.parse(readFileSync(out(root, "textured-rig-sprites.json"), "utf8"));
      const frames = meta.clips.popout.frames[0];
      expect(crop(sheet, frames[0]).alpha.some(Boolean)).toBe(false);
      expect(crop(sheet, frames.at(-1)!).alpha.some(Boolean)).toBe(true);
    },
    SLOW,
  );
});

// ---- Smooth 2D frames and the AR look (#241) ------------------------------------------------------------------

describe("smooth 2D frames and the AR look (#241)", () => {
  it(
    "smooth sprites: with style.sprites.smooth, frames are antialiased at their edges and carry no ink rim",
    () => {
      const root = workspace({ hopper: HOPPER }, { ...STYLE, sprites: { smooth: true } });
      const run = npmRun(root, "creatures:sprites", "hopper");
      expect(run.code, run.stdout + run.stderr).toBe(0);
      const sheet = decodePng(new Uint8Array(readFileSync(out(root, "hopper-sprites.png"))));
      const meta: SpriteSheet = JSON.parse(readFileSync(out(root, "hopper-sprites.json"), "utf8"));
      const frame = crop(sheet, meta.clips.bob.frames[0][0]);
      const { width, height, rgb, alpha } = frame;
      const clear = (x: number, y: number) => x < 0 || y < 0 || x >= width || y >= height || !alpha[y * width + x];
      const edge: number[] = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (alpha[y * width + x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => clear(x + dx, y + dy))) edge.push(y * width + x);
        }
      }
      expect(edge.length).toBeGreaterThan(0);
      expect(edge.some((at) => alpha[at] < 255)).toBe(true);
      expect(edge.filter((at) => [0, 1, 2].every((c) => rgb[at * 3 + c] === INK[c]))).toEqual([]);
    },
    SLOW,
  );

  it(
    "AR look: with style.material.unlit, every material, the outline hull's ink included, is KHR_materials_unlit (used, not required), and the viro and validator checks pass",
    async () => {
      const style = { ...OUTLINE_STYLE, material: { ...STYLE.material, unlit: true } };
      const root = workspace({ "good-blob": GOOD_BLOB }, style);
      const built = npmRun(root, "creatures:build");
      expect(rows(built.stdout)["good-blob"]?.result, built.stdout).toBe("PASS");
      const { json } = await new NodeIO().binaryToJSON(new Uint8Array(readFileSync(out(root, "good-blob.glb"))));
      expect(json.extensionsUsed).toEqual(["KHR_materials_unlit"]);
      expect(json.extensionsRequired ?? []).toEqual([]);
      expect(json.nodes?.some((node) => node.name === "outline")).toBe(true);
      expect(json.materials?.length).toBeGreaterThan(0);
      for (const material of json.materials ?? []) expect(material.extensions?.KHR_materials_unlit, material.name).toBeDefined();
      npmRun(root, "creatures:check");
      const checks = entry(root, "good-blob").checks as (Check & { message: string })[];
      for (const name of ["viro", "validator"]) expect(checks.find((c) => c.name === name), name).toMatchObject({ pass: true });
    },
    SLOW,
  );
});

// ---- Blinks close the eyes, never the mouth --------------------------------------------------------------------

describe("eyes blink alone", () => {
  it(
    "eyes part: kit.face puts the eyes in an eyes part on the face's eye line, every library blink scales it, and no clip scales the face, so the mouth stays still",
    async () => {
      const root = workspace({ rigged: rigged("rigged") });
      const built = npmRun(root, "creatures:build");
      expect(rows(built.stdout).rigged?.result, built.stdout).toBe("PASS");
      const { nodes, clips } = await glbRig(out(root, "rigged.glb"));
      expect(nodes.get("eyes")?.parent).toBe("face");
      expect(near(nodes.get("eyes")!.translation, [0, 0, 0])).toBe(true);
      expect(nodes.get("eyes")?.primitives).toBeGreaterThan(0);
      expect(nodes.get("face")?.primitives, "the mouth stays in the face").toBeGreaterThan(0);
      for (const clip of clips) expect(channelOf(clip, "face", "scale"), clip.name).toBeUndefined();
      for (const name of ["idle", "popout", "react"]) {
        const blink = channelOf(clips.find((clip) => clip.name === name), "eyes", "scale");
        expect(Math.min(...(blink?.values ?? [[1, 1, 1]]).map(([, y]) => y)), name).toBeLessThan(0.15);
      }
    },
    SLOW,
  );
});

// ---- Packed sprite sheets: a smaller texture, the same frames ----------------------------------------------------

describe("packed sprite sheets (#365)", () => {
  it(
    "pack: with style.sprites.pack, each frame is trimmed and shelf-packed into a smaller sheet, and every frame drawn at its clip's anchor shows exactly the pixels the grid sheet does",
    () => {
      const style = { ...STYLE, sprites: { framing: "clip", width: 32, height: 32, smooth: true } };
      const grid = workspace({ cheerful: CHEERFUL }, style);
      const packed = workspace({ cheerful: CHEERFUL }, { ...style, sprites: { ...style.sprites, pack: true } });
      for (const root of [grid, packed]) expect(npmRun(root, "creatures:sprites", "cheerful").code).toBe(0);
      const load = (root: string) => ({
        sheet: decodePng(new Uint8Array(readFileSync(out(root, "cheerful-sprites.png")))),
        meta: JSON.parse(readFileSync(out(root, "cheerful-sprites.json"), "utf8")) as { clips: Record<string, { anchor: [number, number]; frames: Rect[][] }> },
      });
      const [before, after] = [load(grid), load(packed)];
      expect(after.sheet.width * after.sheet.height).toBeLessThan(before.sheet.width * before.sheet.height);
      expect(Object.keys(after.meta.clips)).toEqual(Object.keys(before.meta.clips));
      for (const [name, clip] of Object.entries(before.meta.clips)) {
        const trimmed = after.meta.clips[name];
        const [dx, dy] = [clip.anchor[0] - trimmed.anchor[0], clip.anchor[1] - trimmed.anchor[1]];
        clip.frames.forEach((row, d) =>
          row.forEach((rect, f) => {
            const [full, cut] = [crop(before.sheet, rect), crop(after.sheet, trimmed.frames[d][f])];
            for (let i = 0; i < full.width * full.height; i++) {
              const [x, y] = [(i % full.width) - dx, Math.floor(i / full.width) - dy];
              const j = x >= 0 && y >= 0 && x < cut.width && y < cut.height ? y * cut.width + x : -1;
              const alpha = j < 0 ? 0 : cut.alpha[j];
              expect(alpha, `${name} ${d} ${f} alpha at ${i}`).toBe(full.alpha[i]);
              if (alpha) expect([...cut.rgb.subarray(j * 3, j * 3 + 3)], `${name} ${d} ${f} colour at ${i}`).toEqual([...full.rgb.subarray(i * 3, i * 3 + 3)]);
            }
          }),
        );
      }
    },
    SLOW,
  );
});
