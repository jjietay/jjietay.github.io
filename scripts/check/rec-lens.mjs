// Checks only: record a real-speed clip of the X-ray lens on the start screen (Playwright screencast), 1920x1080.
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
import fs from "node:fs";
fs.mkdirSync(out, { recursive: true });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage();
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 90000 });
await page.waitForTimeout(1500);
// frames from the DevTools screencast (each one saved with its time), at the page's own frame rate
const cdp = await ctx.newCDPSession(page);
let n = 0; const times = [];
cdp.on("Page.screencastFrame", async (f) => {
  fs.writeFileSync(`${out}/f${String(n).padStart(4, "0")}.jpg`, Buffer.from(f.data, "base64"));
  times.push(f.metadata.timestamp); n++;
  await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
const t0 = Date.now();
const path = [];
// 1) come in from the left, slow, rest on the tank; 2) a quick swipe across; 3) small circles over the tank
for (let i = 0; i <= 60; i++) path.push([500 + i * 7.3, 560 + Math.sin(i / 9) * 30]);
for (let i = 0; i < 40; i++) path.push(null);
for (let i = 0; i <= 18; i++) path.push([960 - 400 + i * 45, 520 + i * 4]);
for (let i = 0; i < 40; i++) path.push(null);
for (let i = 0; i <= 120; i++) path.push([960 + Math.cos(i / 10) * 70, 540 + Math.sin(i / 10) * 55]);
for (let i = 0; i < 40; i++) path.push(null);
for (const p of path) { if (p) await page.mouse.move(p[0], p[1]); await page.waitForTimeout(16); }
await cdp.send("Page.stopScreencast");
console.log("recorded ms", Date.now() - t0, "frames", n);
fs.writeFileSync(`${out}/times.json`, JSON.stringify(times));
await ctx.close(); await browser.close();
