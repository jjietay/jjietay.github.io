// Checks only: the flat run (SENTINEL camera off -> ST Engineering -> the dive into a drone burst -> the cut to the day, on to P-06) with
// real wheel scrolling, down and back up again, in headless Chrome on the real GPU.
// usage: node scripts/check/rec-run.mjs <outdir> [rec|fps] [width] [height] [from] [to]
//   rec: DevTools screencast frames (f0000.jpg ...) and frames.json (each frame's time and story time)
//   fps: frame times of the same scroll, of the dive alone, and of a scroll through a 3D part (P-02 to SENTINEL) as a
//   reference
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [out, mode = "rec", W = "1920", H = "1080", A = "9.4", B = "14.6"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: +W, height: +H } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 300)); });
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 90000 });
await page.waitForTimeout(1500);
await page.mouse.move(+W * 0.7, +H * 0.5);
const go = async (t) => { await page.evaluate((t) => { window.__snap = true; window.__goto(t); }, t); await page.waitForTimeout(700); await page.evaluate(() => { window.__snap = false; }); await page.waitForTimeout(300); };
const now = () => page.evaluate(() => window.__t());
// one wheel step every 70 ms (a steady, quick hand), until the story time passes the target
const scroll = async (to, dir) => { for (let i = 0; i < 900 && (dir > 0 ? (await now()) < to : (await now()) > to); i++) { await page.mouse.wheel(0, dir * 120); await page.waitForTimeout(70); } await page.waitForTimeout(600); };
const frames = async (fn) => {
  await page.evaluate(() => { window.__ft = []; window.__on = true; let l = performance.now(); const f = (n) => { window.__ft.push(n - l); l = n; if (window.__on) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await fn();
  const ft = (await page.evaluate(() => { window.__on = false; return window.__ft; })).slice(5).sort((a, b) => a - b);
  const q = (p) => ft[Math.floor(p * (ft.length - 1))].toFixed(1);
  return `frames ${ft.length} median ${q(0.5)} p95 ${q(0.95)} max ${q(1)} >20ms ${ft.filter((x) => x > 20).length}`;
};
if (mode === "fps") {
  await go(+A); console.log("run down      ", await frames(() => scroll(+B, 1)));
  console.log("run up        ", await frames(() => scroll(+A, -1)));
  await go(12.5); console.log("dive down     ", await frames(() => scroll(14.3, 1)));
  await go(4.6); console.log("3D ref P-02->SENTINEL", await frames(() => scroll(9.6, 1)));
} else {
  await go(+A);
  const cdp = await ctx.newCDPSession(page);
  let n = 0; const meta = [];
  cdp.on("Page.screencastFrame", async (f) => {
    const i = n++;
    fs.writeFileSync(`${out}/f${String(i).padStart(4, "0")}.jpg`, Buffer.from(f.data, "base64"));
    meta.push({ i, ts: f.metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  // the story time, sampled in the page each frame, so each screencast frame can be matched to it
  await page.evaluate(() => { window.__tl = []; const f = () => { window.__tl.push([performance.timeOrigin + performance.now(), window.__t()]); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: +W, maxHeight: +H, everyNthFrame: 1 });
  await scroll(+B, 1);
  await scroll(+A, -1);
  await cdp.send("Page.stopScreencast");
  const tl = await page.evaluate(() => window.__tl);
  for (const m of meta) { const ms = m.ts * 1000; let best = tl[0]; for (const r of tl) if (Math.abs(r[0] - ms) < Math.abs(best[0] - ms)) best = r; m.t = best[1]; }
  fs.writeFileSync(`${out}/frames.json`, JSON.stringify(meta));
  console.log("frames", n);
}
await browser.close();
