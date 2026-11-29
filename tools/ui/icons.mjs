#!/usr/bin/env node
// Renders the UI kit's icons (design/ui/kit/icons.js) and its sparkle (design/ui/kit/ui.css) into alpha masks the app
// tints with `tintColor` (#39), so the app needs no SVG renderer. Run from the project root after the kit changes:
//
//   node tools/ui/icons.mjs     → mobile/assets/ui/icons/<name>.png, <name>@2x.png, <name>@3x.png
//
// Icons are 24 dp and the sparkle 22 dp; the 1×, 2× and 3× files let Android pick its density's mask.
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = process.cwd();
const kit = path.join(root, "design/ui/kit");
const out = path.join(root, "mobile/assets/ui/icons");
const SCALES = [1, 2, 3];

const css = readFileSync(path.join(kit, "ui.css"), "utf8");
const sparkleRule = css.match(/\.sparkle \{[^}]*\}/)?.[0] ?? "";
const sparkle = sparkleRule.match(/viewBox='([^']+)'.*?path d='([^']+)'/);
if (!sparkle) throw new Error("no .sparkle mask path in design/ui/kit/ui.css");

const page = `<!doctype html><html><body style="margin:0;background:transparent;color:#000">
<div id="icons" style="display:flex;flex-wrap:wrap;gap:8px"></div>
<script>
  const box = document.getElementById("icons");
  window.addIcons = (names) => {
    for (const name of names) {
      const i = document.createElement("i");
      i.dataset.icon = name;
      i.style.cssText = "display:block;width:24px;height:24px";
      box.appendChild(i);
    }
  };
</script></body></html>`;

const browser = await chromium.launch();
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
let names = [];
for (const scale of SCALES) {
  const tab = await (await browser.newContext({ deviceScaleFactor: scale })).newPage();
  await tab.setContent(page);
  const iconsJs = readFileSync(path.join(kit, "icons.js"), "utf8");
  await tab.addScriptTag({ content: iconsJs });
  names = await tab.evaluate(() => window.ICON_NAMES);
  await tab.evaluate((list) => window.addIcons(list), names);
  await tab.addScriptTag({ content: iconsJs });
  await tab.evaluate(([viewBox, d]) => {
    const s = document.createElement("i");
    s.dataset.sparkle = "";
    s.style.cssText = "display:block;width:22px;height:22px";
    s.innerHTML = `<svg viewBox="${viewBox}" width="22" height="22"><path d="${d}" fill="#000"/></svg>`;
    document.getElementById("icons").appendChild(s);
  }, [sparkle[1], sparkle[2]]);
  const suffix = scale === 1 ? "" : `@${scale}x`;
  for (const name of names) {
    await tab.locator(`i[data-icon="${name}"]`).screenshot({ path: path.join(out, `${name}${suffix}.png`), omitBackground: true });
  }
  await tab.locator("i[data-sparkle]").screenshot({ path: path.join(out, `sparkle${suffix}.png`), omitBackground: true });
}
await browser.close();
console.log(`wrote ${names.length + 1} icons × ${SCALES.length} densities to ${path.relative(root, out)}`);
console.log(`icon names: ${[...names, "sparkle"].join(", ")}`);
