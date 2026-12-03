"use client";
// THE FLAT RUN: after SENTINEL (its camera has turned off, SentinelHud.tsx) the page leaves 3D for one flat 2D screen,
// all driven by the scroll (story time t), so it plays the same way back when the visitor scrolls up:
//   1. ST Engineering (T.crtOn): the screen comes on like an old monitor (from a short dash to a line, then open) as
//      the RF waterfall (components/rfWaterfall.ts), flat and head-on. The scroll is the signal time: scrolling down
//      brings new lines in at the top, so the waterfall flows down.
//   2. the dive (T.dive): the flow slows to a stop while the screen bends as if the picture lay on the inside of a
//      cylinder (its edges come nearer and grow, as the archive of kaviengcreative.com bends when it scrolls), and one
//      drone burst (the detection nearest the middle) comes to the middle of the screen; at the same time the view
//      zooms into it, faster with each scroll step (the log of the zoom grows exponentially with the scroll), with a
//      radial warp blur as it gets fast, and the bend goes, until the burst's flat core fills the screen.
//   3. a hard cut (T.runCut): this layer goes in one frame and the 3D day shows, the tank driving on towards the notes
//      of P-06. The 3D scene draws again from T.flat[1] on, under the colour, so it is ready; the cut also waits
//      until it has drawn new frames.
// The 3D scene does not draw between T.flat[0] and T.flat[1] (components/Scene.tsx, PauseInRun); this layer then
// sets --night itself. Plain DOM and one small WebGL canvas, updated in one rAF loop (no React re-render per frame).
import { useEffect, useRef } from "react";
import { darkness, T } from "@/three/motion";
import { live } from "@/three/live";
import { detections, EDGE, SPAN, toScreen, waterfall, type View } from "./rfWaterfall";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (u: number) => { u = clamp01(u); return u * u * (3 - 2 * u); };
const NOW0 = 10;                 // signal time (s) when the screen comes on: the waterfall is full from the start
const ROWS = 0.8;                // the waterfall moves down by this part of the screen height per screen of story
const K = ROWS * SPAN;           // signal seconds per screen of story
const STOP = 0.45;               // screens of story over which the flow slows to a stop at the start of the dive
const BEND = 0.3;                // the most bend (at the screen's long edges the picture grows by about 1 / (1 - BEND))
const RUSH = 3.2;                // how fast the zoom speeds up over the dive: the last scroll step zooms about e^RUSH times the first
const WARP = 0.16;               // the most warp blur (part of the way to the zoom's centre), at the fastest zoom
const BOXES = 14;

/** Signal time at story time t: the scroll, until the dive slows the flow to a stop (no jump in speed). */
function signalAt(t: number) {
  const a = Math.min(t, T.dive[0]) - T.crtOn[0];
  const d = Math.min(Math.max(0, t - T.dive[0]), STOP);
  return NOW0 + (a + d - (d * d) / (2 * STOP)) * K;
}

/** The CRT on: u 0 .. 1 opens a layer from a short bright dash to a bright line, then the line opens up. It returns
 *  how bright the picture is (1 = as it is); the waterfall shader brightens only the picture, not the dark round it
 *  (a bright dark background is a grey slab), and the boxes canvas gets the same as a filter. */
function crtOn(el: HTMLElement, u: number, boxes: HTMLElement) {
  const e = u >= 1 ? 0 : u <= 0 ? 1 : 0.75 * (1 - u) ** 1.5;   // 0 open ... 0.45 a bright line ... 0.75 a dash ... 1 out
  const a = Math.min(1, e / 0.45), b = clamp01((e - 0.45) / 0.3), c = clamp01((e - 0.75) / 0.25);
  const glow = e <= 0 || e >= 1 ? 1 : 1 + a * 3 + b * 2;
  const key = e.toFixed(4);
  if (el.dataset.crt === key) return glow;
  el.dataset.crt = key;
  if (e <= 0 || e >= 1) { el.style.clipPath = e <= 0 ? "" : "inset(50% 50% 50% 50%)"; boxes.style.filter = ""; return glow; }
  const v = a * 49.8 + c * 0.2, h = b * 47 + c * 3;
  el.style.clipPath = `inset(${v.toFixed(2)}% ${h.toFixed(2)}% ${v.toFixed(2)}% ${h.toFixed(2)}%)`;
  boxes.style.filter = `brightness(${glow.toFixed(2)})`;
  return glow;
}

export default function FlatRun({ progress }: { progress: React.RefObject<number> }) {
  const root = useRef<HTMLDivElement>(null);
  const rf = useRef<HTMLCanvasElement>(null);
  const boxes = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = rf.current!;
    let wf = waterfall(canvas);
    const bctx = boxes.current!.getContext("2d")!;
    // layout: the whole screen, and the picture column in it (desktop: right of the text column; phone: all of it)
    let L = { W: 0, H: 0, colX: 0, colW: 0, dpr: 1 };
    let font = "monospace", micro = 10;   // (the detection-box labels: the micro step of the type scale, as the .pchip chips)
    const last = { key: "", band: live.band, g: 1, time: 0, night: "", target: "", hop: { x0: 0, x1: 0, t0: 0, t1: 0 } };
    const onContextLost = (event: Event) => { event.preventDefault(); wf = null; };
    const onContextRestored = () => { wf = waterfall(canvas); last.key = ""; };
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);
    const layout = () => {
      const W = window.innerWidth, H = window.innerHeight, phone = W < 720;
      const gutter = Math.min(48, Math.max(16, 0.03 * W));
      const colX = phone ? 0 : Math.round(gutter + Math.min(0.3 * W, 420) + Math.max(32, 2 * gutter));
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      L = { W, H, colX, colW: W - colX, dpr };
      for (const c of [rf.current, boxes.current]) if (c) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      const cs = getComputedStyle(document.body);
      font = cs.getPropertyValue("--f-mono") || "monospace";
      micro = parseFloat(cs.getPropertyValue("--t-micro")) || 10;
      last.key = ""; last.target = "";
    };
    layout();
    window.addEventListener("resize", layout);
    document.fonts?.ready.then(layout);                   // (the detection-label font)
    // the burst the dive goes into: the drone detection nearest the middle of the picture where the flow stops
    const pickTarget = () => {
      const k = `${live.band}|${L.W}x${L.H}`;
      if (last.target === k) return last.hop;
      last.target = k;
      const nowF = signalAt(T.dive[1]);
      let best = Infinity;
      for (const d of detections(nowF, live.band)) {
        if (d.missed || d.y0 < 0.12 || d.y1 > 0.85) continue;
        const s = ((d.x0 + d.x1) / 2 - 0.55) ** 2 + ((d.y0 + d.y1) / 2 - 0.42) ** 2;
        if (s < best) { best = s; last.hop = { x0: d.x0, x1: d.x1, t0: nowF - d.y1 * SPAN, t1: nowF - d.y0 * SPAN }; }
      }
      return last.hop;
    };
    const view: View = { W: 0, H: 0, colX: 0, colW: 0, fx: 0, fy: 0, gx: 0, gy: 0, zoom: 1, bend: 0, fill: 0, glow: 1, wash: 0, rush: 0, warp: 0 };

    let raf = 0;
    const tick = (time: number) => {
      raf = requestAnimationFrame(tick);
      const t = progress.current ?? 0;
      const dt = Math.min(0.05, Math.max(0, (time - last.time) / 1000)); last.time = time;
      // (only when it changes: a new value makes every element on the page compute its style again)
      const dark = darkness(t);
      const night = dark.toFixed(3);
      if (t > T.flat[0] && t < T.flat[1] && night !== last.night) {
        last.night = night;
        document.documentElement.style.setProperty("--night", night);
        document.documentElement.classList.toggle("is-night", dark > 0.5);
      }

      const el = root.current!;
      // 3. the cut to the 3D view, but only once the scene has drawn new frames under this layer
      const show = t > T.crtOn[0] && (t < T.runCut || live.sceneFrames < 2);
      if (el.style.visibility !== (show ? "visible" : "hidden")) el.style.visibility = show ? "visible" : "hidden";
      if (!show) return;
      // 1. the screen comes on
      const glow = crtOn(el, clamp01((t - T.crtOn[0]) / (T.crtOn[1] - T.crtOn[0])), boxes.current!);
      // 2. the dive: the bend grows and goes, the burst moves to the middle, and the zoom speeds up with each scroll
      // step, with a radial warp blur as it gets fast; at the end the burst's flat core covers the screen, and the
      // layer paints that one colour (fill)
      // one move over the whole dive (u = 0 .. 1; JJ: a turn, a stop, then a zoom felt stiff): the zoom speeds up from
      // the start while the burst moves to the middle (an ease-out that ends at 0.7) and the bend comes and goes
      const u = clamp01((t - T.dive[0]) / (T.dive[1] - T.dive[0]));
      const a = clamp01(u / 0.4);                              // (the other detections fade over the first part)
      const now = signalAt(t);
      const { W, H, colX, colW, dpr } = L;
      const hop = pickTarget();
      const fx = colX + ((hop.x0 + hop.x1) / 2) * colW, fy = ((now - (hop.t0 + hop.t1) / 2) / SPAN) * H;
      // the zoom at which the hop's flat core (inside its faded edges) covers the screen, and more: the core covers it
      // well before the end of the rush (also on a wide screen, where the burst's height is the limit), so the last
      // frames before the fill are already one colour
      const zEnd = 3.0 * Math.max(W / ((hop.x1 - hop.x0 - 1.6 * EDGE) * colW), H / (((hop.t1 - hop.t0) / SPAN) * H));
      const ramp = (x: number) => (Math.exp(RUSH * x) - 1) / (Math.exp(RUSH) - 1);
      const lnZ = Math.log(zEnd) * ramp(u);
      const c = clamp01(u / 0.7), g = 1 - (1 - c) * (1 - c);
      // the warp: as strong as the zoom is fast (the zoom's speed per unit of u, against its speed at the end)
      const speed = Math.exp(RUSH * u) / Math.exp(RUSH);
      Object.assign(view, {
        W, H, colX, colW, fx, fy, gx: fx + (W / 2 - fx) * g, gy: fy + (H / 2 - fy) * g,
        zoom: Math.exp(lnZ), bend: BEND * smooth(u / 0.35) * (1 - smooth((u - 0.55) / 0.35)), fill: t >= T.dive[1] ? 1 : 0, glow,
        warp: t > T.dive[0] && t < T.dive[1] ? WARP * smooth((speed - 0.08) / 0.5) * (1 - smooth((u - 0.9) / 0.08)) : 0,
        rush: smooth((u - 0.94) / 0.05),   // (only the last few frames: whatever dark is left turns to the burst colour)
        // the burst's yellow fades to the paper colour as it covers the screen, so the cut to the 3D day scene is
        // paper to paper (JJ: a jump from yellow to white felt odd)
        wash: smooth((t - (T.dive[1] - 0.07)) / (T.runCut - 0.008 - (T.dive[1] - 0.07))),
      });
      // the band switch (ST panel): a glitch, then a reboot, in real time
      if (last.band !== live.band) { last.band = live.band; last.g = 0; }
      last.g = Math.min(1, last.g + dt / 1.05);
      const key = `${now.toFixed(4)}|${live.band}|${last.g.toFixed(3)}|${W}x${H}|${u.toFixed(5)}|${glow.toFixed(2)}|${view.fill}|${view.wash.toFixed(3)}|${view.rush.toFixed(3)}|${view.warp.toFixed(3)}`;
      if (key === last.key) return;
      last.key = key;
      wf?.draw(now, live.band, last.g, view);
      // the detector's boxes (none while the receiver retunes). They bend and zoom with the picture; in the dive the
      // others go, and the box on the burst stays and grows past the screen edges with it
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, W, H);
      const others = 1 - smooth(a / 0.45);
      const mine = view.fill || (((hop.t1 - hop.t0) / SPAN) * H + 0.01 * colW) * view.zoom > 1.3 * H ? 0 : 1;   // (gone once past the edges)
      if (last.g < 1 || (mine <= 0 && others <= 0)) return;
      bctx.font = `600 ${micro}px ${font}`; bctx.letterSpacing = `${0.06 * micro}px`; bctx.lineWidth = 1;
      bctx.strokeStyle = bctx.fillStyle = "#ecece8";
      const pad = 0.0046 * colW;
      const pt = (x: number, y: number) => (u > 0 ? toScreen(view, x, y) : [x, y]);
      let j = 0;
      for (const d of detections(now, live.band)) {
        const x = colX + d.x0 * colW - pad, w = (d.x1 - d.x0) * colW + 2 * pad, yy = d.y0 * H - pad, h = (d.y1 - d.y0) * H + 2 * pad;
        const isHop = d.x0 === hop.x0 && Math.abs(now - d.y0 * SPAN - hop.t1) < 1e-3;
        if (!isHop && (yy + h > H || j >= BOXES)) continue;   // about to leave the bottom
        j++;
        const k = isHop ? mine : others;
        if (k <= 0) continue;
        bctx.globalAlpha = k * (d.missed ? 0.22 : Math.min(1, 0.55 + d.age * 6));   // a fresh detection flashes in
        bctx.setLineDash(d.missed ? [2, 3] : [5, 2]);
        bctx.beginPath();
        if (u <= 0) bctx.rect(Math.round(x) + 0.5, Math.round(yy) + 0.5, Math.round(w), Math.round(h));
        else {
          // in the dive each side is a few short lines, so the box bends with the picture
          const N = 6;
          for (let i = 0; i <= 4 * N; i++) {
            const s = (i % N) / N, side = Math.floor(i / N) % 4;
            const [px, py] = side === 0 ? pt(x + s * w, yy) : side === 1 ? pt(x + w, yy + s * h) : side === 2 ? pt(x + w - s * w, yy + h) : pt(x, yy + h - s * h);
            if (i === 0) bctx.moveTo(px, py); else bctx.lineTo(px, py);
          }
        }
        bctx.stroke();
        bctx.globalAlpha = k * (d.missed ? 0.35 : 1);
        const [lx, ly] = pt(x, yy);
        const label = d.missed ? "MISSED / UNDER WI-FI" : live.band === "2.4" ? "DRONE / FHSS" : "DRONE / VIDEO LINK";
        // (the label stays on the screen when its box runs off the right edge)
        bctx.fillText(label, Math.round(Math.max(4, Math.min(lx, W - 4 - bctx.measureText(label).width))), Math.round(ly) - 4);
      }
      bctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf); window.removeEventListener("resize", layout);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      wf?.dispose();
      document.documentElement.classList.remove("is-night");
    };
  }, [progress]);

  return (
    <div ref={root} className="flat" aria-hidden>
      <canvas ref={rf} className="flat-rf" />
      <canvas ref={boxes} className="flat-rf" />
    </div>
  );
}
