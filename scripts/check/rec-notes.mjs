// Checks only: P-06 hyperspace notes. A real-speed clip (DevTools screencast) of: a slow scroll, a fast wheel flick,
// the rest after it, then holding W. Logs story time, story speed and rush amount per frame. 1920x1080 by default.
// usage: node scripts/check/rec-notes.mjs <outdir> [W H]
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [out, W = "1920", H = "1080"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: +W, height: +H } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 90000 });
await page.waitForTimeout(1500);
await page.evaluate(() => { window.__snap = true; window.__goto(14.15); });
await page.waitForTimeout(400);
await page.evaluate(() => { window.__snap = false; });
await page.mouse.move(1400, 500);
await page.waitForTimeout(800);
// per-frame log of the rush state
await page.evaluate(() => { window.__log = []; const f = () => { const r = window.__rush; if (r) window.__log.push([performance.timeOrigin + performance.now(), r.t, r.v, r.amt]); requestAnimationFrame(f); }; requestAnimationFrame(f); });
const cdp = await ctx.newCDPSession(page);
let n = 0; const times = [];
cdp.on("Page.screencastFrame", async (f) => {
  fs.writeFileSync(`${out}/f${String(n).padStart(4, "0")}.jpg`, Buffer.from(f.data, "base64"));
  times.push([n, f.metadata.timestamp * 1000]); n++;
  await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 75, maxWidth: +W, maxHeight: +H, everyNthFrame: 1 });
const marks = {};
const mark = async (k) => { marks[k] = await page.evaluate(() => performance.timeOrigin + performance.now()); };
await mark("slow");
for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 25); await page.waitForTimeout(30); }        // slow scroll
await page.waitForTimeout(500);
await mark("fast");
for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 320); await page.waitForTimeout(25); }        // a fast flick
await page.waitForTimeout(1500);                                                                       // rest: ease out
await mark("w");
await page.keyboard.down("w"); await page.waitForTimeout(1500); await page.keyboard.up("w");          // hold W
await page.waitForTimeout(900);
await mark("end");
await cdp.send("Page.stopScreencast");
const log = await page.evaluate(() => window.__log);
fs.writeFileSync(`${out}/log.json`, JSON.stringify({ log, marks, times }));
for (const [k, v] of Object.entries(marks)) console.log(k, v.toFixed(0));
const peak = (a, b) => log.filter((r) => r[0] >= a && r[0] < b).reduce((m, r) => [Math.max(m[0], Math.abs(r[2])), Math.max(m[1], r[3]), Math.min(m[2], r[1]), Math.max(m[3], r[1])], [0, 0, 99, 0]);
console.log("slow  |v| amt tRange", peak(marks.slow, marks.fast).map((x) => x.toFixed(2)).join(" "));
console.log("fast  |v| amt tRange", peak(marks.fast, marks.w).map((x) => x.toFixed(2)).join(" "));
console.log("W     |v| amt tRange", peak(marks.w, marks.end).map((x) => x.toFixed(2)).join(" "));
console.log("frames", n);
const fi = (ms) => times.findIndex(([, tt]) => tt >= ms);
console.log("frame at marks", Object.entries(marks).map(([k, v]) => k + ":" + fi(v)).join(" "));
await ctx.close(); await browser.close();
