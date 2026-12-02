"use client";
// P-03 SENTINEL on screen. SENTINEL decides from three sensors, so the page shows each one:
//   CAMERA  the 3D view itself; its tile says LIVE. At T.camDrop the camera turns off: the whole 3D view goes off like
//           an old monitor (it collapses to a bright line, then a dot, then black), with electrical noise and
//           CAM 0 / NO SIGNAL; the tile says OFF, and the camera's own detection box goes (components/Scene.tsx).
//           This is the animation of the old camera button, now played when the scroll passes T.camDrop (and the
//           screen comes back on when the scroll goes back up past it). Before it, the picture starts to fail: GLITCH
//           (below) tears it here and there, more and more often as the drop comes near.
//   RF      a live spectrum strip; AUDIO a live waveform. Both grow as the drone comes closer.
//   VERDICT large type: what SENTINEL says now, from the real TRIDENT replay (sentinelAt), for the sensors that are on:
//           with the camera off, RF and audio alone still say DETECTED. Then the flat ST screen comes on (FlatRun.tsx).
// Plain DOM over the canvas, updated in one rAF loop (no React re-render per frame).
//
// GLITCH: a light 2D canvas just above the 3D view (under the text). Just after the 3D scene draws (live.afterDraw,
// while its picture can still be copied), it draws a few short-lived faults over it: a slice of the picture torn
// sideways, a patch of blocky noise, a bright line of interference, a band with its red split from its green and
// blue. How often they come is set by the scroll (none until T.camDrop - GLITCH_IN, then more and more up to the
// drop); which ones and where is random, in real time, so the failing picture flickers even when the scroll stops.
// Nothing is drawn after the drop (the CRT off takes over), and the layer is clear again on the way back up.
import { useEffect, useRef } from "react";
import { T } from "@/three/motion";
import { live } from "@/three/live";
import { sentinelAt } from "@/three/sentinelData";
import sentinel from "@/content/data/sentinel.json";
import { sections } from "@/content/story";

// the SENTINEL text panel's window: the sensor tiles and the verdict fade out with it, the same way (app/page.tsx
// fadePanels), so only the header stays (JJ)
const P03 = sections.find((x) => x.id === "p03")!;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const GLITCH_IN = 0.45;   // the picture starts to fail this long (story time) before the drop

type Fault = { kind: "tear" | "blocks" | "line" | "rgb"; y: number; h: number; dx: number; x: number; w: number; life: number };

/** One fault at strength g (0..1): where, how big, how long (frames). Sizes are in CSS px of a 970 px high view. */
function fault(g: number, H: number, W: number): Fault {
  const r = Math.random(), sc = H / 970, sgn = Math.random() < 0.5 ? -1 : 1;
  // most faults cross the drone (the camera's look point), where the picture has something to break
  const y = Math.random() < 0.6 ? live.focus.y + (Math.random() - 0.5) * 0.3 * H : Math.random() * H, life = 2 + Math.floor(Math.random() * (2 + 3 * g));
  if (r < 0.42) return { kind: "tear", y, h: (4 + Math.random() * 34) * sc, dx: sgn * (8 + Math.random() * 60) * (0.4 + g) * sc, x: 0, w: W, life };
  if (r < 0.66) {
    const w = (60 + Math.random() * 220) * sc;
    return { kind: "blocks", y, h: (20 + Math.random() * 70) * sc, dx: 0, x: Math.random() < 0.6 ? live.focus.x - w / 2 + (Math.random() - 0.5) * 0.25 * W : Math.random() * W * 0.85, w, life };
  }
  if (r < 0.86) return { kind: "line", y, h: 1 + Math.random() * 2, dx: 0, x: 0, w: W, life: life + 3 };
  return { kind: "rgb", y, h: (30 + Math.random() * 120) * sc, dx: (3 + Math.random() * 6) * (0.5 + g) * sc, x: 0, w: W, life };
}

export default function SentinelHud({ progress }: { progress: React.RefObject<number> }) {
  const root = useRef<HTMLDivElement>(null);
  const cam = useRef<HTMLDivElement>(null);
  const noise = useRef<HTMLCanvasElement>(null);
  const rf = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLCanvasElement>(null);
  const verdict = useRef<HTMLParagraphElement>(null);
  const prob = useRef<HTMLSpanElement>(null);
  const glitch = useRef<HTMLCanvasElement>(null);
  const tiles = useRef<HTMLDivElement>(null);
  const verdictBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0, last = "", state = "", darkTimer = 0;
    const scene = () => document.querySelector<HTMLElement>(".scene");
    const nctx = noise.current!.getContext("2d")!;
    const img = nctx.createImageData(160, 90);
    const strip = (c: HTMLCanvasElement | null) => {
      if (!c) return null;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const ctx = c.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#ecece8"; ctx.strokeStyle = "#ecece8";
      return { ctx, w, h };
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const t = progress.current ?? 0;
      // CAMERA: the 3D view is "on" before T.camDrop, "off" in the flat run, and "day" (on, no animation) after it.
      // on -> off cuts straight to CAM 0 / NO SIGNAL; off -> on plays the CRT on (both in real time, as the old button did). The 3D view
      // comes back on in the day under the colour at the end of the dive, so there it changes at once.
      // The CRT clips the canvas (clip-path); it never scales it: a scaled canvas measures 0 x 0, and the renderer
      // would then draw at size 0.
      const next = t <= T.camDrop ? "on" : t < T.flat[1] ? "off" : "day";
      if (next !== state) {
        const el = scene();
        if (el) {
          el.classList.remove("crt-on", "crt-gone");
          // (straight to NO SIGNAL: the CRT collapse showed the clean picture, with the drone, after the failing one: JJ)
          if (next === "off") el.classList.add("crt-gone");
          else if (next === "on" && state === "off") el.classList.add("crt-on");
        }
        // (the page behind stays black while the CRT on plays, or the paper colour flashes round the opening line)
        clearTimeout(darkTimer);
        if (next === "on" && state === "off") darkTimer = window.setTimeout(() => document.documentElement.classList.remove("cam-off"), 420);
        else document.documentElement.classList.toggle("cam-off", next === "off");
        root.current?.classList.toggle("is-off", next === "off");
        cam.current?.classList.toggle("is-on", next !== "off");
        const lbl = cam.current?.querySelector(".sn-cam");
        if (lbl) lbl.textContent = next === "off" ? "○ OFF" : "● LIVE";
        state = next;
      }
      const [a, b] = T.sentinelSensors;
      const show = clamp01((t - (a - 0.15)) / 0.3) * (1 - clamp01((t - (T.crtOn[0] - 0.14)) / 0.14));
      // the drone comes in: louder, stronger; it flies away: a little weaker again
      const near = clamp01((t - T.droneSeen) / (T.droneClose - T.droneSeen)) * (1 - 0.5 * clamp01((t - T.droneOut) / (T.camDrop - T.droneOut)));
      if (root.current) { root.current.style.opacity = show.toFixed(3); root.current.style.visibility = show > 0.01 ? "visible" : "hidden"; }
      const out = clamp01((P03.to - t - 0.05) / 0.3).toFixed(3);
      if (tiles.current && tiles.current.style.opacity !== out) { tiles.current.style.opacity = out; if (verdictBox.current) verdictBox.current.style.opacity = out; }
      if (show <= 0.01) return;

      // NO SIGNAL: electrical noise with a rolling bright band
      if (state === "off") {
        const d = img.data, roll = (now / 9) % 90;
        for (let y = 0; y < 90; y++) {
          const band = Math.abs(y - roll) < 6 ? 60 : 0;
          for (let x = 0; x < 160; x++) {
            const i = (y * 160 + x) * 4, v = (Math.random() * 120 + band) | 0;
            d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
          }
        }
        nctx.putImageData(img, 0, 0);
      }
      // RF: a spectrum of the 2.4 GHz band; the drone's hop is the tall bar that moves left to right
      const r = strip(rf.current);
      if (r) {
        const n = 40, hop = Math.floor(now / 210) % 12;
        for (let i = 0; i < n; i++) {
          const base = 0.12 + 0.18 * Math.random();
          const peak = Math.abs(i - (2 + hop * 3)) < 1.5 ? 0.35 + 0.6 * near : 0;
          const bh = Math.min(1, base + peak) * (r.h - 4);
          r.ctx.globalAlpha = peak ? 1 : 0.55;
          r.ctx.fillRect(i * (r.w / n), r.h - bh, r.w / n - 1.5, bh);
        }
        r.ctx.globalAlpha = 1;
      }
      // AUDIO: the propellers' buzz (a few harmonics), louder as it nears
      const au = strip(audio.current);
      if (au) {
        au.ctx.lineWidth = 1.2; au.ctx.beginPath();
        const amp = (0.12 + 0.8 * near) * (au.h / 2 - 2);
        for (let x = 0; x <= au.w; x += 2) {
          const k = x / au.w * 40 + now / 40;
          const y = au.h / 2 + amp * (0.6 * Math.sin(k) + 0.3 * Math.sin(k * 2.03 + 1) + 0.25 * (Math.random() - 0.5));
          if (x === 0) au.ctx.moveTo(x, y); else au.ctx.lineTo(x, y);
        }
        au.ctx.stroke();
      }
      // the verdict, from the real replay: it listens until the drone hovers (T.droneClose); then its own answer
      const s = sentinelAt(Math.min(t, b));
      const word = t < T.droneClose ? "LISTENING" : s.drone ? "DETECTED" : "CLEAR";
      if (verdict.current && word !== last) {
        last = word;
        verdict.current.textContent = word;
        verdict.current.classList.remove("stamp"); void verdict.current.offsetWidth; verdict.current.classList.add("stamp");
      }
      if (prob.current) prob.current.textContent = `${s.drone ? "DRONE" : "NO DRONE"} / P = ${s.p.toFixed(2)} / THRESHOLD ${sentinel.threshold.toFixed(2)}`;
    };
    raf = requestAnimationFrame(tick);

    // GLITCH (see the top of the file). The failing camera picture, in layers, all stronger as the drop comes near:
    //   - grain (analog static) and scan lines over the picture, all the time;
    //   - BURSTS: a few frames of heavy failure, more often and longer near the drop. In a burst the picture shakes,
    //     can lose its vertical hold (it rolls up, with a black bar at the seam), can freeze on an old frame, can drop
    //     to black or flash, and the old faults (tears, blocky noise, interference lines, RGB split) come thick;
    //   - in the last part before the drop it fails all the time; then the CRT off (CAM 0 / NO SIGNAL) takes over.
    // The shake moves only the copy of the 3D picture on this layer (a CSS transform on the 3D canvas made it measure
    // 0 x 0), so the text and the sensor tiles stay still.
    const gc = glitch.current!, gx = gc.getContext("2d")!;
    const band = document.createElement("canvas"), bx = band.getContext("2d")!;   // one band of the picture (RGB split)
    const held = document.createElement("canvas"), hx = held.getContext("2d")!;   // a frozen frame
    const grain = document.createElement("canvas"); grain.width = 480; grain.height = 272;
    const grx = grain.getContext("2d")!, gimg = grx.createImageData(480, 272);
    const lines = document.createElement("canvas"); lines.width = 4; lines.height = 3;
    { const lx = lines.getContext("2d")!; lx.fillStyle = "rgba(0,0,0,0.55)"; lx.fillRect(0, 2, 4, 1); }
    let faults: Fault[] = [], drawn = false, burst = 0, burstK = 0, roll = 0, rollV = 0, freeze = 0, frame = 0;
    live.afterDraw = () => {
      const t = progress.current ?? 0;
      // from the drop until the 3D view rests: all black here, so no clean frame of the picture shows between the last
      // failing frame and NO SIGNAL (which the HUD's own loop puts up a frame later)
      if (t >= T.camDrop && t < T.flat[0]) {
        const W = window.innerWidth, H = window.innerHeight;
        if (gc.width !== W || gc.height !== H) { gc.width = W; gc.height = H; }
        gx.fillStyle = "#050505"; gx.fillRect(0, 0, W, H);
        drawn = true; faults = []; burst = 0;
        return;
      }
      const g = t < T.camDrop ? clamp01((t - (T.camDrop - GLITCH_IN)) / GLITCH_IN) : 0;
      if (g <= 0 && !drawn) { faults = []; burst = 0; return; }
      const W = window.innerWidth, H = window.innerHeight;
      if (gc.width !== W || gc.height !== H) { gc.width = W; gc.height = H; }
      if (drawn) gx.clearRect(0, 0, W, H);
      drawn = false;
      if (g <= 0) { faults = []; burst = 0; return; }
      const src = document.querySelector<HTMLCanvasElement>(".scene canvas");
      if (!src) return;
      frame++;
      const k = src.width / W, sc = H / 970;                   // picture pixels per CSS px; size of a 970 px view
      // bursts: start at random, more often and longer near the drop; the last part fails all the time
      if (burst <= 0 && Math.random() < 0.012 + 0.16 * g * g) { burst = 3 + Math.floor(Math.random() * (4 + 16 * g)); burstK = 0.45 + 0.55 * Math.random(); }
      const end = clamp01((g - 0.82) / 0.18);
      const L = Math.min(1, 0.18 * g + (burst > 0 ? burstK * (0.45 + 0.55 * g) : 0) + end);
      if (burst > 0) burst--;
      // the picture: shaken, rolled, frozen (only drawn when it moves, so a calm frame costs nothing here)
      const shake = L > 0.3 ? L * L : 0;
      const dx = (Math.random() - 0.5) * 34 * shake * sc, dy = (Math.random() - 0.5) * 14 * shake * sc;
      if (L > 0.55 && rollV === 0 && Math.random() < 0.06 * L) rollV = (0.02 + 0.05 * Math.random()) * H * (Math.random() < 0.7 ? -1 : 1);
      if (rollV !== 0) { roll += rollV; rollV *= 0.93; if (Math.abs(rollV) < 0.6) { rollV = 0; } }
      roll *= rollV === 0 ? 0.6 : 1;                           // it catches its hold again
      if (Math.abs(roll) < 0.5) roll = 0;
      if (freeze <= 0 && L > 0.5 && Math.random() < 0.05 * L) {
        freeze = 2 + Math.floor(Math.random() * 6);
        if (held.width !== src.width || held.height !== src.height) { held.width = src.width; held.height = src.height; }
        hx.drawImage(src, 0, 0);
      }
      const pic: CanvasImageSource = freeze > 0 ? held : src;
      if (freeze > 0) freeze--;
      if (shake > 0 || roll !== 0 || pic === held) {
        const r = ((roll % H) + H) % H;
        gx.fillStyle = "#030303"; gx.fillRect(0, 0, W, H);
        gx.drawImage(pic, 0, 0, src.width, src.height, dx, dy + r, W, H);
        if (r > 0) { gx.drawImage(pic, 0, 0, src.width, src.height, dx, dy + r - H, W, H); gx.fillStyle = "#000"; gx.fillRect(0, r - 9 * sc, W, 18 * sc); }
      }
      // a frame drops to black, or flashes
      if (L > 0.6 && Math.random() < 0.035 * L) { gx.fillStyle = "#000"; gx.fillRect(0, 0, W, H); }
      else if (L > 0.4 && Math.random() < 0.05 * L) { gx.fillStyle = `rgba(230,234,240,${0.08 + 0.12 * Math.random()})`; gx.fillRect(0, 0, W, H); }
      // the faults: thick in a burst
      const n = Math.random() < 0.04 + 0.6 * L * L ? 1 + Math.floor(L * 3 * Math.random()) : 0;
      for (let i = 0; i < n; i++) faults.push(fault(Math.max(g, L), H, W));
      for (const f of faults) {
        const y = Math.round(f.y), h = Math.max(1, Math.round(f.h));
        if (f.kind === "tear") {                               // the slice jumps sideways; black where it left
          gx.fillStyle = "#050505"; gx.fillRect(0, y, W, h);
          gx.drawImage(src, 0, y * k, W * k, h * k, f.dx, y, W, h);
        } else if (f.kind === "blocks") {                      // blocky noise: coarse grey squares
          const s2 = Math.max(6, Math.round(h / 5));
          for (let by = y; by < y + h; by += s2) for (let bxx = f.x; bxx < f.x + f.w; bxx += s2) {
            if (Math.random() < 0.35) continue;
            const v = (Math.random() * 150) | 0;
            gx.fillStyle = `rgba(${v},${v},${v + 8},0.85)`; gx.fillRect(bxx, by, s2, s2);
          }
        } else if (f.kind === "line") {                        // a line of interference, and a faint band round it
          gx.fillStyle = "rgba(255,255,255,0.05)"; gx.fillRect(0, y - 10, W, 20);
          gx.fillStyle = `rgba(232,236,242,${0.35 + Math.random() * 0.35})`; gx.fillRect(0, y, W, h);
          f.y += 3;
        } else {                                               // RGB split: red one way, green and blue the other
          if (band.width !== W || band.height !== h) { band.width = W; band.height = h; }
          gx.fillStyle = "#000"; gx.fillRect(0, y, W, h);
          gx.globalCompositeOperation = "lighter";
          for (const [col, ddx] of [["#ff0000", f.dx], ["#00ffff", -f.dx]] as const) {
            bx.globalCompositeOperation = "copy"; bx.drawImage(src, 0, y * k, W * k, h * k, 0, 0, W, h);
            bx.globalCompositeOperation = "multiply"; bx.fillStyle = col; bx.fillRect(0, 0, W, h);
            gx.drawImage(band, ddx, y);
          }
          gx.globalCompositeOperation = "source-over";
        }
        f.life--;
      }
      faults = faults.filter((f) => f.life > 0);
      // grain (new every other frame) and scan lines, over all of it
      if (frame % 2 === 0) {
        const d = gimg.data;
        for (let i = 0; i < d.length; i += 4) { const v = (Math.random() * 255) | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
        grx.putImageData(gimg, 0, 0);
      }
      gx.globalCompositeOperation = "screen";
      // (fine and faint: the picture must stay readable; the failure shows in the shake, roll, tears and splits)
      gx.globalAlpha = 0.025 + 0.16 * L * L;
      gx.drawImage(grain, 0, 0, W, H);
      gx.globalCompositeOperation = "source-over";
      gx.globalAlpha = 0.15 + 0.3 * g;
      gx.fillStyle = gx.createPattern(lines, "repeat")!; gx.fillRect(0, 0, W, H);
      gx.globalAlpha = 1;
      drawn = true;
    };

    return () => {
      live.afterDraw = null;
      cancelAnimationFrame(raf); clearTimeout(darkTimer);
      scene()?.classList.remove("crt-on", "crt-gone");
      document.documentElement.classList.remove("cam-off");
    };
  }, [progress]);

  return (
    <>
      <canvas ref={glitch} className="sn-glitch" aria-hidden="true" />
      <div ref={root} className="sn-hud">
        <div className="sn-static">
          <canvas ref={noise} width={160} height={90} />
          <p className="mono">CAM 0 / NO SIGNAL</p>
        </div>
        <div ref={tiles} className="sn-tiles mono">
          <div ref={cam} className="sn-tile is-on"><span>Camera</span><b className="sn-cam">● LIVE</b></div>
          <div className="sn-tile is-on"><span>RF / 2.4 GHz</span><canvas ref={rf} /></div>
          <div className="sn-tile is-on"><span>Audio</span><canvas ref={audio} /></div>
        </div>
        <div ref={verdictBox} className="sn-verdict">
          <p ref={verdict} className="sn-word">LISTENING</p>
          <span ref={prob} className="mono sn-p" />
        </div>
      </div>
    </>
  );
}
