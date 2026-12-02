// Checks only: frame times on the start screen while the pointer circles the tank (X-ray lens), 1920x1080.
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: +(process.argv[2] ?? 1) });
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 90000 });
await page.waitForTimeout(2500);
const run = async (lens) => {
  await page.evaluate(() => { window.__ft = []; let l = performance.now(); const f = (n) => { window.__ft.push(n - l); l = n; if (window.__ft.length < 400) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  for (let i = 0; i < 200; i++) {
    const a = i * 0.12;
    if (lens) await page.mouse.move(960 + Math.cos(a) * 160, 540 + Math.sin(a) * 120); else await page.mouse.move(100, 100 + (i % 2));
    await page.waitForTimeout(16);
  }
  await page.waitForFunction(() => window.__ft.length >= 400, null, { timeout: 30000 }).catch(() => {});
  const raw = await page.evaluate(() => window.__ft); console.log("spikes at", raw.map((x, i) => [i, x]).filter(([, x]) => x > 20).map(([i, x]) => i + ":" + x.toFixed(0)).join(" "));
  const ft = raw.slice(20).sort((a, b) => a - b);
  const q = (p) => ft[Math.floor(p * (ft.length - 1))].toFixed(1);
  console.log(lens ? "lens on " : "lens off", "median", q(0.5), "p95", q(0.95), "max", q(1), "frames>20ms", ft.filter((x) => x > 20).length);
};
const cw = () => page.evaluate(() => document.querySelector(".scene canvas").width);
console.log("canvas w", await cw()); await run(true); console.log("canvas w", await cw()); await run(false); console.log("canvas w", await cw());
await browser.close();
