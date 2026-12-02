// Checks only: open the dev page in headless Chrome on the real GPU, wait for the loader, then run a list of steps.
// usage: node scripts/check/shot.mjs <outdir> <steps.json>   (steps: {goto:t} {mouse:[x,y]} {wait:ms} {shot:name} {key:..})
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [out, stepsFile, W = "1280", H = "800"] = process.argv.slice(2);
const steps = JSON.parse(fs.readFileSync(stepsFile, "utf8"));
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: +W, height: +H } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log("CONSOLE", m.type(), m.text().slice(0, 300)); });
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 90000 }).catch(() => console.log("loader wait timed out"));
await page.waitForTimeout(1500);
for (const s of steps) {
  if (s.goto !== undefined) await page.evaluate((t) => { window.__snap = true; window.__goto(t); }, s.goto);
  if (s.mouse) await page.mouse.move(s.mouse[0], s.mouse[1], { steps: s.steps ?? 1 });
  if (s.wait) await page.waitForTimeout(s.wait);
  if (s.eval) console.log(JSON.stringify(await page.evaluate(s.eval)));
  if (s.shot) await page.screenshot({ path: `${out}/${s.shot}.jpg`, type: "jpeg", quality: 80 });
}
await browser.close();
