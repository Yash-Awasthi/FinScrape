// Regenerates the images in public/ from the running app, so they never drift from the UI:
//   npx vp dev --port 8080        (WORLDFIN_API_URL pointing at an API with data)
//   node scripts/capture-assets.mjs [http://localhost:8080] [2026-11-23T20:45:00Z]
// The second argument sets the page clock, so ages read as they did on that day.
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:8080";
const at = process.argv[3];
const out = "public";
const browser = await chromium.launch();

async function open(path, options) {
  const page = await browser.newPage(options);
  if (at) await page.clock.install({ time: new Date(at) });
  await page.goto(base + path);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

for (const [scheme, name] of [
  ["light", "dashboard"],
  ["dark", "dashboard-dark"],
]) {
  const page = await open("/app/", {
    viewport: { width: 1440, height: 900 },
    colorScheme: scheme,
    reducedMotion: "reduce",
  });
  await page.locator("table.feed tbody tr").nth(5).waitFor();
  await page.locator("section.panel canvas").first().waitFor();
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 82 });
  await page.close();
}

const share = await open("/", { viewport: { width: 1200, height: 630 }, colorScheme: "light" });
await share.waitForTimeout(5000);
await share.screenshot({ path: `${out}/og.png` });
await share.close();

const svg = readFileSync(`${out}/favicon.svg`, "utf8");
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`);
  await page.screenshot({ path: `${out}/icon-${size}.png` });
  await page.close();
}
await browser.close();
