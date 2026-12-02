// Checks only: frame gaps when a part card opens (P-02), and frame times while it is open. No screencast.
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
const url = process.argv[2] ?? "http://localhost:3215/";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => !document.querySelector(".loader") && document.querySelector(".scene canvas"), null, { timeout: 90000 });
await page.waitForTimeout(9000);                                   // past the card's warm-up (4 s + idle)
// go to P-02 by scrolling (production has no __goto): find the scroll for t = 6.3 by stepping
await page.evaluate(() => window.__goto ? (window.__snap = true, window.__goto(6.3)) : null);
if (!(await page.evaluate(() => !!window.__goto))) {
  // scroll until the P-02 panel is fully shown, then a little more (the tank is apart by then)
  const p02 = () => page.evaluate(() => { const h = [...document.querySelectorAll("[data-from] h2, [data-from] h1")].find((e) => /Robotic Tank/.test(e.textContent)); const el = h?.closest("[data-from]"); return el ? +getComputedStyle(el).opacity : 0; });
  for (let i = 0; i < 2000 && (await p02()) < 0.99; i++) { await page.mouse.wheel(0, 60); await page.waitForTimeout(10); }
  for (let i = 0; i < 15; i++) { await page.mouse.wheel(0, 60); await page.waitForTimeout(10); }
}
await page.waitForTimeout(2500);
await page.evaluate(() => { window.__snap = false; });
const opened = async () => page.evaluate(() => !!document.querySelector(".part-card.is-open"));
await page.evaluate(() => { window.__ft = []; let l = performance.now(); const f = (n) => { window.__ft.push([n, n - l]); l = n; if (window.__ft.length < 600) requestAnimationFrame(f); }; requestAnimationFrame(f); });
// click near the middle-left of the exploded tank until a card opens (one part)
const spots = [[960, 560], [900, 520], [1100, 500], [800, 600], [1000, 450]];
for (const [x, y] of spots) { await page.mouse.click(x, y); await page.waitForTimeout(2600); if (await opened()) break; }
await page.waitForTimeout(2500);
const ft = await page.evaluate(() => window.__ft);
const gaps = ft.filter(([, d]) => d > 25).map(([n, d]) => `${Math.round(d)}`);
const openPart = ft.slice(-150).map(([, d]) => d).sort((a, b) => a - b);
console.log("card open:", await opened(), "| gaps >25 ms:", gaps.join(" ") || "none", "| last 150 frames while open: median", openPart[75].toFixed(1), "p95", openPart[142].toFixed(1));
await browser.close();
