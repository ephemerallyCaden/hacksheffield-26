import { once } from "node:events";
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatKb } from "./inspect.mjs";
import { LIGHTING } from "./lighting.mjs";
import { HERO_VIEW } from "./render.mjs";

const THREE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.resolve("three"))), "..");
const VIEWER = fileURLToPath(new URL("./viewer.mjs", import.meta.url));
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".json": "application/json",
};

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function card(result) {
  const e = escapeHtml;
  const { id, meta } = result;
  const failures = result.checks.filter((check) => !check.pass);
  const status = result.pass ? "PASS" : "FAIL";
  return `<article class="card ${result.pass ? "pass" : "fail"}" data-id="${e(id)}">
  <div class="view" data-glb="../out/${e(id)}.glb"><img src="../out/${e(id)}.png" alt="${e(meta.name ?? id)}, hero render" loading="lazy"></div>
  <h2><button class="open" type="button" aria-haspopup="dialog">${e(meta.name ?? id)}</button> <span class="status">${status}</span></h2>
  <p class="object">${e(meta.object ?? "—")}</p>
  <dl>
    <dt>Family</dt><dd>${e(meta.family ?? "—")}</dd>
    <dt>Triangles</dt><dd>${result.triangles}</dd>
    <dt>KB</dt><dd>${formatKb(result.kb)}</dd>
    <dt>Height</dt><dd>${result.height.toFixed(3)} m</dd>
  </dl>
  ${meta.notes ? `<p class="notes">${e(meta.notes)}</p>` : ""}
  ${failures.length ? `<ul class="failures">${failures.map((f) => `<li><b>${e(f.name)}</b> ${e(f.message)}</li>`).join("")}</ul>` : ""}
</article>`;
}

/**
 * The gallery page: one card per inspected GLB (name, object, family and notes come from its root node's extras),
 * and the full-screen viewer a click on a card opens. Its 3D views need the server; the hero PNGs work from a file too.
 */
export function galleryHtml(style, results) {
  const { budgets } = style;
  const passing = results.filter((result) => result.pass).length;
  const importMap = JSON.stringify({
    imports: { three: "/vendor/three/build/three.module.js", "three/addons/": "/vendor/three/examples/jsm/" },
  });
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Creature gallery</title>
<style>
  :root { color-scheme: light; --bg: ${style.render.background}; font-family: ui-monospace, Menlo, Consolas, monospace; }
  body { margin: 0; background: #f6f4ee; color: #222034; }
  header { padding: 1.5rem 2rem 0.5rem; }
  h1 { margin: 0 0 0.25rem; font-size: 1.4rem; }
  header p { margin: 0; color: #5c5a66; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; padding: 1rem 2rem 2rem; }
  .card { background: #fff; border: 2px solid #222034; border-radius: 6px; padding: 0.75rem; cursor: pointer; }
  .card.fail { border-color: #c8323a; }
  .view { position: relative; aspect-ratio: 1; background: var(--bg); border-radius: 4px; overflow: hidden; cursor: grab; }
  .view img, .view canvas { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; }
  .view.live img { visibility: hidden; }
  h2 { margin: 0.6rem 0 0.1rem; font-size: 1.05rem; display: flex; justify-content: space-between; }
  .open { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; text-align: left; }
  .open:focus-visible { outline: 2px solid #222034; outline-offset: 2px; }
  .status { font-size: 0.8rem; padding: 0.1rem 0.4rem; border-radius: 3px; background: #6aa84f; color: #fff; }
  .fail .status { background: #c8323a; }
  .object { margin: 0 0 0.5rem; color: #5c5a66; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 0.1rem 0.75rem; margin: 0; font-size: 0.85rem; }
  dt { color: #5c5a66; }
  dd { margin: 0; }
  .notes { font-size: 0.85rem; margin: 0.5rem 0 0; }
  .failures { font-size: 0.8rem; color: #c8323a; margin: 0.5rem 0 0; padding-left: 1.1rem; }
  #viewer { width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; background: rgb(34 32 52 / 0.88); }
  #viewer[open] { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.75rem; }
  #viewer::backdrop { background: transparent; }
  #viewer .stage { width: min(92vw, 82vh); border-radius: 8px; }
  #viewer .caption { margin: 0; color: #f6f4ee; }
  #viewer .clips { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.5rem; }
  #viewer .clips button { font: inherit; font-size: 0.9rem; color: #f6f4ee; background: rgb(246 244 238 / 0.1); border: 1px solid rgb(246 244 238 / 0.35); border-radius: 6px; padding: 0.3rem 0.85rem; cursor: pointer; }
  #viewer .clips button[aria-pressed="true"] { background: rgb(246 244 238 / 0.3); }
  #viewer .close { position: absolute; top: 1rem; right: 1rem; font: inherit; font-size: 1.5rem; line-height: 1; color: #f6f4ee; background: none; border: 0; cursor: pointer; }
</style>
<script type="importmap">${importMap}</script>
</head>
<body data-hero="${escapeHtml(JSON.stringify(HERO_VIEW))}" data-lighting="${escapeHtml(JSON.stringify(LIGHTING))}">
<header>
  <h1>Creature gallery</h1>
  <p>${passing}/${results.length} pass · style “${escapeHtml(style.name)}” · budgets: ${budgets.triangles} triangles, ${budgets.materials} materials, ${budgets.kb} KB, ${budgets.height.min}–${budgets.height.max} m · drag a model to orbit it, click a card to open it full-screen</p>
</header>
<main>
${results.length ? results.map(card).join("\n") : "<p>No GLBs in design/creatures/out yet: run <code>npm run creatures:build</code>.</p>"}
</main>
<dialog id="viewer" aria-label="Creature viewer">
  <div class="view stage"></div>
  <p class="caption"></p>
  <div class="clips" role="group" aria-label="Clips"></div>
  <button class="close" type="button" aria-label="Close">×</button>
</dialog>
<script type="module" src="/gallery/viewer.mjs"></script>
</body>
</html>
`;
}

/** `file` if it lies inside `dir` and exists as a file, else null. */
function inside(dir, relative) {
  const file = path.resolve(dir, relative);
  if (!file.startsWith(dir + path.sep)) return null;
  try {
    return statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

/**
 * Serves the gallery, the built models and three.js (from node_modules, so it works offline) on 127.0.0.1 only.
 * Read-only: GET and HEAD.
 */
export async function serveGallery({ gallery, out }, port) {
  const server = createServer((request, response) => {
    const send = (status, text) => response.writeHead(status, { "content-type": "text/plain" }).end(text);
    if (request.method !== "GET" && request.method !== "HEAD") return send(405, "read-only");
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? "/", "http://127.0.0.1").pathname);
    } catch {
      return send(400, "bad path");
    }
    if (pathname === "/" || pathname === "/gallery/") {
      return response.writeHead(302, { location: "/gallery/index.html" }).end();
    }
    let file = null;
    if (pathname === "/gallery/index.html") file = inside(gallery, "index.html");
    else if (pathname === "/gallery/viewer.mjs") file = VIEWER;
    else if (pathname.startsWith("/out/")) file = inside(out, pathname.slice("/out/".length));
    else if (pathname.startsWith("/vendor/three/")) file = inside(THREE_DIR, pathname.slice("/vendor/three/".length));
    if (!file) return send(404, "not found");
    response.writeHead(200, {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    if (request.method === "HEAD") return response.end();
    createReadStream(file).pipe(response);
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return server;
}
