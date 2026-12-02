"use client";
// A badminton court in perspective (court sizes in metres). Tap the near half: a smash from the far back
// court lands where you tapped (the point is kept inside the near half). Keyboard: Enter or Space plays a
// smash to a random point. With reduced motion, the flight path shows at once as a dashed line.
import { useCallback, useEffect, useRef, useState } from "react";

type V3 = [number, number, number];
const W = 6.1, L = 13.4, NET = 6.7;

// Camera behind and above the near baseline, looking down the court.
const C: V3 = [W / 2, -4.8, 6.4];
const T: V3 = [W / 2, 6.6, 0];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const F = norm(sub(T, C));
const R = norm(cross(F, [0, 0, 1]));
const U = cross(R, F);
const raw = (p: V3) => { const d = sub(p, C); const z = dot(d, F); return [dot(d, R) / z, dot(d, U) / z, z] as const; };

// Fit the court and the net into the view box (not the contact point high over the far court: the shuttle flies in
// from above the top edge, and the svg clips it there).
const fitPts: V3[] = [[0, 0, 0], [W, 0, 0], [0, L, 0], [W, L, 0], [-0.1, NET, 1.55], [W + 0.1, NET, 1.55]];
const fr = fitPts.map(raw);
const minX = Math.min(...fr.map((p) => p[0])), maxX = Math.max(...fr.map((p) => p[0]));
const minY = Math.min(...fr.map((p) => p[1])), maxY = Math.max(...fr.map((p) => p[1]));
// The view box takes the shape of the drawing: 800 wide, 24 units of margin.
const A = (800 - 48) / (maxX - minX);
const VB = { w: 800, h: Math.round(A * (maxY - minY) + 48) };
const BX = VB.w / 2 - (A * (minX + maxX)) / 2;
const BY = VB.h / 2 + (A * (minY + maxY)) / 2;
const P = (p: V3) => { const [x, y, z] = raw(p); return { x: A * x + BX, y: -A * y + BY, z }; };
const seg = (a: V3, b: V3) => { const p = P(a), q = P(b); return `M${p.x.toFixed(1)} ${p.y.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}`; };
const poly = (pts: V3[]) => pts.map((v) => { const p = P(v); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(" ");

/** Screen point to court point (on the floor), or null above the horizon. */
function toCourt(sx: number, sy: number): [number, number] | null {
  const x = (sx - BX) / A, y = -(sy - BY) / A;
  const d: V3 = [R[0] * x + U[0] * y + F[0], R[1] * x + U[1] * y + F[1], R[2] * x + U[2] * y + F[2]];
  if (d[2] >= 0) return null;
  const s = -C[2] / d[2];
  return [C[0] + s * d[0], C[1] + s * d[1]];
}

const LINES = [
  seg([0, 0, 0], [W, 0, 0]), seg([0, L, 0], [W, L, 0]), seg([0, 0, 0], [0, L, 0]), seg([W, 0, 0], [W, L, 0]),
  seg([0.46, 0, 0], [0.46, L, 0]), seg([W - 0.46, 0, 0], [W - 0.46, L, 0]),
  seg([0, NET - 1.98, 0], [W, NET - 1.98, 0]), seg([0, NET + 1.98, 0], [W, NET + 1.98, 0]),
  seg([0, 0.76, 0], [W, 0.76, 0]), seg([0, L - 0.76, 0], [W, L - 0.76, 0]),
  seg([W / 2, 0, 0], [W / 2, NET - 1.98, 0]), seg([W / 2, NET + 1.98, 0], [W / 2, L, 0]),
].join("");
const NET_TOP = seg([-0.1, NET, 1.55], [W + 0.1, NET, 1.55]);
const NET_BOT = seg([-0.1, NET, 0.79], [W + 0.1, NET, 0.79]);
const POSTS = seg([-0.1, NET, 0], [-0.1, NET, 1.55]) + seg([W + 0.1, NET, 0], [W + 0.1, NET, 1.55]);
const MESH = Array.from({ length: 21 }, (_, i) => seg([(W * (i + 0.5)) / 21, NET, 0.79], [(W * (i + 0.5)) / 21, NET, 1.55])).join("");
const FLOOR_POLY = poly([[0, 0, 0], [W, 0, 0], [W, L, 0], [0, L, 0]]);
const NEAR_POLY = poly([[0, 0, 0], [W, 0, 0], [W, NET, 0], [0, NET, 0]]);
const NET_POLY = poly([[-0.1, NET, 0.79], [W + 0.1, NET, 0.79], [W + 0.1, NET, 1.55], [-0.1, NET, 1.55]]);
const PROMPT_PT = P([W / 2, 2.35, 0]);

// Flight: x and y move in a straight line, the height drops slowly first and then steeply (z = z0 (1 - t^2.4)).
// With the contact point at y = 12.2 m and z = 3.1 m, every landing point up to y = 3.8 m clears the net.
const fly = (s: V3, e: V3, t: number): V3 => [s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t, s[2] * (1 - t ** 2.4)];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

type Hit = { n: number; x: number; y: number };

export default function Smash() {
  const svg = useRef<SVGSVGElement>(null);
  const shuttle = useRef<SVGGElement>(null);
  const shadow = useRef<SVGEllipseElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const raf = useRef(0);
  const [hits, setHits] = useState<Hit[]>([]);
  const [count, setCount] = useState(0); // landed smashes
  const fired = useRef(0); // smashes started
  const [still, setStill] = useState<string | null>(null); // reduced motion: the whole path at once

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const smash = useCallback((target: [number, number] | null) => {
    const tx = target ? clamp(target[0], 0.3, W - 0.3) : 0.5 + Math.random() * (W - 1);
    const ty = target ? clamp(target[1], 0.35, 3.8) : 0.6 + Math.random() * 3;
    const s: V3 = [1.3 + Math.random() * (W - 2.6), 12.2, 3.1];
    const e: V3 = [tx, ty, 0];
    const n = ++fired.current;
    cancelAnimationFrame(raf.current);
    const land = () => {
      const q = P(e);
      setHits((h) => [...h.slice(-11), { n, x: q.x, y: q.y }]);
      setCount(n);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const pts = Array.from({ length: 31 }, (_, i) => P(fly(s, e, i / 30)));
      setStill(pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(""));
      land();
      return;
    }
    setStill(null);
    const g = shuttle.current!, sh = shadow.current!, tr = trail.current!;
    const past: { x: number; y: number }[] = [];
    const t0 = performance.now(), dur = 520;
    const frame = (now: number) => {
      const k = clamp((now - t0) / dur, 0, 1);
      const t = 1 - (1 - k) ** 1.6; // fast off the racket, slower near the floor (air drag)
      const p3 = fly(s, e, t);
      const p = P(p3), f = P([p3[0], p3[1], 0]);
      const size = clamp(26 / p.z, 1.1, 3.4);
      g.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${size.toFixed(2)})`);
      g.style.opacity = "1";
      sh.setAttribute("cx", f.x.toFixed(1));
      sh.setAttribute("cy", f.y.toFixed(1));
      sh.setAttribute("rx", (size * 5).toFixed(1));
      sh.setAttribute("ry", (size * 1.6).toFixed(1));
      sh.style.opacity = "0.25";
      past.push(p);
      if (past.length > 7) past.shift();
      tr.setAttribute("d", past.map((q, i) => `${i ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(""));
      if (k < 1) raf.current = requestAnimationFrame(frame);
      else {
        g.style.opacity = "0"; sh.style.opacity = "0"; tr.setAttribute("d", "");
        land();
      }
    };
    raf.current = requestAnimationFrame(frame);
  }, []);

  const onClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const m = svg.current!.getScreenCTM();
    if (!m) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    smash(toCourt(pt.x, pt.y));
  };

  const last = hits[hits.length - 1];
  return (
    <div className="smash sk-card">
      <div className="mono sk-card-head" aria-live="polite">
        <span><b>Court</b> / Near half active</span>
        <span className="sk-card-metrics">
          <span className="inv">{count} {count === 1 ? "smash" : "smashes"}</span>
        </span>
      </div>
      <div className="smash-stage">
        <svg
          ref={svg}
          viewBox={`0 0 ${VB.w} ${VB.h}`}
          role="button"
          tabIndex={0}
          aria-label="Badminton court. Tap or press Enter to play a smash."
          onClick={onClick}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); smash(null); } }}
        >
          <polygon points={FLOOR_POLY} className="ct-floor" />
          <polygon points={NEAR_POLY} className="ct-near" />
          <path d={LINES} className="ct-line" />
          <polygon points={NET_POLY} className="ct-net-fill" />
          <path d={MESH} className="ct-mesh" />
          <path d={NET_BOT} className="ct-line" />
          <path d={POSTS} className="ct-post" />
          <path d={NET_TOP} className="ct-tape" />
          {count === 0 && (
            <text x={PROMPT_PT.x} y={PROMPT_PT.y} textAnchor="middle" className="mono ct-prompt">
              Tap near court
            </text>
          )}
          {hits.slice(0, -1).map((h) => (
            <path key={h.n} className="ct-old" d={`M${h.x - 4} ${h.y - 4}L${h.x + 4} ${h.y + 4}M${h.x - 4} ${h.y + 4}L${h.x + 4} ${h.y - 4}`} />
          ))}
          {still && <path d={still} className="ct-still" />}
          <path ref={trail} className="ct-trail" d="" />
          <ellipse ref={shadow} className="ct-shadow" rx="0" ry="0" style={{ opacity: 0 }} />
          <g ref={shuttle} style={{ opacity: 0 }}>
            <path d="M-5 -7L5 -7L2 0L-2 0Z" className="ct-skirt" />
            <circle cy="1.6" r="2.6" />
          </g>
          {last && (
            <g key={last.n} className="ct-hit" transform={`translate(${last.x} ${last.y})`}>
              <ellipse rx="11" ry="4" className="ct-ring" />
              <circle r="2.2" />
            </g>
          )}
        </svg>
        {last && (
          <span
            key={last.n}
            className={`det smash-det${last.x > VB.w * 0.6 ? " r" : ""}`}
            style={{ left: `${((last.x - 26) / VB.w) * 100}%`, top: `${((last.y - 18) / VB.h) * 100}%`, width: `${(52 / VB.w) * 100}%`, height: `${(30 / VB.h) * 100}%` }}
            aria-hidden
          >
            <span className="mono plab">Smash_{String(last.n).padStart(2, "0")} / in</span>
          </span>
        )}
      </div>
    </div>
  );
}
