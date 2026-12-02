// Checks only: frame times of the whole main story with a real wheel scroll (small steps, like a hand), from the
// hero's way out to the hub, in headless Chrome on the real GPU. One line per story part: frame interval median /
// p95 / max, frames over 20 ms, the page script time per frame (all requestAnimationFrame callbacks), the CPU time of
// the main draw call, new shader programs and textures. It also checks the motion itself: P-01's joints, gripper and
// tank pose per drawn frame, and the frames where the story time stands still between moving frames (a step).
// usage: node scripts/check/fps-story.mjs <out.json> [width] [height] [dpr] [from] [to] [px per wheel step] [ms between steps] [url]
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
import fs from "node:fs";
const [out = "fps-story.json", W = "1920", H = "1080", DPR = "1", A = "0.35", B = "17.0", STEP = "80", GAP = "45",
  URL = "http://localhost:3215/"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); });
// every requestAnimationFrame callback is timed; the callbacks of one frame share one time stamp
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  const fr = (window.__fr = []);
  let cur = null;
  window.__frOn = false;
  window.requestAnimationFrame = (cb) => raf((ts) => {
    const a = performance.now();
    if (window.__frOn && (!cur || cur.ts !== ts)) { cur = { ts, js: 0, t: window.__t ? window.__t() : 0, sy: window.scrollY }; fr.push(cur); }
    try { cb(ts); } finally { if (cur && cur.ts === ts) cur.js += performance.now() - a; }
  });
});
await page.goto(URL, { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 120000 });
await page.waitForTimeout(2000);
const info = await page.evaluate(() => {
  const g = window.__gl.getContext(), e = g.getExtension("WEBGL_debug_renderer_info");
  return { gpu: e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?", canvas: [window.__gl.domElement.width, window.__gl.domElement.height], dpr: devicePixelRatio };
});
console.log(JSON.stringify(info));
// each draw of the main scene: the state as drawn
await page.evaluate(() => {
  const gl = window.__gl, sc = window.__scene, orig = gl.render.bind(gl);
  const j = [1, 2, 3, 4, 5, 6].map((i) => sc.getObjectByName(`ur5e_j${i}`));
  const fin = sc.getObjectByName("rg2_left_finger"), tcp = sc.getObjectByName("rg2_tcp");
  let shell = null; sc.traverse((o) => { if (!shell && /^g_shell_\d+$/.test(o.name)) shell = o; });
  const dr = (window.__dr = []);
  gl.render = (s, c) => {
    const a = performance.now();
    orig(s, c);
    if (s !== sc || !window.__frOn) return;
    const m = shell.matrixWorld.elements, p = tcp.matrixWorld.elements, cp = c.matrixWorld.elements;
    dr.push({ now: a, rc: performance.now() - a, t: window.__t(), calls: gl.info.render.calls, tri: gl.info.render.triangles,
      prog: gl.info.programs.length, tex: gl.info.memory.textures, q: j.map((o) => o.rotation.y), f: fin.rotation.x,
      tank: [m[12], m[13], m[14]], tcp: [p[12], p[13], p[14]], cam: [cp[12], cp[13], cp[14]] });
  };
});
await page.mouse.move(+W * 0.66, +H * 0.5);
await page.evaluate((t) => { window.__snap = true; window.__goto(t); }, +A);
await page.waitForTimeout(900);
await page.evaluate(() => { window.__snap = false; });
await page.waitForTimeout(500);
await page.evaluate(() => { window.__frOn = true; });
const t0 = Date.now();
for (let i = 0; i < 4000; i++) {
  const t = await page.evaluate(() => window.__t());
  if (t >= +B) break;
  await page.mouse.wheel(0, +STEP);
  await page.waitForTimeout(+GAP);
}
await page.waitForTimeout(800);
const data = await page.evaluate(() => { window.__frOn = false; return { fr: window.__fr, dr: window.__dr }; });
console.log("scroll took", ((Date.now() - t0) / 1000).toFixed(1), "s; frames", data.fr.length, "draws", data.dr.length);
fs.writeFileSync(out, JSON.stringify({ info, W, H, DPR, ...data }));
await browser.close();
