// Screenshots an HTML page from disk as an Android phone sees it.
// Usage: node design/ui/tools/shoot.mjs <page.html> <out.png> [width=412] [dpr=2.625]
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [page, out, width = "412", dpr = "2.625"] = process.argv.slice(2);
if (!page || !out) {
  console.error("usage: shoot.mjs <page.html> <out.png> [width] [dpr]");
  process.exit(1);
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: Number(width), height: 915 },
  deviceScaleFactor: Number(dpr),
  isMobile: true,
  hasTouch: true,
});
const tab = await context.newPage();
await tab.goto(pathToFileURL(resolve(page)).href);
await tab.evaluate(() => document.fonts.ready);
await tab.waitForTimeout(200);
await tab.screenshot({ path: out, fullPage: true, animations: "disabled" });
await browser.close();
console.log(`wrote ${out}`);
