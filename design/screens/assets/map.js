// Draws the demo hex board into every <div class="map"> on a screen mockup.
// Revealed hexes are developed (full colour); the rest of the world is a latent image on the paper.
// data-revealed: hex ids (any unique part, e.g. "cbab") · data-focus: the hex the camera centres on
// data-x, data-y: where the focus hex sits on screen (dp; x defaults to the centre) · data-scale: dp per board px (default 1.45)
// data-here: the player's hex (accent outline) · data-target: the next hex (dashed accent outline)
// data-developing: a hex mid-develop · data-player: "idle" | "run" | "cheer" (sprite on data-here or data-at)
// data-at: "x,y" in board px for the player when it's between hexes · data-hints: "gem:<id>,dead:<id>"
// data-after-<name>: the same settings after the demo walk, used when the page is opened as #after
// data-held: keep data-developing mid-develop (a still of the walk) · data-route: hexes already walked this time, drawn as a dotted line to the player
(function () {
  const B = window.BOARD;
  if (!B) return;
  const NS = "http://www.w3.org/2000/svg";
  const find = (id) => B.hexes.find((h) => h.h3.includes(id));
  /** The hex's footprint in board px: its top face plus the side walls below it, and room for props above. */
  function footprint(h, grow = 0) {
    const { x, y } = h;
    const wall = 10 + (h.height || 0) * 6;
    const g = grow;
    return [
      [x - 64 - g, y], [x - 32 - g, y - 32 - g - 30], [x + 32 + g, y - 32 - g - 30], [x + 64 + g, y],
      [x + 32 + g, y + 32 + wall + g], [x - 32 - g, y + 32 + wall + g],
    ].map((p) => p.join(",")).join(" ");
  }
  const face = (h) => {
    const { x, y } = h;
    return [[x - 64, y], [x - 32, y - 32], [x + 32, y - 32], [x + 64, y], [x + 32, y + 32], [x - 32, y + 32]]
      .map((p) => p.join(",")).join(" ");
  };
  const ids = (s) => (s || "").split(",").map((t) => t.trim()).filter(Boolean);
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  };
  let n = 0;
  const after = location.hash === "#after";
  for (const root of document.querySelectorAll(".map[data-focus]")) {
    const d = { ...root.dataset };
    if (after) for (const k of Object.keys(d)) if (k.startsWith("after")) d[k[5].toLowerCase() + k.slice(6)] = d[k];
    const s = Number(d.scale || 1.45);
    const focus = find(d.focus);
    const W = B.size[0], H = B.size[1];
    const sx = Number(d.x || 206) - focus.x * s, sy = Number(d.y || 420) - focus.y * s;
    const world = document.createElement("div");
    world.className = "map__world";
    world.style.cssText = `position:absolute;left:${sx}px;top:${sy}px;width:${W * s}px;height:${H * s}px`;
    const latent = document.createElement("img");
    latent.className = "map__latent";
    latent.src = "assets/board.png";
    latent.alt = "";
    world.appendChild(latent);
    const svg = el("svg", { class: "map__developed", viewBox: `0 0 ${W} ${H}`, width: W * s, height: H * s });
    const defs = el("defs", {}, svg);
    const id = `rev${n++}`;
    // The developed edge breaks up in a dither, like the notebook's pixel sketches: blur the hex shapes, add
    // per-pixel noise, then threshold, so the colour ends in scattered board pixels rather than a soft fade.
    const blur = el("filter", { id: `${id}f`, x: "-10%", y: "-10%", width: "120%", height: "120%", "color-interpolation-filters": "sRGB" }, defs);
    el("feGaussianBlur", { stdDeviation: 6, result: "soft" }, blur);
    el("feTurbulence", { type: "fractalNoise", baseFrequency: 0.85, numOctaves: 1, seed: 3, result: "noise" }, blur);
    el("feColorMatrix", { in: "noise", type: "matrix", values: "0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0 0 0 1 0", result: "grey" }, blur);
    el("feComposite", { in: "soft", in2: "grey", operator: "arithmetic", k1: 0, k2: 1, k3: 0.9, k4: -0.45, result: "mix" }, blur);
    const thr = el("feComponentTransfer", { in: "mix" }, blur);
    for (const c of ["feFuncR", "feFuncG", "feFuncB"]) el(c, { type: "discrete", tableValues: "0 1" }, thr);
    const clip = el("mask", { id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, defs);
    const shapes = el("g", { filter: `url(#${id}f)`, fill: "#fff" }, clip);
    el("rect", { width: W, height: H, fill: "#000" }, shapes);
    const hatch = el("pattern", { id: `${id}h`, width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 8, height: 8, fill: "#f2ede4", opacity: 0.55 }, hatch);
    el("path", { d: "M0 0v8", stroke: "#1e1b17", "stroke-width": 1.6, opacity: 0.5 }, hatch);
    for (const h of ids(d.revealed).map(find)) el("polygon", { points: footprint(h) }, shapes);
    el("image", { href: "assets/board.png", width: W, height: H, mask: `url(#${id})`, preserveAspectRatio: "none" }, svg);
    if (d.developing) {
      const h = find(d.developing);
      const cid = `dev${n++}`;
      const m = el("mask", { id: cid, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, defs);
      const g = el("g", { filter: `url(#${id}f)` }, m);
      el("rect", { width: W, height: H, fill: "#000" }, g);
      el("polygon", { points: footprint(h), fill: "#fff" }, g);
      el("image", { class: `map__developing${d.held ? " is-held" : ""}`, href: "assets/board.png", width: W, height: H, mask: `url(#${cid})`, preserveAspectRatio: "none" }, svg);
    }
    for (const hint of ids(d.hints)) {
      const [kind, hid] = hint.split(":");
      const h = find(hid);
      const area = el("polygon", { class: `map__hint map__hint--${kind}`, points: face(h) }, svg);
      if (kind === "dead") area.setAttribute("fill", `url(#${id}h)`);
    }
    if (d.route) {
      const pts = ids(d.route).map(find).map((h) => [h.x, h.y]);
      if (d.at) pts.push(d.at.split(",").map(Number));
      el("polyline", { class: "map__route", points: pts.map((p) => p.join(",")).join(" ") }, svg);
    }
    if (d.target) {
      el("polygon", { class: "map__target-ink", points: face(find(d.target)), filter: "url(#ink)" }, svg);
      el("polygon", { class: "map__target", points: face(find(d.target)), filter: "url(#ink)" }, svg);
    }
    if (d.here) {
      el("polygon", { class: "map__here-ink", points: face(find(d.here)), filter: "url(#ink)" }, svg);
      el("polygon", { class: "map__here", points: face(find(d.here)), filter: "url(#ink)" }, svg);
    }
    world.appendChild(svg);
    if (d.player) {
      const at = d.at ? d.at.split(",").map(Number) : [find(d.here).x, find(d.here).y];
      const p = document.createElement("div");
      p.className = `map__player sprite sprite--player-${d.player}`;
      p.style.left = `${at[0] * s - 64}px`;
      p.style.top = `${at[1] * s - 99 + 6}px`;
      world.appendChild(p);
    }
    for (const pin of root.querySelectorAll("[data-pin]")) {
      const h = find(pin.dataset.pin);
      pin.style.left = `${h.x * s}px`;
      pin.style.top = `${h.y * s}px`;
      world.appendChild(pin);
    }
    root.prepend(world);
    for (const b of root.querySelectorAll(".bubble")) {
      const r = b.getBoundingClientRect();
      const shift = r.right > 392 ? 392 - r.right : r.left < 20 ? 20 - r.left : 0;
      if (shift) {
        b.style.marginLeft = `${(parseFloat(b.style.marginLeft) || 0) + shift}px`;
        b.style.setProperty("--tail", `calc(50% - ${shift}px)`);
      }
    }
  }
})();
