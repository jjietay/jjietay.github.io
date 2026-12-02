"use client";
// Scroll help. (1) On the start screen, a small "Scroll" marker at the bottom with a dot running down a short line.
// (2) A thin rail on the right edge: one tick per chapter and a dot for where the visitor is in the story.
// (3) A or D pressed after the start screen (driving is over) flashes "Scroll or hold W".
import { useEffect, useRef } from "react";
import { live } from "@/three/live";
import { T } from "@/three/motion";
import { sections } from "@/content/story";

export default function ScrollCue({ progress }: { progress: React.RefObject<number> }) {
  const cue = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const dot = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = (now: number) => {
      const t = progress.current ?? 0;
      const nudged = now - live.scrollNudge < 2200;
      const show = t < T.heroOut - 0.1 || nudged;
      if (cue.current) {
        cue.current.classList.toggle("is-on", show);
        cue.current.classList.toggle("is-nudge", nudged);
      }
      if (label.current) label.current.textContent = nudged ? "Scroll or hold W" : "Scroll";
      if (dot.current) dot.current.style.transform = `translateY(${(Math.min(1, t / T.end) * 100).toFixed(2)}%)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [progress]);
  return (
    <>
      <div ref={cue} className="scroll-cue mono" aria-hidden><span ref={label}>Scroll</span><i /></div>
      <div className="scroll-rail" aria-hidden>
        {sections.filter((s) => s.title).map((s) => <b key={s.id} style={{ top: `${(s.from / T.end) * 100}%` }} />)}
        <span ref={dot} className="scroll-dot-wrap"><span className="scroll-dot" /></span>
      </div>
    </>
  );
}
