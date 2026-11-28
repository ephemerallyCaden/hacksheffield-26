import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { networkInterfaces, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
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

function workspace(creatures: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "creatures-"));
  workspaces.push(root);
  mkdirSync(path.join(root, "design/creatures/src"), { recursive: true });
  writeFileSync(path.join(root, "design/creatures/style.json"), JSON.stringify(STYLE, null, 2));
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
