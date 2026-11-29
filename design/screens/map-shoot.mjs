// Screenshots every map- and onboard- screen at 412 dp, DPR 2.625, one 412 x 915 frame each.
// Usage: node design/screens/map-shoot.mjs [name ...]   (default: all of them)
import { chromium } from "@playwright/test";
import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const all = ["onboard-splash", "onboard-safety", "map-rest", "map-walk", "map-stirs", "map-offline"];
const names = process.argv.slice(2).length ? process.argv.slice(2) : all;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
const tab = await context.newPage();
for (const name of names) {
  await tab.goto(pathToFileURL(join(here, `${name}.html`)).href);
  await tab.evaluate(() => document.fonts.ready);
  await tab.waitForTimeout(150);
  await tab.screenshot({ path: join(here, `${name}.png`), animations: "disabled" });
  console.log(`wrote design/screens/${name}.png`);
}
await browser.close();
