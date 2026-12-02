// Scroll position <-> story time, from the warp table (three/warp.ts builds it in the 3D scene and puts it in
// live.warp). Kept apart from warp.ts so the page script does not pull three.js into the first load.
export type Warp = { t: Float32Array; s: Float32Array; total: number };

function lerpTable(xs: Float32Array, ys: Float32Array, x: number) {
  if (x <= xs[0]) return ys[0];
  const n = xs.length;
  if (x >= xs[n - 1]) return ys[n - 1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  return ys[lo] + ((ys[hi] - ys[lo]) * (x - xs[lo])) / (xs[hi] - xs[lo]);
}

/** Story time for a scroll position (screens). */
export const tOf = (w: Warp, s: number) => lerpTable(w.s, w.t, s);
/** Scroll position (screens) for a story time. */
export const sOf = (w: Warp, t: number) => lerpTable(w.t, w.s, t);
