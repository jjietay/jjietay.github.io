"use client";
// /creative, the WALL: the archive wall of kaviengcreative.com (its code, main-C5DSeFRy.js, read and measured
// 2026-11-30), on paper, that moves BY ITSELF (JJ: Kavieng's own wall does not; here it always does).
//   Wall      a grid of tiles on the inside of a curved surface (a cylinder each way: radius X across, radius Y down),
//             through a CSS perspective, looping endlessly up and down. The columns that fit (9 at 1920 px, 5 on a
//             phone) hold the shuffled items row by row, with one spare column each side (repeats); as many rows as
//             the items need. The columns never move sideways. Cell width clamp(0.305 W, 340, 520) (phones, W <= 700:
//             clamp(0.36 W, 120, 160): JJ 2026-12-03, smaller tiles, 5 columns), gaps 36 / 24 px (12 / 9); radius X max(1.9 W, 2200) (max(4.1 W, 1450)), radius
//             Y max(1.25 H, 980) (max(0.94 H, 700)); depth -820 px (-610), far 3100 (2350); perspective 1120 px (780);
//             tiles turn rotateX(-vertical angle) rotateY(-0.42 x horizontal angle); fade clamp(1 - (|z| - 340) /
//             (far - 340), 0.12, 1) x clamp((-z - 75) / 150, 0, 1). (Kavieng also blurs by depth; not here: each change
//             of a tile's blur repaints it, and that dropped 40 of 120 frames on this laptop.)
//   Drift     the tiles travel up all the time: DRIFT px/s along the wall (about 40 px/s on screen in the middle at
//             1920 px; 30 on a phone), 0.8 x that while the pointer is on a tile (never a stop); the speed eases with
//             1 - exp(-4 dt). From the entrance on, the page stops at the wall (one fixed screen): a wheel moves the wall
//             by 0.74 x its delta (Kavieng's wheel factor; down = the tiles go up faster), a finger drags it up or
//             down (1.08 x, a throw of the last speed x 150 ms); the shown place follows with 1 - exp(-21 dt).
//   Entry     before the wall: 10 tiles float in a ring round the middle (Kavieng's entry: angle i / 10 of a turn
//             +- 0.27 rad, radius (0.3 .. 0.4) x min(W, H) x 1.8, x 1.1 across and 0.8 down, z 150 .. 300, turned
//             +-6 deg, scale 0.42 .. 0.52, each drifting to and fro by 16 .. 40 px / 12 .. 38 px over 6.5 .. 12.1 s);
//             the others wait outside the screen. The tiles fade in over 1.1 s.
//   Enter     once the wall fills the screen: on 36 px more of wheel or swipe, a press, or by itself after 1.6 s there
//             (at once when seen before in this tab): the entry text fades 0.35 s, every tile flies to
//             its place in 1.7 s (power3 out; 0.008 s apart in a random order), the bar fades in at 1.85 s, and the
//             drift starts.
//   Hover     the tile grows 0.985 -> 1.075, turns from grey to colour and shows its set; the tiles round it move
//             away (up to half the growth, a third less per tile, none past 2.8 tiles); the push centre glides with
//             1 - exp(-8 dt). A mouse drag up or down moves the wall (1.08 x, a throw of the last speed x 150 ms).
// This site's own parts: paper and ink, square corners, 4:5 cells (0.62 of Kavieng's width; the photos are mostly
// upright), the shuffled items with the film and Clayducation tiles, and the liquid lens of the Carine site.
import { useEffect, useRef, type ReactNode } from "react";
import { coverFit, createLens, invertTo, playingVideo, SLOTS, tileVideo, type LensSlot } from "./photoLens";
import type { ViewProps } from "./PhotoViews";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mod = (a: number, n: number) => ((a % n) + n) % n;
const wrapC = (v: number, n: number) => mod(v + n / 2, n) - n / 2;   // Kavieng's en(v + n / 2, n) - n / 2
const DEG = 180 / Math.PI;
const p3 = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;           // power3.out

const REST = 1, GROW = 1.028;                    // subtle tile scale at rest and under the pointer (stays inside gutters, no neighbor push)
const WHEEL = 0.74, DRAG_Y = 1.08, THROW_MS = 150, THROW_GATE_MS = 140;
/** The drift (px/s along the wall, up): about 40 px/s on screen in the middle at 1920 px (x 0.58 by perspective);
 *  phones about 30. Stays steady while moving the cursor across tiles and gaps. */
const DRIFT = 69, DRIFT_SM = 53, SPEED_RATE = 4;
/** Entry: once the wall fills the screen, hold the floating ring for HOLD_SEC s (ignoring scroll), then fly the tiles
 *  into the curved wall over FLY + MAX_STAGGER s; autonomous drift begins at DRIFT_AT s, and user scroll unlocks at
 *  ENTER_END s once the carousel is formed and moving by itself. */
const RING = 10, HOLD_SEC = 0.2, FLY = 1.7, MAX_STAGGER = 0.35, DRIFT_AT = FLY, ENTER_END = FLY + MAX_STAGGER + 0.3;
/** Carine's lens radius at the same screen: 0.27 x her row of cards (0.36 of the screen height). */
// A compact viewfinder lens: its radius is about 7% of the wall height.
const LENS_K = 0.27 * 0.26;

/** The grid for vc columns that fit on the screen: cols = vc + 2 (a spare each side), rows to hold all items; map[k]
 *  = the item in cell k (row by row over the middle vc columns; the spares and the last cells repeat photos from the
 *  other half of the list, never the film or Clayducation). */
function grid(vc: number, shots: { kind: string }[]) {
  const n = shots.length, cols = vc + 2, rows = Math.max(5, Math.ceil(n / vc)), map = new Int32Array(cols * rows);
  let fill = Math.floor(n / 2);
  for (let k = 0; k < map.length; k++) {
    const r = Math.floor(k / cols), c = k % cols, i = r * vc + (c - 1);
    if (c >= 1 && c <= vc && i < n) { map[k] = i; continue; }
    while (shots[fill % n].kind !== "photo") fill++;
    map[k] = fill % n; fill += 7;
  }
  return { cols, rows, map };
}

export default function PhotoWall({ shots, onFocus, onOpen, ctl, frame }: ViewProps & { frame?: ReactNode }) {
  const n = shots.length;
  const photos = shots.filter((s) => s.kind === "photo").length;
  const pin = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const lensCv = useRef<HTMLCanvasElement>(null);
  const suppress = useRef(false);

  useEffect(() => {
    const el = stage.current, sec = pin.current;
    if (!el || !sec) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const C = ctl.current;
    // the grid (set by layout): columns, rows, cells, the item in each cell, the tiles and their images
    let COLS = 0, ROWS = 0, cells = 0, map = new Int32Array(0), cx0 = 0, cy0 = 0;
    let tl: HTMLButtonElement[] = [], imgs: HTMLImageElement[] = [];
    const item = (k: number) => map[k];
    const rowOf = (k: number) => Math.floor(k / COLS), colOf = (k: number) => k % COLS;

    // per tile state (sized by build)
    let px = new Float64Array(0), py = px, pz = px, rx = px, skx = px, ts = px, op = px, fd = px, hs = px;
    let lastOp = px, lastCs = px, lastVis = new Int8Array(0), lastPtr = lastVis, asked = new Uint8Array(0);
    let lastTf: string[] = [];
    type Sc = { x: number; y: number; z: number; rot: number; s: number; fx: number; fy: number; ft: number; delay: number };
    let sc0: Sc[] = [];
    // the tiles: made here (their number follows the screen), each a button with its picture, chip and set label
    function build(g: ReturnType<typeof grid>) {
      COLS = g.cols; ROWS = g.rows; cells = COLS * ROWS; map = g.map;
      cx0 = Math.floor(COLS / 2); cy0 = Math.floor(ROWS / 2);
      const F = () => new Float64Array(cells);
      px = F(); py = F(); pz = F(); rx = F(); skx = F(); ts = F().fill(1); op = F(); fd = F(); hs = F();
      lastOp = F().fill(-1); lastCs = F().fill(-1); lastVis = new Int8Array(cells).fill(-1); lastPtr = new Int8Array(cells).fill(-1);
      asked = new Uint8Array(cells); lastTf = new Array(cells).fill("");
      sc0 = Array.from({ length: cells }, () => ({ x: 0, y: 0, z: 0, rot: 0, s: 1, fx: 0, fy: 0, ft: 1, delay: 0 }));
      el!.replaceChildren();
      const seen = new Set<number>();
      tl = []; imgs = [];
      for (let k = 0; k < cells; k++) {
        const i = map[k], s = shots[i], first = !seen.has(i);
        seen.add(i);
        const b = document.createElement("button");
        b.type = "button"; b.tabIndex = -1; b.className = "cw-tile"; b.dataset.k = String(k);
        b.setAttribute("aria-label", `Open ${s.alt}`);
        if (!first) b.setAttribute("aria-hidden", "true");   // (a repeat)
        const im = document.createElement("img");
        im.alt = ""; im.decoding = "async"; im.draggable = false;
        b.append(im);
        if (s.chip) { const c = document.createElement("span"); c.className = "mono cw-chip"; c.setAttribute("aria-hidden", "true"); c.textContent = s.chip; b.append(c); }
        const l = document.createElement("span"); l.className = "mono cw-label"; l.setAttribute("aria-hidden", "true"); l.textContent = `${s.group} / ${s.set}`; b.append(l);
        b.addEventListener("click", () => { if (!suppress.current) onOpen(i); });
        el!.append(b); tl.push(b); imgs.push(im);
      }
      hot = -1;
      if (!reduce && (phase === "entry" || phase === "hold")) scatter();
    }

    // ---------- geometry (4:5 cells on a gentle genie-tapered surface with clear column and row lines) ----------
    let W = 0, Hb = 0, sm = false, cw = 0, ch = 0, gx = 36, gy = 24, base = -820, P = 1120, q0 = 0.577, xHalf = 1200, yHalf = 780;
    let stepX = 0, stepY = 0, TX = 1, TY = 1;
    let stageRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    let lensRect = { left: 0, top: 0, width: 0, height: 0 };
    const syncRects = () => {
      const r = el.getBoundingClientRect();
      stageRect = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      const lcv = lensCv.current;
      if (lcv) {
        const cr = lcv.getBoundingClientRect();
        lensRect = { left: cr.left, top: cr.top, width: cr.width, height: cr.height };
      }
    };
    const ss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const dss = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return (6 * t * (1 - t)) / (b - a); };
    const layout = () => {
      W = el.clientWidth; Hb = el.clientHeight; sm = W <= 700;
      cw = sm ? clamp(Math.round(W * 0.36), 120, 160) : clamp(Math.round(W * 0.305), 340, 520);
      ch = Math.round(cw * 1.25);
      gx = sm ? 12 : 36; gy = sm ? 9 : 24;
      base = sm ? -610 : -820;
      P = parseFloat(getComputedStyle(el).perspective) || (sm ? 780 : 1120);
      q0 = P / (P - base);
      xHalf = Math.max(1, (W / 2) / q0);
      yHalf = Math.max(1, (Hb / 2) / q0);
      stepX = cw + gx; stepY = ch + gy;
      // the columns whose middle is on the screen (in the middle row)
      let j = 0;
      for (;;) {
        const x = (j + 1) * stepX;
        if (W <= 0 || j > 20 || x * q0 > W / 2) break;
        j++;
      }
      const g = grid(2 * j + 1, shots);
      if (g.cols !== COLS || g.rows !== ROWS) build(g);
      TX = stepX * COLS; TY = stepY * ROWS;
      for (const t of tl) { t.style.width = `${cw}px`; t.style.height = `${ch}px`; t.style.margin = `${-ch / 2}px 0 0 ${-cw / 2}px`; }
      syncRects();
    };

    // pan (x) and scroll (y) along the wall: target (G) and shown (F); Kavieng starts at 0, 0 (the middle cell in the
    // middle). Gy = the page's scroll into the section x WHEEL + what a drag added.
    // the wall's place up and down: target (Gy) and shown (Fy); across it stays at 0 (the columns never move)
    const Fx = 0;
    let Gy = 0, Fy = 0, speed = 0;

    // ---------- entry: the ring and the scattered tiles ----------
    // Phases: "entry" (page scrolling down to the wall) -> "hold" (locked on the floating ring for HOLD_SEC s, scroll
    // ignored) -> "enter" (tiles fly into the curved wall and start drifting, scroll ignored) -> "in" (live carousel).
    let phase: "entry" | "hold" | "enter" | "in" = reduce ? "in" : "entry";
    let tHold = 0, tEnter = 0, tShow = -1, xi = reduce ? 1 : 0;
    const scatterSeed = Math.floor(Math.random() * 0x7fffffff) || 1;
    const scatter = () => {
      let seed = scatterSeed;
      const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const a = Math.min(W, Hb), mids = [];
      for (let k = 0; k < cells; k++) if (Math.abs(rowOf(k) - cy0) <= 1) mids.push(k);
      const c = Math.max(1, Math.floor(mids.length / RING)), ring = mids.filter((_, h) => h % c === 0).slice(0, RING);
      for (let k = 0; k < cells; k++) {
        const h = sc0[k], d = ring.indexOf(k);
        if (d >= 0) {
          const g = (d / RING) * Math.PI * 2 + (rnd() - 0.5) * 0.55, p = a * (0.3 + rnd() * 0.1) * 1.8;
          h.x = Math.cos(g) * p * 1.1 - (colOf(k) - cx0) * stepX; h.y = Math.sin(g) * p * 0.8 - (rowOf(k) - cy0) * stepY;
          h.z = 150 + rnd() * 150; h.rot = (rnd() - 0.5) * 12; h.s = 0.42 + rnd() * 0.1;
          // the float: to and fro (Kavieng: +-(16 + 7d mod 24), +-(12 + 9d mod 26), 6.5 + 1.4 (d mod 5) s)
          h.fx = (d % 2 ? -1 : 1) * (16 + ((d * 7) % 24)); h.fy = (d % 3 ? 1 : -1) * (12 + ((d * 9) % 26)); h.ft = 6.5 + (d % 5) * 1.4;
        } else {
          const gx2 = (colOf(k) - cx0) * stepX, gy2 = (rowOf(k) - cy0) * stepY, b = Math.hypot(gx2, gy2);
          const T = b > 1 ? Math.atan2(gy2, gx2) : rnd() * Math.PI * 2, S = Math.cos(T), x = Math.sin(T);
          const yy = (W / 2) * 1.8 + cw * 1.6, Cc = (Hb / 2) * 1.8 + ch * 1.6;
          const Pp = Math.min(yy / Math.max(Math.abs(S), 1e-4), Cc / Math.max(Math.abs(x), 1e-4));
          const dd = Math.max(140, Pp - b) + rnd() * 260;
          h.x = S * dd + (rnd() - 0.5) * 120; h.y = x * dd + (rnd() - 0.5) * 120;
          h.z = -120 + rnd() * 260; h.rot = (rnd() - 0.5) * 10; h.s = 0.88 + rnd() * 0.12;
          h.fx = 0; h.fy = 0; h.ft = 1;
        }
      }
      // the order the tiles leave in: random, spread across MAX_STAGGER s so the wall forms crisply
      const order = [...Array(cells).keys()];
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const step = cells > 1 ? MAX_STAGGER / (cells - 1) : 0;
      order.forEach((k, j) => { sc0[k].delay = j * step; });
    };
    if (reduce) sec.classList.add("is-in");
    // from the hold on, the page is one fixed screen: it stops at the wall (no further page scroll), and once formed
    // the wheel and the finger move the wall
    const lock = () => {
      scrollTo({ top: sec.getBoundingClientRect().top + scrollY, behavior: "instant" });
      document.documentElement.classList.add("cr-locked");
      syncRects();
    };
    const locked = () => document.documentElement.classList.contains("cr-locked");
    const atWall = () => sec.getBoundingClientRect().top <= 1;
    const beginHold = (now: number) => {
      if (phase !== "entry") return;
      phase = "hold"; tHold = now;
      lock();
    };
    const enter = (now: number) => {
      if (phase !== "hold") return;
      phase = "enter"; tEnter = now;
      sec.classList.add("is-in");
    };

    let focus = 0, hot = -1;
    let mx = -1, my = -1, onUi = false, lensOn = false;
    let drag: null | { id: number; sy: number; y: number; t: number; vy: number; moved: boolean } = null;
    const lens = fine && lensCv.current ? createLens(lensCv.current, shots.map((s, i) => ({
      full: s.src, fullW: s.w,
      small: () => { for (let k = 0; k < cells; k++) if (item(k) === i) { const v = playingVideo(tl[k]); if (v) return v; const im = imgs[k]; if (im?.complete && im.naturalWidth) return im; } return null; },
    }))) : null;
    const slots: LensSlot[] = Array.from({ length: SLOTS }, () => ({ i: 0, inv: new Float32Array(9), fit: [1, 1, 0, 0] as [number, number, number, number], a: 1 }));

    // the map from a tile's own 0..1 square to the canvas (row-major, homogeneous), for the lens
    const M = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    const tileMap = (k: number, ox: number, oy: number) => {
      const a = rx[k] / DEG, t = Math.tan(skx[k] / DEG), s = (REST + (GROW - REST) * hs[k]) * ts[k];
      const ca = Math.cos(a), sa = Math.sin(a);
      const ex = [s * cw, 0, 0];
      const ey = [t * s * ch, ca * s * ch, sa * s * ch];
      const D = [px[k] - ex[0] / 2 - ey[0] / 2, py[k] - ex[1] / 2 - ey[1] / 2, pz[k] - ex[2] / 2 - ey[2] / 2];
      M[6] = -ex[2]; M[7] = -ey[2]; M[8] = P - D[2];
      M[0] = P * ex[0] + ox * M[6]; M[1] = P * ey[0] + ox * M[7]; M[2] = P * D[0] + ox * M[8];
      M[3] = P * ex[1] + oy * M[6]; M[4] = P * ey[1] + oy * M[7]; M[5] = P * D[1] + oy * M[8];
      return M;
    };

    layout();

    let raf = 0, last = 0, running = false, shown = -1, preload = 0;
    const frame = (time: number) => {
      raf = 0;
      if (!running || !el.isConnected) return;
      const dt = Math.min(0.05, Math.max(0.001, (time - (last || time)) / 1000));
      last = time;
      const now = time / 1000;
      if (!locked()) syncRects();
      const rect = stageRect;
      lens?.begin();

      if (tShow < 0) tShow = now;
      if (phase === "entry" && atWall()) beginHold(now);
      if (phase === "hold" && now - tHold >= HOLD_SEC) enter(now);
      const fly = phase === "enter" ? now - tEnter : phase === "in" ? 1e9 : 0;
      if (phase === "enter" && fly >= ENTER_END) phase = "in";
      // the drift: begins as the tiles settle into the carousel; eases smoothly to a pause while the mini window is open
      const drift = reduce || C.open ? 0 : (sm ? DRIFT_SM : DRIFT);
      const drifting = phase === "in" || (phase === "enter" && fly >= DRIFT_AT);
      speed += ((drifting ? drift : 0) - speed) * (1 - Math.exp(-SPEED_RATE * dt));
      Gy += speed * dt;
      // cap wheel backlog so extreme fast flicks stay silky instead of strobing rows
      const maxLag = Math.max(1600, yHalf * 3);
      if (Gy - Fy > maxLag) Gy = Fy + maxLag;
      else if (Fy - Gy > maxLag) Gy = Fy - maxLag;
      // silky inertial follow on wheel scroll; responsive follow while dragging
      const prevFy = Fy;
      const k1 = 1 - Math.exp(-(drag?.moved ? 24 : 9.5) * dt);
      Fy += (Gy - Fy) * k1;
      const scrollVel = Math.abs(Fy - prevFy) / dt;
      const fastScroll = scrollVel > 420;
      if (Math.abs(Fy) > TY * 4) { const q = Math.trunc(Fy / TY) * TY; Fy -= q; Gy -= q; }
      // (the fade-in of the tiles, Kavieng: 1.1 s)
      xi = reduce ? 1 : p3((now - tShow) / 1.1);
      // once in, preload remaining thumbnails gently while not fast-scrolling so decode never stalls scroll frames
      if (phase === "in" && !fastScroll) for (let m = 0; m < 2 && preload < cells; preload++) if (!asked[preload]) { asked[preload] = 1; imgs[preload].src = shots[item(preload)].thumb; m++; }
      const live = phase === "in";
      const ease = (rate: number) => (reduce ? 1 : 1 - Math.exp(-rate * dt));
      const inStage = !onUi && mx >= rect.left && mx <= rect.right && my >= Math.max(rect.top, 0) && my <= rect.bottom;
      const canHover = fine && live && !drag?.moved && !C.open && !fastScroll && inStage;

      // place every tile along smooth genie curves (skewX hugs column curves while horizontal row lines stay crisp and level)
      // hit-test directly in math (zero per-frame elementFromPoint layout flushes, zero neighbor pushing)
      let best = -1, bestD = Infinity, over = -1;
      for (let k = 0; k < cells; k++) {
        const r = rowOf(k), c = colOf(k);
        const xRaw = wrapC((c - cx0) * stepX + Fx, TX);
        const yRaw = wrapC((r - cy0) * stepY - Fy, TY);
        const u = yRaw / yHalf;
        const xNorm = clamp(xRaw / xHalf, -1.4, 1.4);
        const topT = ss(0.08, 1.15, -u), botT = ss(0.28, 1.2, u);
        const pinch = 1 - 0.16 * topT - 0.05 * botT;
        const dPinchDu = 0.16 * dss(0.08, 1.15, -u) - 0.05 * dss(0.28, 1.2, u);
        const dyDu = 1 - 0.1 * topT * dss(0.08, 1.15, -u) - 0.04 * botT * dss(0.28, 1.2, u);
        px[k] = xRaw * pinch;
        py[k] = yRaw + yHalf * (0.05 * topT * topT - 0.02 * botT * botT);
        pz[k] = base - 210 * topT * topT - 70 * botT * botT;
        rx[k] = 12 * topT - 5 * botT;
        skx[k] = Math.atan(((xRaw / yHalf) * dPinchDu) / Math.max(0.5, dyDu)) * DEG;
        ts[k] = pinch;
        fd[k] = xRaw * xRaw + yRaw * yRaw;
        const z = pz[k];
        const inView = u > -1.3 && u < 1.35 && Math.abs(xNorm) < 1.35;
        let w = inView ? (1 - ss(0.56, 1.12, -u)) * (1 - ss(0.68, 1.2, u)) * (1 - 0.3 * ss(0.9, 1.3, Math.abs(xNorm))) : 0;
        // the entry scatter (and float), and its way home
        const h = sc0[k];
        let e = 1;
        const q = P / (P - z);
        const X = rect.width / 2 + px[k] * q, Y = rect.height / 2 + py[k] * q;
        if (!live) {
          e = phase === "enter" ? p3((fly - h.delay) / FLY) : 0;
        } else if (w > 0) {
          const half = (Math.max(cw, ch) * 0.75) * q;
          if (X + half < 0 || X - half > rect.width || Y + half < 0 || Y - half > rect.height) w = 0;
        }
        op[k] = w;
        if (canHover && w > 0.22 && over < 0) {
          const dy = my - (rect.top + Y);
          const hh = (ch * pinch * 0.5) * q * Math.cos(rx[k] / DEG);
          if (Math.abs(dy) <= hh) {
            const dx = mx - (rect.left + X) - dy * Math.tan(skx[k] / DEG);
            if (Math.abs(dx) <= (cw * pinch * 0.5) * q) over = k;
          }
        }
        hs[k] += ((k === hot ? 1 : 0) - hs[k]) * ease(k === hot ? 7 : 9);
        if (hs[k] < 1e-3) hs[k] = 0;
        const t = tl[k];
        if (!t) continue;
        const wv = w * xi;
        const visible = wv > 0.012 ? 1 : 0;
        if (lastVis[k] !== visible) {
          lastVis[k] = visible;
          t.style.visibility = visible ? "visible" : "hidden";
          t.classList.toggle("is-vis", visible === 1);
          if (!visible && lastTf[k]) { lastTf[k] = ""; t.style.transform = ""; }
        }
        const ptr = live && w > 0.22 ? 1 : 0;
        if (lastPtr[k] !== ptr) { lastPtr[k] = ptr; t.style.pointerEvents = ptr ? "auto" : "none"; }
        if (!visible) continue;
        if (Math.abs(lastOp[k] - wv) > 0.004) { lastOp[k] = wv; t.style.opacity = wv.toFixed(3); }
        // the entry offset: scatter + float, flying home with power3 out
        const fl = phase === "entry" || phase === "hold" || e < 1 ? (1 - Math.cos((Math.PI * now) / h.ft)) / 2 : 0;
        const k0 = 1 - e;
        const ex = (h.x + h.fx * fl) * k0, ey = (h.y + h.fy * fl) * k0, ez = h.z * k0, er = h.rot * k0, es = 1 + (h.s - 1) * k0;
        const s = (REST + (GROW - REST) * hs[k]) * ts[k] * es;
        const tf = `translate3d(${(px[k] + ex).toFixed(2)}px, ${(py[k] + ey).toFixed(2)}px, ${(z + ez).toFixed(2)}px) rotateX(${rx[k].toFixed(2)}deg)${Math.abs(skx[k]) > 0.01 ? ` skewX(${skx[k].toFixed(2)}deg)` : ""}${Math.abs(er) > 0.01 ? ` rotateZ(${er.toFixed(2)}deg)` : ""} scale(${s.toFixed(4)})`;
        if (tf !== lastTf[k]) { lastTf[k] = tf; t.style.transform = tf; }
        // the chips and the hover label are scaled back to their own size on screen (against the perspective)
        if (shots[item(k)].chip || k === hot) { const cs = 1 / (q * s); if (Math.abs(lastCs[k] - cs) > 0.01) { lastCs[k] = cs; t.style.setProperty("--cs", cs.toFixed(3)); } }
        if (!asked[k]) { asked[k] = 1; const im = imgs[k]; if (im) im.src = shots[item(k)].thumb; }
        if (w > 0.45 && fd[k] < bestD) { bestD = fd[k]; best = k; }
      }
      if (!lensOn && over >= 0 && lens && !fastScroll) lensOn = true;
      else if (lensOn && (!inStage || C.open || fastScroll)) lensOn = false;
      if (document.documentElement.classList.contains("lens-on") !== lensOn) document.documentElement.classList.toggle("lens-on", lensOn);
      if (over !== hot && (over >= 0 || !inStage || fastScroll)) {
        if (hot >= 0) { tl[hot]?.classList.remove("is-hot"); const v = shots[item(hot)].video; if (v) tileVideo(tl[hot]!, v, false); }
        hot = over;
        if (hot >= 0) { tl[hot]?.classList.add("is-hot"); const v = shots[item(hot)].video; if (v) tileVideo(tl[hot]!, v, true); }
      }
      const fk = hot >= 0 ? hot : best;
      if (!fastScroll && fk >= 0 && item(fk) !== shown) { shown = item(fk); focus = shown; onFocus(shown); }

      // the lens (pause WebGL uploads and warming during mini window open or fast scroll so frames stay smooth)
      const lcv = lensCv.current;
      if (lens && lcv) {
        if (C.open || fastScroll) {
          lens.clear();
        } else {
          const cr = lensRect;
          const o0x = rect.left - cr.left + rect.width / 2, o0y = rect.top - cr.top + rect.height / 2;
          const need = (k: number, q: number) => { const im = shots[item(k)], f = cw / (im.w * Math.max(cw / im.w, ch / im.h)); return (cw * q * 2 * Math.min(devicePixelRatio || 1, 1.5)) / f; };
          // the tiles near the pointer are loaded before the lens opens (no dropped frames when it starts)
          if (!lensOn && live && mx > rect.left - 150 && mx < rect.right + 150 && my > rect.top - 150 && my < rect.bottom + 150) {
            for (let k = 0; k < cells; k++) {
              if (op[k] <= 0.018) continue;
              const q = P / (P - pz[k]);
              if (Math.abs(o0x + px[k] * q - (mx - cr.left)) > cw * q + 60 || Math.abs(o0y + py[k] * q - (my - cr.top)) > ch * q + 60) continue;
              lens.warm(item(k), need(k, q));
            }
          }
          const box = lens.step(dt, lensOn, mx, my, Hb * LENS_K);
          if (!box) lens.clear();
          else {
            const bx0 = box[0] - cr.left, by0 = box[1] - cr.top, bx1 = box[2] - cr.left, by1 = box[3] - cr.top;
            let m = 0;
            // the tiles in the lens's reach: the hovered one first (it grows over its neighbours), then the nearest
            const hx = mx - cr.left, hy = my - cr.top, cand: [number, number][] = [];
            for (let k = 0; k < cells; k++) {
              if (op[k] <= 0.018) continue;
              const q = P / (P - pz[k]), X = o0x + px[k] * q, Y = o0y + py[k] * q;
              const hw = cw * q * 0.75, hh = ch * q * 0.75;
              if (X + hw < bx0 || X - hw > bx1 || Y + hh < by0 || Y - hh > by1) continue;
              cand.push([k, k === hot ? -1 : Math.hypot(X - hx, Y - hy)]);
            }
            cand.sort((a, b) => a[1] - b[1]);
            for (const [k] of cand) {
              if (m >= slots.length) break;
              const q = P / (P - pz[k]);
              const sl = slots[m];
              if (!invertTo(tileMap(k, o0x, o0y), sl.inv)) continue;
              const im = shots[item(k)];
              sl.i = item(k); coverFit(cw, ch, im.w, im.h, sl.fit); sl.a = op[k]; sl.need = need(k, q);
              m++;
            }
            lens.draw(slots.slice(0, m), [rect.left - cr.left, rect.top - cr.top, rect.right - cr.left, rect.bottom - cr.top]);
          }
        }
      }
      if (running) raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!running) { running = true; last = 0; shown = -1; raf = requestAnimationFrame(frame); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); raf = 0; };
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { rootMargin: "200px 0px" });
    io.observe(sec);

    // ---------- input ----------
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        mx = e.clientX; my = e.clientY;
        const target = e.target as Element | null;
        onUi = !!target?.closest(".top, .cr-ui, .cw-bar, .pg-contact");
      }
      if (!drag || drag.id !== e.pointerId) return;
      const dy = e.clientY - drag.y;
      if (!drag.moved) {
        // (past 5 px up or down; sideways does nothing)
        if (Math.abs(e.clientY - drag.sy) <= 5) return;
        drag.moved = true;
        try { el.setPointerCapture(e.pointerId); } catch {}
      }
      const dtm = clamp(e.timeStamp - drag.t, 8, 48);
      drag.vy = drag.vy * 0.58 + (dy / dtm) * 0.42;
      drag.y = e.clientY; drag.t = e.timeStamp;
      Gy -= dy * DRAG_Y;
    };
    const onDown = (e: PointerEvent) => {
      if (phase !== "in") return;
      // (a mouse only: a finger's up/down is the page's scroll, which speeds the wall up)
      if (e.button !== 0 || C.open || e.pointerType !== "mouse") return;
      drag = { id: e.pointerId, sy: e.clientY, y: e.clientY, t: e.timeStamp, vy: 0, moved: false };
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      const d = drag;
      drag = null;
      suppress.current = d.moved;
      if (d.moved && e.type !== "pointercancel" && !reduce) {
        const gate = clamp(1 - (e.timeStamp - d.t) / THROW_GATE_MS, 0, 1);
        Gy -= clamp(d.vy * THROW_MS * gate, -innerHeight, innerHeight);
      }
      setTimeout(() => { suppress.current = false; }, 120);
      try { if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch {}
    };
    const onKey = (e: KeyboardEvent) => {
      if (phase !== "in") return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(focus); }
    };
    const onScroll = () => {
      if (phase === "entry" && atWall()) beginHold(performance.now() / 1000);
    };
    // the page scrolls down to the ring, locks and holds it for a beat, then forms the wall; scrolling is blocked
    // until the carousel is formed and moving by itself, then wheel/touch moves the wall
    const onWheel = (e: WheelEvent) => {
      if (C.open) return;
      const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      if (phase === "entry") {
        if (atWall() && d > 0) { e.preventDefault(); beginHold(performance.now() / 1000); }
        return;
      }
      if (!locked()) return;
      e.preventDefault();
      if (phase !== "in") return;
      Gy += d * WHEEL;
    };
    let touchY: number | null = null, touchV = 0, touchT = 0, touchMoved = false;
    const onTouchStart = (e: TouchEvent) => {
      if (C.open) return;
      touchY = e.touches[0].clientY; touchV = 0; touchT = e.timeStamp; touchMoved = false;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (touchY === null || C.open) return;
      const y = e.touches[0].clientY;
      if (phase === "entry") {
        if (atWall() && y < touchY) { e.preventDefault(); beginHold(performance.now() / 1000); }
        touchY = y;
        return;
      }
      if (!locked()) return;
      e.preventDefault();
      if (phase !== "in") { touchY = y; touchT = e.timeStamp; touchV = 0; touchMoved = false; return; }
      const dy = y - touchY, dtm = clamp(e.timeStamp - touchT, 8, 48);
      if (Math.abs(dy) > 0) touchMoved = true;
      touchV = touchV * 0.58 + (dy / dtm) * 0.42;
      touchY = y; touchT = e.timeStamp;
      Gy -= dy * DRAG_Y;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (touchY === null) return;
      if (phase === "in" && touchMoved && locked() && !reduce) Gy -= clamp(touchV * THROW_MS * clamp(1 - (e.timeStamp - touchT) / THROW_GATE_MS, 0, 1), -innerHeight, innerHeight);
      touchY = null;
    };
    const onLeave = () => { mx = my = -1; onUi = false; };
    // (measured again on resize; ignore tiny scrollbar-width shifts during the ring hold so tiles never jump)
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === W && el.clientHeight === Hb) return;
      if (phase === "hold" && el.clientHeight === Hb && Math.abs(el.clientWidth - W) <= 24) { syncRects(); return; }
      layout();
      if (phase === "entry" || phase === "hold") scatter();
      if (locked()) lock();
    });
    ro.observe(el);
    el.addEventListener("pointerdown", onDown);
    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onUp);
    el.addEventListener("keydown", onKey);
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("wheel", onWheel, { passive: false });
    addEventListener("touchstart", onTouchStart, { passive: true });
    addEventListener("touchmove", onTouchMove, { passive: false });
    addEventListener("touchend", onTouchEnd, { passive: true });
    addEventListener("touchcancel", onTouchEnd, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      stop(); io.disconnect(); ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
      el.removeEventListener("keydown", onKey);
      removeEventListener("scroll", onScroll);
      removeEventListener("wheel", onWheel);
      removeEventListener("touchstart", onTouchStart);
      removeEventListener("touchmove", onTouchMove);
      removeEventListener("touchend", onTouchEnd);
      removeEventListener("touchcancel", onTouchEnd);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.documentElement.classList.remove("lens-on", "cr-locked");
      lens?.dispose();
    };
  }, [n, shots, ctl, onFocus, onOpen]);

  return (
    <section className="cw-pin" ref={pin} aria-label="The archive wall">
      <div className="cw-sticky">
        <div
          className="cw-stage"
          ref={stage}
          tabIndex={0}
          role="region"
          aria-roledescription="carousel"
          aria-label={`${n} items on a curved wall that moves up by itself. Scrolling speeds it up; Enter opens the middle one.`}
        >
          {/* (the tiles are made by the effect: their number follows the screen) */}
        </div>
        <canvas ref={lensCv} className="cw-lens" aria-hidden />
        <div className="mono cw-entry" aria-hidden>
          <span className="cw-entry-k">{photos} photos / 1 film / Clayducation</span>
        </div>
        {frame}
        <p className="mono cw-bar g12">
          <span data-read="set" className="cw-read-set" aria-hidden>{shots[0]?.group} / {shots[0]?.set}</span>
        </p>
      </div>
    </section>
  );
}
