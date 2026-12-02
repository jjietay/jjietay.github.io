// Checks only: hub -> click an option -> the Back button. The page must come back to the selection (and from P-02 to P-02).
import { chromium } from "/home/jj/Documents/Personal Projects/personal-website/node_modules/playwright-core/index.mjs";
const out = process.argv[2];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--headless=new", "--use-angle=gl-egl", "--use-gl=angle", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const ready = () => p.waitForFunction(() => window.__goto && !document.querySelector(".loader"), null, { timeout: 90000 });
await p.goto("http://localhost:3215/", { waitUntil: "load" }); await ready(); await p.waitForTimeout(1500);
for (const [t, sel, tag] of [[17.1, ".hub-opts .opt >> nth=0", "hub"], [6.3, "header a >> text=Resume", "p02"]]) {
  await p.evaluate((t) => { window.__snap = true; window.__goto(t); }, t); await p.waitForTimeout(1500);
  const y0 = await p.evaluate(() => window.scrollY);
  await p.click(sel); await p.waitForURL((u) => !u.pathname.endsWith("3215/") && u.pathname !== "/", { timeout: 20000 });
  await p.waitForTimeout(1200);
  await p.goBack({ waitUntil: "load" }); await ready(); await p.waitForTimeout(2500);
  console.log(tag, "scrollY before", y0, "after Back", await p.evaluate(() => window.scrollY), "url", p.url());
  await p.screenshot({ path: `${out}/back_${tag}.jpg`, type: "jpeg", quality: 70 });
}
await b.close();
