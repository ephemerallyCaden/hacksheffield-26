// Screenshots every screen mockup at 412 dp and DPR 2.625 (the demo phone), the kit sheet, and the prototype's
// numbered flow sheet. Usage: node design/screens/tools/shoot.mjs [name ...]   (default: everything)
import { chromium } from "@playwright/test";
import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const screens = join(here, "..");
const design = join(screens, "..");
export const PATH = [
  ["onboard-splash", "Splash"], ["onboard-safety", "Safety notice"], ["map-rest", "Map"], ["map-walk", "Simulate walk"],
  ["map-stirs", "Something stirs here"], ["ar-scan", "AR · scanning"], ["ar-ready", "AR · a Local in view"],
  ["find-develop", "Interact → develop"], ["find-popout", "Pop-out"], ["find-loot", "Loot"],
  ["progress-levelup", "Level up"], ["journal-grid", "Field journal"], ["journal-card", "Local card"], ["map-rest#after", "Back on the map"],
];
export const BRANCHES = [
  ["ar-no-camera", "No camera access"], ["find-miss", "Gentle miss"], ["find-duplicate", "Already met"],
  ["find-still-developing", "Still developing"], ["map-offline", "Can't reach the server"], ["journal-empty", "Empty journal"],
  ["progress-profile", "Profile"], ["progress-credits", "Credits"], ["find-popout-storyboard", "Pop-out storyboard"],
];
const ALL = [
  "onboard-splash", "onboard-safety", "map-rest", "map-walk", "map-stirs", "map-offline", "ar-scan", "ar-ready", "ar-no-camera",
  "find-develop", "find-popout", "find-popout-storyboard", "find-loot", "find-miss", "find-duplicate", "find-still-developing",
  "journal-grid", "journal-empty", "journal-card", "progress-levelup", "progress-profile", "progress-credits",
];
const LONG = ["journal-grid", "progress-credits"];

/** Writes a screenshot's provenance into the PNG as an `impeccable:prompt` tEXt chunk, right after IHDR. */
function provenance(file, origin) {
  const png = readFileSync(file);
  const data = Buffer.from(`impeccable:prompt\0Origin: ${origin}`, "latin1");
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write("tEXt", 4, "latin1");
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length);
  writeFileSync(file, Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]));
}
const want = process.argv.slice(2);
const url = (name) => {
  const [file, hash] = name.split("#");
  return pathToFileURL(join(screens, `${file}.html`)).href + (hash ? `#${hash}` : "");
};

const browser = await chromium.launch();
const phone = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
const tab = await phone.newPage();
async function open(name) {
  await tab.goto(url(name));
  await tab.evaluate(() => document.fonts.ready);
  await tab.waitForTimeout(250);
}
for (const name of ALL.filter((n) => !want.length || want.includes(n))) {
  await open(name);
  await tab.screenshot({ path: join(screens, `${name}.png`), animations: "disabled" });
  provenance(join(screens, `${name}.png`), `screenshot of design/screens/${name}.html at 412 dp, DPR 2.625, by tools/shoot.mjs`);
  if (LONG.includes(name)) {
    await tab.screenshot({ path: join(screens, `${name}-full.png`), fullPage: true, animations: "disabled" });
    provenance(join(screens, `${name}-full.png`), `full-page screenshot of design/screens/${name}.html at 412 dp, DPR 2.625, by tools/shoot.mjs`);
  }
  console.log(`wrote design/screens/${name}.png`);
}
if (!want.length || want.includes("components")) {
  await tab.goto(pathToFileURL(join(design, "ui/kit/components.html")).href);
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: join(design, "ui/components.png"), fullPage: true, animations: "disabled" });
  provenance(join(design, "ui/components.png"), "full-page screenshot of design/ui/kit/components.html at 412 dp, DPR 2.625, by design/screens/tools/shoot.mjs");
  console.log("wrote design/ui/components.png");
}
if (!want.length || want.includes("flow")) {
  const small = await (await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 })).newPage();
  const shot = async (name) => {
    await small.goto(url(name));
    await small.evaluate(() => document.fonts.ready);
    await small.waitForTimeout(250);
    return (await small.screenshot({ animations: "disabled" })).toString("base64");
  };
  const cell = async ([name, label], n) =>
    `<figure><img src="data:image/png;base64,${await shot(name)}" alt=""><figcaption><b>${String(n).padStart(2, "0")}</b>${label}</figcaption></figure>`;
  const path = [];
  for (const [i, s] of PATH.entries()) path.push(await cell(s, i + 1));
  const side = [];
  for (const [i, s] of BRANCHES.entries()) side.push(await cell(s, PATH.length + i + 1));
  const sheet = await (await browser.newContext({ viewport: { width: 1720, height: 900 }, deviceScaleFactor: 1.5 })).newPage();
  const scratch = mkdtempSync(join(tmpdir(), "flow-"));
  writeFileSync(join(scratch, "flow.html"), `<!doctype html><html><head><link rel="stylesheet" href="${pathToFileURL(join(design, "ui/kit/ui.css")).href}"><style>
    body { width: 1720px; padding: 48px 56px 56px; background: var(--paper-dim); }
    h1 { font-weight: 800; font-size: 34px; } h2 { font-weight: 800; font-size: 20px; margin: 36px 0 16px; }
    p { font-size: 17px; color: var(--ink-soft); margin-top: 6px; }
    .grid { display: grid; grid-template-columns: repeat(7, 206px); gap: 28px 26px; }
    figure { margin: 0; } img { width: 206px; height: 458px; border-radius: 18px; box-shadow: 0 0 0 4px var(--ink), 0 10px 24px rgba(30,27,23,.22); }
    figcaption { display: flex; gap: 10px; align-items: baseline; margin-top: 12px; font-weight: 600; font-size: 15px; }
    figcaption b { font-family: var(--figure); font-weight: 500; font-size: 13px; color: var(--ink-soft); }
  </style></head><body><h1>Off the Grid · the demo path</h1><p>Open design/prototype/index.html to play it: the buttons are the hotspots, ← → walk the path.</p>
  <h2>Demo path</h2><div class="grid">${path.join("")}</div><h2>Side branches</h2><div class="grid">${side.join("")}</div></body></html>`);
  await sheet.goto(pathToFileURL(join(scratch, "flow.html")).href);
  await sheet.evaluate(() => document.fonts.ready);
  await sheet.screenshot({ path: join(design, "prototype/flow.png"), fullPage: true });
  rmSync(scratch, { recursive: true, force: true });
  provenance(join(design, "prototype/flow.png"), "contact sheet of the prototype's demo path and side branches, built from screenshots by design/screens/tools/shoot.mjs");
  console.log("wrote design/prototype/flow.png");
}
await browser.close();
