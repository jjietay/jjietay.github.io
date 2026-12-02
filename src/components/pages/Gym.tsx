"use client";
// Gym sessions per week, one cell per week (weeks start on Monday).
// Desktop: one row per year, 53 week slots, with yearly total on the right. Phone: each year wraps into 4 rows of 14 slots.
// Hover or tap a cell to read it; the grid also takes the arrow keys.
import { useMemo, useState } from "react";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MON[m - 1]} ${y}`; };
const doy = (y: number, m: number, d: number) => (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5 + 1;
// Perceptual intensity levels (0..7) so adjacent counts stay visually distinct.
const LEVEL = [0, 22, 38, 55, 72, 86, 100, 100];

export default function Gym({ weeks }: { weeks: [string, number][] }) {
  const cells = useMemo(() => weeks.map(([date, n], i) => {
    const [y, m, d] = date.split("-").map(Number);
    return { i, date, n, year: y, slot: Math.floor((doy(y, m, d) - 1) / 7) };
  }), [weeks]);
  const years = useMemo(() => {
    const map = new Map<number, number>();
    for (const c of cells) map.set(c.year, (map.get(c.year) ?? 0) + c.n);
    return Array.from(map.entries());
  }, [cells]);
  const [sel, setSel] = useState(cells.length - 1);
  const [hover, setHover] = useState<number | null>(null);
  const active = hover ?? sel;
  const c = cells[active];

  return (
    <div className="gym sk-card">
      <div className="mono sk-card-head" aria-live="polite">
        <span>Week of <b>{fmt(c.date)}</b></span>
        <span className="sk-card-metrics">
          <span className="inv">{c.n} {c.n === 1 ? "session" : "sessions"}</span>
        </span>
      </div>
      <div
        className="gym-grid"
        tabIndex={0}
        role="group"
        aria-label="Gym sessions per week. Use the arrow keys to move between weeks."
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          setHover(null);
          setSel((s) => Math.min(cells.length - 1, Math.max(0, s + d)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <div className="gym-months mono" aria-hidden>
          {MON.map((m, k) => (
            <span key={m} style={{ "--s": Math.floor((doy(2025, k + 1, 1) - 1) / 7) + 1 } as React.CSSProperties}>{m}</span>
          ))}
        </div>
        {years.map(([y, total]) => (
          <div key={y} className="gym-year">
            <span className="mono gym-y">{y}</span>
            <div className="gym-cells">
              {cells.filter((x) => x.year === y).map((x) => (
                <span
                  key={x.date}
                  className={x.i === active ? "on" : undefined}
                  style={{ "--p": `${LEVEL[Math.min(7, x.n)]}%`, "--dc": x.slot + 1, "--pc": (x.slot % 14) + 1, "--pr": Math.floor(x.slot / 14) + 1 } as React.CSSProperties}
                  onPointerEnter={(e) => { if (e.pointerType === "mouse") setHover(x.i); }}
                  onClick={() => { setSel(x.i); setHover(null); }}
                />
              ))}
            </div>
            <span className="mono gym-tot">{total}</span>
          </div>
        ))}
      </div>
      <div className="mono gym-foot" aria-hidden>
        <span>1 cell = 1 week</span>
        <span className="gym-legend">
          <span>0</span>
          {[0, 1, 2, 3, 4, 5, 6].map((v) => <i key={v} style={{ "--p": `${LEVEL[v]}%` } as React.CSSProperties} />)}
          <span>6+</span>
        </span>
      </div>
    </div>
  );
}
