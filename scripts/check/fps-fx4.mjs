// Checks only: frame times for effect 4 at 1920x1080 (the ring hub was undone 2026-11-29; "hub" now measures the old hub): the notes at rest, and a
// wheel scroll through the notes (P-06, with the streaks).
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 90000 });
await page.waitForTimeout(2500);
await page.mouse.move(30, 300);
const measure = async (label, during) => {
  await page.evaluate(() => { window.__ft = []; let l = performance.now(); const f = (n) => { window.__ft.push(n - l); l = n; if (window.__ft.length < 200) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  if (during) await during();
  await page.waitForFunction(() => window.__ft.length >= 200, null, { timeout: 30000 }).catch(() => {});
  const ft = (await page.evaluate(() => window.__ft)).slice(10).sort((a, b) => a - b);
  const q = (p) => ft[Math.floor(p * (ft.length - 1))].toFixed(1);
  console.log(label.padEnd(22), "median", q(0.5), "p95", q(0.95), "max", q(1), "frames>20ms", ft.filter((x) => x > 20).length, "dpr canvas w", await page.evaluate(() => document.querySelector(".scene canvas").width));
};
const go = async (t) => { await page.evaluate((t) => { window.__snap = true; window.__goto(t); }, t); await page.waitForTimeout(600); await page.evaluate(() => { window.__snap = false; }); await page.waitForTimeout(400); };
const ring = (on) => page.evaluate((on) => { window.__scene.getObjectByName("hubRing")?.traverse((o) => o.layers.set(on ? 0 : 5)); }, on);
for (const k of (process.argv[2] ?? "hub,notes,scroll,hero").split(",")) {
  if (k === "hub") { await go(17.1); await ring(true); await measure("hub"); }
  if (k === "noring") { await go(17.1); await ring(false); await measure("hub without ring"); await ring(true); }
  if (k === "notes") { await go(14.55); await measure("notes at rest"); }
  if (k === "scroll") { await go(14.15); await measure("notes wheel scroll", async () => { for (let i = 0; i < 24; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(60); } }); }
  if (k === "hero") { await go(0.2); await measure("hero (reference)"); }
}
await browser.close();
