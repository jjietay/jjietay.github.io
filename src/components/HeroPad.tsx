"use client";
// HERO on a phone: a drive pad (hold a button to drive). On a computer W A S D or the arrows do the same.
import { live } from "@/three/live";

const KEYS: [keyof typeof live.drive, string, string][] = [["f", "▲", "Forward"], ["l", "◀", "Turn left"], ["b", "▼", "Back"], ["r", "▶", "Turn right"]];

export default function HeroPad({ from, to }: { from: number; to: number }) {
  const set = (k: keyof typeof live.drive, v: boolean) => { live.drive[k] = v; };
  return (
    <div className="hero-pad mono" data-from={from} data-to={to}>
      {KEYS.map(([k, sym, label]) => (
        <button key={k} className={`pad-${k}`} aria-label={label}
          onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); set(k, true); }}
          onPointerUp={() => set(k, false)} onPointerCancel={() => set(k, false)} onLostPointerCapture={() => set(k, false)}
          onContextMenu={(e) => e.preventDefault()}>{sym}</button>
      ))}
    </div>
  );
}
