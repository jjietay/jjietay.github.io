// Checks only: P-02 hover cards. Mouse over a part -> its card beside the pointer; another part -> that card; off the
// parts -> closed. Phone: a tap opens the card in the middle, a tap on no part closes it.
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
const out = process.argv[2];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const centres = (p) => p.evaluate(() => {
  const g = new Map();
  window.__scene.traverse((o) => { const m = /^g_(.+)_\d+$/.exec(o.name); if (m && o.isMesh) { if (!g.has(m[1])) g.set(m[1], []); g.get(m[1]).push(o); } });
  const res = {};
  for (const [k, list] of g) {
    const c = list[0].position.clone().set(0, 0, 0);
    for (const o of list) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); c.add(o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld)); }
    c.divideScalar(list.length).project(window.__cam);
    res[k] = [Math.round(((c.x + 1) / 2) * innerWidth), Math.round(((1 - c.y) / 2) * innerHeight)];
  }
  return res;
});
const state = (p) => p.evaluate(() => { const c = document.querySelector(".part-card"); const r = c.getBoundingClientRect(); return { open: c.classList.contains("is-open"), hover: c.classList.contains("is-hover"), title: c.querySelector("h3")?.textContent ?? "", x: Math.round(r.left), y: Math.round(r.top) }; });
for (const phone of [false, true]) {
  const p = await b.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
  await p.goto("http://localhost:3215/", { waitUntil: "load" });
  await p.waitForFunction(() => window.__goto && !document.querySelector(".loader"), null, { timeout: 90000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { window.__snap = true; window.__goto(6.3); }); await p.waitForTimeout(2000);
  const c = await centres(p);
  if (!phone) {
    for (const [k, tag] of [["pi", "1_pi"], ["mdd", "2_mdd"], [null, "3_off"], ["lidar", "4_lidar"]]) {
      const [x, y] = k ? c[k] : [40, 760];
      await p.mouse.move(x, y, { steps: 8 }); await p.waitForTimeout(450);
      console.log("desktop", tag, JSON.stringify(await state(p)));
      await p.screenshot({ path: `${out}/hc_${tag}.jpg`, type: "jpeg", quality: 70 });
    }
  } else {
    await p.touchscreen.tap(...c.pi); await p.waitForTimeout(600);
    console.log("phone tap pi", JSON.stringify(await state(p)));
    await p.screenshot({ path: `${out}/hc_phone.jpg`, type: "jpeg", quality: 70 });
  }
  await p.close();
}
await b.close();
