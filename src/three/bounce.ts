// P-02: the lift of a part when the visitor points at it (or taps it), so the visitor sees which part is new. JJ found
// a ball-like hop (jump, fall, bounce) too cartoonish, so the part now floats up a few millimetres on a soft spring
// (a little overshoot, no fall and no rebound off a floor), stays up while its card is open, and sinks back the same
// way when the card closes or moves to another part. It only moves straight up and down; Tank.tsx adds the height
// along the world's up direction.

/** One part's lift: height above its place (m) and vertical speed (m/s). */
export type Hop = { y: number; v: number };

const LIFT = 0.004;   // height while the part is pointed at (m): about 9 px at the P-02 camera
const K = 170;        // spring stiffness (1/s^2): it reaches the top in about 0.25 s
const ZETA = 0.62;    // damping ratio: one small, soft overshoot (about 8 %), then still

export const newHop = (): Hop => ({ y: 0, v: 0 });

/** Move the lift on by dt seconds towards up (true: the part is pointed at) or down. Returns true while it moves or is up. */
export function step(h: Hop, dt: number, isUp: boolean): boolean {
  const target = isUp ? LIFT : 0;
  if (!isUp && Math.abs(h.y) < 1e-6 && Math.abs(h.v) < 1e-5) { h.y = 0; h.v = 0; return false; }
  const n = Math.max(1, Math.ceil(dt / (1 / 240)));   // small fixed steps: the same at 30 and at 144 fps
  const s = dt / n;
  for (let i = 0; i < n; i++) {
    h.v += (K * (target - h.y) - 2 * ZETA * Math.sqrt(K) * h.v) * s;
    h.y += h.v * s;
  }
  return true;
}

/** Stop at once (only where the lift is not drawn, so nothing jumps). */
export function stop(h: Hop) { h.y = 0; h.v = 0; }
