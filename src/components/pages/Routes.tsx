"use client";
// Run routes from runs.json in one framed card with an integrated route sidebar list.
// North is up and both axes use the same scale (metres east and north of the route centre).
import { useEffect, useMemo, useRef, useState } from "react";

export type Route = { date: string; km: number; time_s: number; pace_s_per_km: number; why: string; pts: [number, number][] };

const pace = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(x).padStart(2, "0")}`;
};
const WHY: Record<string, string> = { longest: "Longest", fastest_5k: "Fastest 5 km", fastest_10k: "Fastest 10 km" };
const pad = (n: number) => String(n).padStart(2, "0");

function frame(pts: [number, number][], aspect: number) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => -p[1]); // SVG y grows down, so flip north
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let w = (x1 - x0) * 1.4, h = (y1 - y0) * 1.48;
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const vb = { x: cx - w / 2, y: cy - h / 2, w, h };
  const pct = (v: number, o: number, s: number) => ((v - o) / s) * 100;
  const p0 = pts[0], p1 = pts[pts.length - 1];
  return {
    vb,
    d: pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${-p[1]}`).join(""),
    startPt: [p0[0], -p0[1]] as [number, number],
    endPt: [p1[0], -p1[1]] as [number, number],
    box: { l: pct(x0, vb.x, w), t: pct(y0, vb.y, h), r: 100 - pct(x1, vb.x, w), b: 100 - pct(y1, vb.y, h) },
  };
}

export default function Routes({ routes, start }: { routes: Route[]; start: number }) {
  const [at, setAt] = useState(start);
  const [drawn, setDrawn] = useState(0); // counts taps, so the stroke draws again on each tap
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 720, h: 240 });
  const r = routes[at];
  const aspect = Math.max(0.6, size.w / Math.max(1, size.h));
  const f = useMemo(() => frame(r.pts, aspect), [r, aspect]);
  const px = size.w / f.vb.w;

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const sync = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) setSize({ w: el.clientWidth, h: el.clientHeight });
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Scale bar: the largest round length that stays under a quarter of the width.
  const bar = [100, 200, 500, 1000, 2000].filter((m) => m <= f.vb.w / 4).pop() ?? 100;

  return (
    <div className="routes sk-card">
      <div className="mono sk-card-head" aria-live="polite">
        <span><b>Run {pad(at + 1)}</b> / {r.date}</span>
        <span className="sk-card-metrics">
          <span>{r.km.toFixed(1)} km</span>
          <span>{pace(r.pace_s_per_km)} /km</span>
          <span>{clock(r.time_s)}</span>
          {WHY[r.why] && <span className="inv">{WHY[r.why]}</span>}
        </span>
      </div>
      <div className="route-body">
        <div className="route-list" role="group" aria-label="Choose a route">
          {routes.map((x, i) => (
            <button
              key={x.date}
              type="button"
              className="mono route-item"
              aria-pressed={i === at}
              onClick={() => { setAt(i); setDrawn((n) => n + 1); }}
            >
              <span>{pad(i + 1)}</span>
              <span>{x.km.toFixed(1)} km</span>
            </button>
          ))}
        </div>
        <div className="route-main">
          <div className="route-map">
            <svg ref={svg} viewBox={`${f.vb.x} ${f.vb.y} ${f.vb.w} ${f.vb.h}`} role="img" aria-label={`Route map of run ${at + 1}: ${r.km} km on ${r.date}`}>
              <path
                d={f.d}
                fill="none"
                stroke="currentColor"
                strokeWidth={8 / px}
                strokeOpacity={0.09}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <path
                key={`${at}-${drawn}`}
                className={drawn ? "draw" : undefined}
                d={f.d}
                pathLength={1}
                fill="none"
                stroke="currentColor"
                strokeWidth={2.25 / px}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle cx={f.startPt[0]} cy={f.startPt[1]} r={5.5 / px} fill="var(--paper)" stroke="currentColor" strokeWidth={2 / px} />
              <circle cx={f.startPt[0]} cy={f.startPt[1]} r={2.5 / px} fill="currentColor" />
              <circle cx={f.endPt[0]} cy={f.endPt[1]} r={4.5 / px} fill="currentColor" stroke="var(--paper)" strokeWidth={1.5 / px} />
            </svg>
            <div className="det route-det" style={{ left: `${f.box.l}%`, top: `${f.box.t}%`, right: `${f.box.r}%`, bottom: `${f.box.b}%` }} aria-hidden>
              <span className="mono plab">Run_{pad(at + 1)} / {r.km.toFixed(1)} km</span>
            </div>
            <p className="mono route-n" aria-hidden>N ↑</p>
          </div>
          <div className="mono route-foot" aria-hidden>
            <span className="route-scale">
              <i style={{ width: `${Math.round(bar * px)}px` }} />
              <span>{bar >= 1000 ? `${bar / 1000} km` : `${bar} m`}</span>
            </span>
            <span className="route-key">
              <span><i className="rk-start" />Start</span>
              <span><i className="rk-end" />Finish</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
