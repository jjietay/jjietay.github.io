"use client";
// HERO on a phone: a joystick (a circle with a dot). Drag the dot: up / down sets the speed, left / right the turn,
// both in proportion to how far the dot is from the centre. On a computer W A S D or the arrows drive.
import { useRef } from "react";
import { live } from "@/three/live";

export default function HeroPad({ from, to }: { from: number; to: number }) {
  const dot = useRef<HTMLSpanElement>(null);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), R = b.width / 2;
    let x = (e.clientX - b.left - R) / R, y = (e.clientY - b.top - R) / R;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }                         // the dot stops at the rim
    live.stick.x = x; live.stick.y = -y;
    dot.current!.style.transform = `translate(${x * R}px, ${y * R}px)`;
  };
  const end = (e: React.PointerEvent<HTMLDivElement>) => {
    live.stick.x = 0; live.stick.y = 0;
    e.currentTarget.classList.remove("is-held");
    dot.current!.style.transform = "";
  };
  return (
    <div className="hero-pad" data-from={from} data-to={to} role="application" aria-label="Drive the tank: drag the dot"
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.classList.add("is-held"); move(e); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={(e) => e.preventDefault()}>
      <span ref={dot} />
    </div>
  );
}
