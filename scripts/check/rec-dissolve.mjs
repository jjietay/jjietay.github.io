// Checks only: the point-cloud dissolve at the hand-over (start screen -> P-01), 1920x1080.
// usage: node scripts/check/rec-dissolve.mjs <outdir> [step|real|fps]
//   step: story time in small steps (camera without easing), one screenshot each: frame-by-frame check of the cut
//   real: the story time runs from 0.55 to 1.32 at the speed of the way out (about 3 s), DevTools screencast frames
//   flip: story time 0.62 .. 1.32 in steps of one 20 fps frame at the way-out speed, the pointer moving over the
//         tank: frames for a real-speed flipbook (one screenshot per step, so a slow frame can not drop a step)
//   fps:  the same run three times, with frame times (no screencast); the pointer moves over the tank
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [out, mode = "step"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 90000 });
await page.waitForTimeout(1500);
const A = 0.55, B = 1.32, RATE = 0.42 / (1.25 * 1.3);   // story time per second on the way out (page.tsx cutTo)

if (mode === "flip") {
  const step = RATE / 20;
  let i = 0;
  for (let t = 0.62; t <= 1.32; t += step, i++) {
    await page.mouse.move(960 + Math.cos(i * 0.12) * 160, 760 + Math.sin(i * 0.12) * 70);
    await page.evaluate((t) => { window.__snap = true; window.__goto(t); }, t);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    await page.screenshot({ path: `${out}/p${String(i).padStart(3, "0")}_${t.toFixed(3)}.jpg`, type: "jpeg", quality: 75 });
  }
} else if (mode === "step") {
  await page.mouse.move(60, 60);
  const ts = [];
  for (let t = 0.66; t <= 1.3001; t += 0.02) ts.push(+t.toFixed(3));
  for (const t of [0.97, 0.98, 0.99, 0.995, 1.0, 1.005, 1.01, 1.02, 1.03]) if (!ts.includes(t)) ts.push(t);
  ts.sort((a, b) => a - b);
  for (const t of ts) {
    await page.evaluate((t) => { window.__snap = true; window.__goto(t); }, t);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    await page.screenshot({ path: `${out}/s${t.toFixed(3)}.jpg`, type: "jpeg", quality: 75 });
  }
} else {
  const run = async (tag, rec) => {
    await page.evaluate((a) => { window.__snap = false; window.__goto(a); }, A);
    await page.waitForTimeout(600);
    let n = 0; const cdp = rec ? await ctx.newCDPSession(page) : null;
    if (cdp) {
      cdp.on("Page.screencastFrame", async (f) => {
        fs.writeFileSync(`${out}/f${String(n++).padStart(4, "0")}.jpg`, Buffer.from(f.data, "base64"));
        await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: 960, maxHeight: 540, everyNthFrame: 1 });
    }
    // the story time runs in the page's own frames; the pointer circles over the tank in the middle part
    const mv = (async () => { for (let i = 0; i < 160; i++) { const a = i * 0.09; await page.mouse.move(960 + Math.cos(a) * 140, 700 + Math.sin(a) * 90); await page.waitForTimeout(18); } })();
    const ft = await page.evaluate(({ A, B, RATE }) => new Promise((res) => {
      const ft = []; let last = performance.now(); const t0 = last;
      const f = (now) => {
        const t = A + ((now - t0) / 1000) * RATE;
        if (now - last > 20) (window.__spk ??= []).push(`${(now - last).toFixed(0)}ms@${t.toFixed(3)}`);
        ft.push(now - last); last = now;
        window.__goto(Math.min(B, t));
        if (t < B) requestAnimationFrame(f); else setTimeout(() => res(ft), 500);
      };
      requestAnimationFrame(f);
    }), { A, B, RATE });
    await mv;
    if (cdp) await cdp.send("Page.stopScreencast");
    const s = ft.slice(5).sort((a, b) => a - b), q = (p) => s[Math.floor(p * (s.length - 1))].toFixed(1);
    console.log("spikes (time, story time):", await page.evaluate(() => (window.__spk ?? []).splice(0).join(" ")));
    console.log(tag, "frames", ft.length, "median", q(0.5), "p95", q(0.95), "max", q(1), ">20ms", s.filter((x) => x > 20).length, rec ? `screencast ${n}` : "");
  };
  if (mode === "real") await run("real", true);
  else for (let i = 0; i < 3; i++) await run(`fps ${i + 1}`, false);
  console.log("canvas w", await page.evaluate(() => document.querySelector(".scene canvas").width));
}
await ctx.close(); await browser.close();
