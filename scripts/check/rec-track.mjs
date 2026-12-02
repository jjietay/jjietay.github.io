// Checks only: SENTINEL's drone track with real wheel scrolling, down from the tank's arrival through the camera off
// into the flat run, and back up. Each frame the page logs where the drone is on the screen (its root projected with
// the camera) and where the camera should hold it (right of the text: the view shift and lift), and the frame times.
// usage: node scripts/check/rec-track.mjs <outdir> [rec|track] [width] [height] [from] [to] [wheel px] [ms per step]
//   rec: also DevTools screencast frames (f0000.jpg ...) and frames.json (each frame's time and story time)
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [out, mode = "rec", W = "2000", H = "970", A = "8.2", B = "10.9", PX = "120", MS = "70"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const phone = +W < 720;
const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 300)); });
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 90000 });
await page.waitForTimeout(1500);
await page.mouse.move(+W * 0.5, +H * 0.98);   // (the cursor dot stays out of the subject)
await page.evaluate((t) => { window.__snap = true; window.__goto(t); }, +A);
await page.waitForTimeout(700); await page.evaluate(() => { window.__snap = false; }); await page.waitForTimeout(400);
const now = () => page.evaluate(() => window.__t());
const step = async (dir) => {
  if (phone) await page.evaluate((d) => window.scrollBy(0, d), dir * +PX); else await page.mouse.wheel(0, dir * +PX);
  await page.waitForTimeout(+MS);
};
const scroll = async (to, dir) => { for (let i = 0; i < 900 && (dir > 0 ? (await now()) < to : (await now()) > to); i++) await step(dir); await page.waitForTimeout(700); };
// per frame: story time, the drone on screen, the frame time
await page.evaluate(() => {
  window.__trk = []; let l = performance.now();
  const v = new window.__cam.position.constructor();
  const f = (n) => {
    const cam = window.__cam, d = window.__scene.getObjectByName("sentinel-drone");
    let x = null, y = null;
    if (d && d.visible) { d.getWorldPosition(v); v.project(cam); x = (v.x + 1) / 2 * innerWidth; y = (1 - v.y) / 2 * innerHeight; }
    const vo = cam.view;   // the view offset: the look point sits at the middle of the shifted view
    const cx = vo ? innerWidth / 2 - vo.offsetX : innerWidth / 2, cy = vo ? innerHeight / 2 - vo.offsetY : innerHeight / 2;
    window.__trk.push([performance.timeOrigin + n, window.__t(), x, y, cx, cy, n - l]); l = n;
    if (window.__on) requestAnimationFrame(f);
  };
  window.__on = true; requestAnimationFrame(f);
});
let cdp, n = 0; const meta = [];
if (mode === "rec") {
  cdp = await ctx.newCDPSession(page);
  cdp.on("Page.screencastFrame", async (f) => {
    const i = n++;
    fs.writeFileSync(`${out}/f${String(i).padStart(4, "0")}.jpg`, Buffer.from(f.data, "base64"));
    meta.push({ i, ts: f.metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: +W, maxHeight: +H, everyNthFrame: 1 });
}
await scroll(+B, 1);
await scroll(+A, -1);
if (cdp) await cdp.send("Page.stopScreencast");
const trk = await page.evaluate(() => { window.__on = false; return window.__trk; });
for (const m of meta) { const ms = m.ts * 1000; let best = trk[0]; for (const r of trk) if (Math.abs(r[0] - ms) < Math.abs(best[0] - ms)) best = r; m.t = best[1]; }
fs.writeFileSync(`${out}/frames.json`, JSON.stringify(meta));
fs.writeFileSync(`${out}/track.json`, JSON.stringify(trk));
console.log("frames", n, "track rows", trk.length);
await browser.close();
