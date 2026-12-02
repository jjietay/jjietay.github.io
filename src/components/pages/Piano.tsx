"use client";
// A two-octave keyboard (C4 to B5) with a small Web Audio piano voice. No samples: each note is a few
// slightly detuned partials with a fast attack and an exponential decay, through a soft low-pass filter.
// The audio context starts on the first tap (browsers need a user gesture for sound).
// On phones (720 px and less) it shows one octave at a time, so the keys are wide enough to tap; two buttons switch it.
import { useCallback, useEffect, useRef, useState } from "react";

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const BLACK = new Set([1, 3, 6, 8, 10]);
// Real piano black-key offsets from the white-key seam (in white-key widths): C#/F# lean slightly left, D#/A# slightly right.
const BLACK_OFF: Record<number, number> = { 1: -0.04, 3: 0.04, 6: -0.05, 8: 0, 10: 0.05 };

type Key = { i: number; name: string; midi: number; black: boolean; slot: number; off: number };
// 24 keys from MIDI 60 (C4). `slot` is the white-key position (a black key sits on the line after its slot).
const KEYS: Key[] = [];
{
  let white = 0;
  for (let i = 0; i < 24; i++) {
    const pc = i % 12, black = BLACK.has(pc);
    KEYS.push({ i, name: `${NAMES[pc]}${4 + Math.floor(i / 12)}`, midi: 60 + i, black, slot: black ? white : white++, off: BLACK_OFF[pc] ?? 0 });
  }
}
const WHITES = KEYS.filter((k) => !k.black).length; // 14
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export default function Piano() {
  const ctx = useRef<AudioContext | null>(null);
  const bus = useRef<GainNode | null>(null);
  const [down, setDown] = useState<Set<number>>(new Set());
  const [last, setLast] = useState<Key | null>(null);
  const [narrow, setNarrow] = useState(false); // phone: one octave
  const [oct, setOct] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 720px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const shown = narrow ? KEYS.filter((k) => Math.floor(k.i / 12) === oct) : KEYS;
  const first = narrow ? oct * 7 : 0; // white-key slot of the first key shown

  const audio = useCallback(() => {
    if (!ctx.current) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const c = new AC();
      const comp = c.createDynamicsCompressor();
      const g = c.createGain();
      g.gain.value = 0.5;
      g.connect(comp).connect(c.destination);
      ctx.current = c;
      bus.current = g;
    }
    if (ctx.current.state === "suspended") ctx.current.resume();
    return ctx.current;
  }, []);

  const play = useCallback((k: Key) => {
    const c = audio();
    const t = c.currentTime;
    const f = hz(k.midi);
    // Lower notes ring longer, as on a real piano.
    const decay = 2.6 - (k.i / 24) * 1.2;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(9000, f * 9), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(600, f * 2.2), t + decay * 0.6);
    lp.Q.value = 0.4;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.32, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    lp.connect(env).connect(bus.current!);
    // Partial number, level, detune in cents. Two copies of the fundamental beat slowly, like two strings.
    const parts: [number, number, number][] = [[1, 1, -2.5], [1, 0.8, 2.5], [2, 0.42, 1], [3, 0.2, -1.5], [4, 0.1, 3], [5, 0.05, 0]];
    for (const [h, a, cents] of parts) {
      const o = c.createOscillator();
      o.type = h === 1 ? "triangle" : "sine";
      o.frequency.value = f * h;
      o.detune.value = cents;
      const g = c.createGain();
      // Upper partials fade faster than the fundamental.
      g.gain.setValueAtTime(a * 0.35, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay / (0.6 + h * 0.4));
      o.connect(g).connect(lp);
      o.start(t);
      o.stop(t + decay + 0.05);
    }
    setLast(k);
  }, [audio]);

  const press = useCallback((k: Key) => {
    play(k);
    setDown((s) => new Set(s).add(k.i));
  }, [play]);
  const release = useCallback((i: number) => {
    setDown((s) => { if (!s.has(i)) return s; const n = new Set(s); n.delete(i); return n; });
  }, []);

  useEffect(() => () => { ctx.current?.close(); }, []);

  return (
    <div className="piano sk-card">
      <div className="mono piano-rail" aria-live="polite">
        <span className="piano-note">{last ? last.name : "Ready"}</span>
        <span className="piano-meta">
          <span>{last ? `${hz(last.midi).toFixed(2)} Hz` : narrow ? `C${4 + oct}–B${4 + oct}` : "C4–B5"}</span>
        </span>
      </div>
      {narrow && (
        <div className="oct" role="group" aria-label="Octave">
          {[0, 1].map((o) => (
            <button key={o} type="button" className="mono chip-o" aria-pressed={o === oct} onClick={() => setOct(o)}>
              C{4 + o} to B{4 + o}
            </button>
          ))}
        </div>
      )}
      <div className="keybed">
        <div
          className="keys" role="group" aria-label={narrow ? `Piano keyboard, octave ${4 + oct}` : "Piano keyboard, two octaves"}
          style={{ "--n": narrow ? 7 : WHITES } as React.CSSProperties}
        >
          {shown.map((k) => (
            <button
              key={k.i}
              type="button"
              className={`key ${k.black ? "kb" : "kw"}${down.has(k.i) ? " on" : ""}`}
              style={{ "--s": k.slot - first, "--off": k.off } as React.CSSProperties}
              aria-label={k.name}
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.releasePointerCapture?.(e.pointerId); press(k); }}
              onPointerEnter={(e) => { if (e.buttons & 1 && e.pointerType === "mouse") press(k); }}
              onPointerUp={() => release(k.i)}
              onPointerLeave={() => release(k.i)}
              onPointerCancel={() => release(k.i)}
            >
              {!k.black && k.name.startsWith("C") && <span className="mono kn">{k.name}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
