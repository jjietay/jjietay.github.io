"use client";
// The interactive part of each text panel. Every control works by tap; drag is a desktop extra (P-02).
import { useEffect, useState } from "react";
import { live, setLive, subscribe } from "@/three/live";
import { projects } from "@/content/site";

function useLiveValue<K extends keyof typeof live>(k: K) {
  const [v, setV] = useState<(typeof live)[K]>(() => live[k]);
  useEffect(() => { const off = subscribe(() => setV(() => live[k])); return () => { off(); }; }, [k]);
  return v;
}

const LINKS: Record<string, string> = { p01: "P-01", p02: "P-02", p03: "P-03", p06: "P-06" };

export function ProjectLinks({ id }: { id: string }) {
  const p = projects.find((x) => x.id === LINKS[id]);
  if (!p || (!p.href && !p.more)) return null;
  return (
    <div className="links mono">
      {p.href && <a href={p.href} target="_blank" rel="noopener">{p.linkLabel ?? "Open"} ↗</a>}
      {p.more && <a href={p.more.href} target="_blank" rel="noopener">{p.more.label} ↗</a>}
    </div>
  );
}

/** P-02: what the visitor can do with the exploded tank (JJ removed the Explode button: the scroll drives the burst) */
export function PartHint() {
  return <p className="mono hint"><span className="hint-hover">Point at a part. Drag to turn.</span><span className="hint-tap">Tap a part. Drag to turn.</span></p>;
}

export function BandControls() {
  const b = useLiveValue("band");
  return (
    <div className="actions mono">
      {(["2.4", "5.8"] as const).map((x) => (
        <button key={x} aria-pressed={b === x} onClick={() => setLive("band", x)}>{x} GHz</button>
      ))}
    </div>
  );
}
