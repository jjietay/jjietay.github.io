// Checks only: a short Chrome trace (2 s) at rest at one story time, then the busiest tasks per thread.
// usage: node scripts/check/trace-at.mjs <t> <out.json> [width] [height] [dpr] [setup js]
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [T0 = "3.3", out = "trace.json", W = "2048", H = "995", DPR = "1.25", SETUP = "", STEPS = "0"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR });
const page = await ctx.newPage();
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 120000 });
await page.waitForTimeout(6000);
await page.mouse.move(+W * 0.66, +H * 0.5);
await page.evaluate((t) => { window.__snap = true; window.__goto(t); }, +T0);
await page.waitForTimeout(900);
await page.evaluate(() => { window.__snap = false; window.__gl.setPixelRatio(Math.min(1.25, devicePixelRatio)); });
if (SETUP) await page.evaluate(SETUP);
await page.waitForTimeout(800);
await browser.startTracing(page, { path: out, categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "gpu", "viz", "cc", "toplevel", "benchmark"] });
if (+STEPS) { for (let i = 0; i < +STEPS; i++) { await page.mouse.wheel(0, 80); await page.waitForTimeout(45); } await page.waitForTimeout(500); }
else await page.waitForTimeout(2000);
await browser.stopTracing();
await browser.close();
const ev = JSON.parse(fs.readFileSync(out)).traceEvents ?? JSON.parse(fs.readFileSync(out));
const names = {};
for (const e of ev) if (e.name === "thread_name") names[`${e.pid}:${e.tid}`] = e.args.name;
const agg = {};
for (const e of ev) if (e.ph === "X" && e.dur) { const k = `${names[`${e.pid}:${e.tid}`] ?? e.tid} | ${e.name}`; (agg[k] ??= { n: 0, d: 0 }); agg[k].n++; agg[k].d += e.dur / 1000; }
const rows = Object.entries(agg).sort((a, b) => b[1].d - a[1].d).slice(0, 40);
for (const [k, v] of rows) console.log(v.d.toFixed(0).padStart(7), "ms", String(v.n).padStart(5), k);
// the long tasks (over 30 ms) on any thread, with the longest events nested in them
const X = ev.filter((e) => e.ph === "X" && e.dur);
for (const e of X.filter((e) => e.dur > 30000 && /RunTask|ThreadControllerImpl::RunTask/.test(e.name) && e.name === "ThreadControllerImpl::RunTask")) {
  const th = names[`${e.pid}:${e.tid}`];
  const inner = X.filter((c) => c.pid === e.pid && c.tid === e.tid && c.ts >= e.ts && c.ts + c.dur <= e.ts + e.dur && c !== e && c.dur > 4000).sort((a, b) => b.dur - a.dur).slice(0, 8);
  console.log(`LONG ${(e.dur / 1000).toFixed(0)} ms on ${th}:`, inner.map((c) => `${c.name}${c.args?.data?.functionName ? "(" + c.args.data.functionName + ")" : ""}${c.args?.data?.url ? "@" + c.args.data.url.split("/").pop() + ":" + c.args.data.lineNumber : ""} ${(c.dur / 1000).toFixed(0)}`).join(" | "));
}
