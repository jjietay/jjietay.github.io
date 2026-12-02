// Checks only: frame times at rest at given story times, with parts of the drawing turned off one at a time, to find
// what costs the GPU time (headless Chrome, real GPU).
// usage: node scripts/check/fps-toggle.mjs <width> <height> <dpr> <t,t,...> [toggles,...] [url]
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
const [W = "2048", H = "995", DPR = "1.25", TS = "3.3", TG = "base,notrans,noshadow,noarm,notank,dpr1,nofog", URL = "http://localhost:3215/"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist",
    // FREE=1: no vsync, no frame rate cap, so a frame takes as long as its work (finer than the 16.7 ms steps)
    ...(process.env.FREE ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : [])] });
const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto(URL, { waitUntil: "load" });
await page.waitForFunction(() => window.__goto && window.__scene && !document.querySelector(".loader"), null, { timeout: 120000 });
await page.waitForTimeout(2000);
await page.mouse.move(+W * 0.66, +H * 0.5);
if (!process.env.GPUT) {} else
// GPU time per frame (EXT_disjoint_timer_query_webgl2): the shadow map pass and the rest of the main draw, apart
await page.evaluate(() => {
  const r = window.__gl, g = r.getContext(), ext = g.getExtension("EXT_disjoint_timer_query_webgl2");
  if (!ext) return;
  const pend = [], res = (window.__gpu = { shadow: [], main: [], other: [] });
  let cur = null;
  const begin = (label) => { if (cur) end(); const q = g.createQuery(); g.beginQuery(ext.TIME_ELAPSED_EXT, q); cur = { q, label }; };
  const end = () => { if (!cur) return; g.endQuery(ext.TIME_ELAPSED_EXT); pend.push(cur); cur = null; };
  const sm = r.shadowMap, sr = sm.render.bind(sm);
  sm.render = (...a) => { const was = cur?.label; end(); begin("shadow"); sr(...a); end(); if (was) begin(was); };
  const orig = r.render.bind(r);
  let depth = 0;
  r.render = (s, c) => { if (depth++ === 0) begin(s === window.__scene ? "main" : "other"); try { orig(s, c); } finally { if (--depth === 0) end(); } };
  const poll = () => {
    for (let i = pend.length - 1; i >= 0; i--) {
      const p = pend[i];
      p.age = (p.age ?? 0) + 1;
      if (!g.getQueryParameter(p.q, g.QUERY_RESULT_AVAILABLE)) { if (p.age > 20) { g.deleteQuery(p.q); pend.splice(i, 1); } continue; }
      const dj = g.getParameter(ext.GPU_DISJOINT_EXT); window.__dj = (window.__dj ?? 0) + (dj ? 1 : 0);
      res[p.label].push(g.getQueryParameter(p.q, g.QUERY_RESULT) / 1e6);
      g.deleteQuery(p.q); pend.splice(i, 1);
    }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
});
const measure = async () => {
  await page.evaluate(() => { if (window.__gpu) for (const k in window.__gpu) window.__gpu[k].length = 0; window.__ft = []; let l = performance.now(); const f = (n) => { window.__ft.push(n - l); l = n; if (window.__ft.length < 130) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.waitForFunction(() => window.__ft.length >= 130, null, { timeout: 30000 }).catch(() => {});
  const ft = (await page.evaluate(() => window.__ft)).slice(10).sort((a, b) => a - b);
  const q = (p) => ft[Math.floor(p * (ft.length - 1))].toFixed(1);
  const mean = (ft.reduce((a, b) => a + b, 0) / ft.length).toFixed(2);
  const gpu = await page.evaluate(() => { const o = { dj: window.__dj ?? 0 }; for (const k in window.__gpu ?? {}) { const a = window.__gpu[k]; if (a.length) o[k] = (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2); } return o; });
  const i = await page.evaluate(() => [window.__gl.info.render.calls, window.__gl.info.render.triangles, window.__gl.domElement.width]);
  return `gpu ${JSON.stringify(gpu)} mean ${mean} med ${q(0.5)} p95 ${q(0.95)} max ${q(1)}  calls ${i[0]} tri ${i[1]} w ${i[2]}`;
};
const set = (k, on) => page.evaluate(([k, on]) => {
  const sc = window.__scene, gl = window.__gl;
  const tank = (() => { let s = null; sc.traverse((o) => { if (!s && /^g_shell_\d+$/.test(o.name)) s = o; }); return s.parent; })();
  const arm = sc.getObjectByName("ur5e_j1")?.parent ?? null;
  const st = (window.__tg ??= {});
  if (k === "notrans") sc.traverse((o) => { const m = o.material; if (m && m.transmission !== undefined) { if (on) { if (m.transmission > 0) { m.userData.tr = m.transmission; m.transmission = 0; } } else if (m.userData.tr) m.transmission = m.userData.tr; } });
  if (k === "noshadow") { sc.traverse((o) => { if (o.isLight && o.castShadow !== undefined) { if (on) { o.userData.cs = o.castShadow; o.castShadow = false; } else o.castShadow = o.userData.cs ?? o.castShadow; } }); sc.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  if (k === "noarm" && arm) { let a = arm; while (a.parent && a.parent !== sc && !a.parent.isScene) a = a.parent; a.visible = !on; st.armHidden = on; }
  if (k === "notank") tank.visible = !on;
  if (k === "nofog") { if (on) { st.fog = sc.fog; sc.fog = null; } else sc.fog = st.fog; sc.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  if (k === "dpr1") gl.__sp(on ? 1 : Math.min(1.25, devicePixelRatio));
  if (k === "trhalf") gl.transmissionResolutionScale = on ? 0.5 : 1;
  if (k === "shadow1k") sc.traverse((o) => { if (o.isDirectionalLight && o.shadow) { o.shadow.mapSize.set(on ? 1024 : 2048, on ? 1024 : 2048); o.shadow.map?.dispose(); o.shadow.map = null; } });
  if (k === "pcf") { gl.shadowMap.type = on ? 1 : 2; sc.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  if (k === "noclearcoat") sc.traverse((o) => { const m = o.material; if (m && m.clearcoat !== undefined) { if (on) { m.userData.cc = m.clearcoat; m.clearcoat = 0; } else m.clearcoat = m.userData.cc ?? m.clearcoat; m.needsUpdate = true; } });
  if (k === "noenv") { if (on) { st.env = sc.environment; sc.environment = null; } else sc.environment = st.env; sc.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  if (k === "noreceive" || k === "tankrecv") sc.traverse((o) => { if (!o.isMesh) return; const floor = o.material?.type === "ShadowMaterial"; if (k === "tankrecv" && floor) return; if (on) { o.userData.rs = o.receiveShadow; o.receiveShadow = false; } else o.receiveShadow = o.userData.rs ?? o.receiveShadow; if (o.material) o.material.needsUpdate = true; });
  if (k === "nocast") sc.traverse((o) => { if (!o.isMesh) return; if (on) { o.userData.cs2 = o.castShadow; o.castShadow = false; } else o.castShadow = o.userData.cs2 ?? o.castShadow; });
  if (k.startsWith("hide:")) document.querySelectorAll(k.slice(5)).forEach((e) => (e.style.display = on ? "none" : ""));
  if (k === "noblend") document.querySelectorAll(".top, .huge").forEach((e) => (e.style.mixBlendMode = on ? "normal" : ""));
  if (k === "noscene") document.querySelector(".scene").style.visibility = on ? "hidden" : "";
  if (k === "oldglass" || k === "oldglassfront") { const m = window.__glassMat ??= (() => { let g = null; sc.traverse((o) => { if (o.material?.userData?.glass) g = o.material; }); return g; })();
    if (on) { m.transmission = 1; m.color.setRGB(0.96, 0.97, 0.98); m.transparent = false; m.depthWrite = true; m.opacity = 1; m.blending = 1; m.side = k === "oldglass" ? 2 : 0; }
    else { m.transmission = 0; m.color.setRGB(0, 0, 0); m.transparent = true; m.depthWrite = false; m.opacity = 0.08; m.blending = 5; m.side = 2; }
    m.needsUpdate = true; }
  if (k === "nodiscard") sc.traverse((o) => { const m = o.material; if (!m || Array.isArray(m) || !m.userData.disPatched) return;
    if (!m.userData.nd) { const prev = m.onBeforeCompile, key = m.customProgramCacheKey; m.userData.nd = { prev, key };
      m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); if (window.__nd) sh.fragmentShader = sh.fragmentShader.replace("if (disk <= uDisF1 && disk >= uDisF2) discard;", ""); };
      m.customProgramCacheKey = () => key.call(m) + (window.__nd ? "|nd" : ""); }
    window.__nd = on; m.needsUpdate = true; });
  if (k === "f2b") gl.setOpaqueSort(on ? (a, b) => (a.groupOrder - b.groupOrder) || (a.renderOrder - b.renderOrder) || (a.z - b.z) || (a.id - b.id) : null);
  if (k === "shadowstill") gl.shadowMap.autoUpdate = !on;
  if (k === "nohud") document.querySelectorAll(".perception, .sentinel-hud, canvas:not(.scene canvas)").forEach((e) => (e.style.display = on ? "none" : ""));
}, [k, on]);
for (const t of TS.split(",")) {
  await page.evaluate((t) => { window.__snap = true; window.__goto(t); }, +t);
  await page.waitForTimeout(900);
  await page.evaluate(() => { window.__snap = false; });
  await page.waitForTimeout(400);
  for (const k of TG.split(",")) {
    const ks = k === "base" ? [] : k.split("+");
    // (the page's adaptive density can change between runs: pin it for each measurement)
    await page.evaluate(() => { const g = window.__gl; g.__sp ??= g.setPixelRatio.bind(g); g.setPixelRatio = () => {}; g.__sp(Math.min(1.25, devicePixelRatio)); });
    for (const x of ks) await set(x, true);
    await page.waitForTimeout(250);
    console.log(`t=${t} ${k.padEnd(22)}`, await measure());
    for (const x of ks.reverse()) await set(x, false);
  }
}
await browser.close();
