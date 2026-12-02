// Checks only: phone (390x844, touch): a finger slides across the start screen; frames from the DevTools screencast.
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:3215/", { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 90000 });
await page.waitForTimeout(1500);
const cdp = await ctx.newCDPSession(page);
let n = 0;
cdp.on("Page.screencastFrame", async (f) => {
  fs.writeFileSync(`${out}/f${String(n++).padStart(4, "0")}.jpg`, Buffer.from(f.data, "base64"));
  await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80, maxWidth: 1170, maxHeight: 2532 });
const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
const scrollY = async () => page.evaluate(() => window.scrollY);
console.log("scrollY before", await scrollY());
// a sideways slide across the tank, then back with a little up-down, then lift the finger
await touch("touchStart", 40, 430);
for (let i = 0; i <= 50; i++) { await touch("touchMove", 40 + i * 6.2, 430 + Math.sin(i / 6) * 12); await page.waitForTimeout(16); }
for (let i = 0; i <= 40; i++) { await touch("touchMove", 350 - i * 4, 430 + Math.sin(i / 5) * 25); await page.waitForTimeout(16); }
await touch("touchEnd");
await page.waitForTimeout(800);
console.log("scrollY after", await scrollY());
await cdp.send("Page.stopScreencast");
console.log("frames", n);
await browser.close();
