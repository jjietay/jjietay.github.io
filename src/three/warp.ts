// Scroll warp: how many screens of scroll each part of the story takes. The scene follows the scroll directly (no
// lag, it never plays on by itself), and a part where much moves on screen gets more scroll, so one wheel step moves
// the scene by about the same amount everywhere and a fast part cannot be skipped by a quick scroll.
//   weight(t) = 1 + tank speed + tank turn rate + camera turn rate + extra for the moments to look at
// (the arm's lift, the burst, the drone's flight in, hover and flight off, the camera turning off, the screen coming
// on as ST, the dive).
// The flat run (T.flat[0] .. T.runCut) shows no 3D: there the weight is 1 plus its own moments (the tank moves on out
// of sight).
import { ASIMOV, routeRate, T } from "./motion";
import { shotRate } from "./CameraRig";
import type { Warp } from "./scrollmap";


const DWELL: [number, number, number][] = [
  [T.arm.ready, T.arm.home, 0.7],          // the arm reaches, lifts, carries and puts the tank down
  [T.burstOut - 0.1, T.wiresIn[1], 0.45],  // the exploded view (the visitor can tap parts)
  [T.droneSeen, T.droneClose, 0.7],        // SENTINEL: the drone flies in (while the camera ends its move)
  [T.droneClose, T.droneOut, 1.0],         // ... it hovers, the camera locked on it (a beat to look at)
  [T.droneOut, T.camDrop - 0.05, 1.0],     // ... it flies off round and away, the camera turns with it
  [T.camDrop - 0.05, T.camDrop + 0.3, 0.85],  // the camera turns off: CAM 0 / NO SIGNAL (JJ: held a little longer), RF and audio hold DETECTED
  [T.camDrop + 0.3, T.crtOn[1], 1.0],      // the screen comes on again as ST Engineering
  [T.dive[0], T.dive[1], 1.0],             // the dive: one even stretch (the zoom's own curve speeds it up: no kink)
];

/** Menlo: extra scroll for the Asimov's leap, and most for the two camera turns round it (it comes into the frame; the
 *  tank swerves away). Soft bells, so the scene's speed never changes at once. Tuned on the screen: its head, hands and
 *  feet move at most about 8 px for 10 px of scroll. */
function menlo(t: number) {
  const bell = (at: number, width: number) => Math.exp(-0.5 * ((t - at) / width) ** 2), s = t - ASIMOV.miss;
  return 3.5 / ((1 + Math.exp(-(s + 0.45) / 0.03)) * (1 + Math.exp((s - 0.2) / 0.03))) + 20 * bell(ASIMOV.miss - 0.385, 0.03) + 24 * bell(ASIMOV.miss + 0.08, 0.035);
}

export function buildWarp(): Warp {
  const dt = 0.01, n = Math.ceil(T.end / dt) + 1;
  const ts = new Float32Array(n), ss = new Float32Array(n);
  const weight = (t: number) => { const r = routeRate(t); return 1 + 0.35 * r.v + 0.35 * r.w + 0.16 * Math.min(10, shotRate(t)); };
  // the hero's way out runs at the weight the route starts with, so the tank keeps one speed through the hand-over
  const wOut = weight(T.cut + 0.03);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    ts[i] = t; ss[i] = s;
    let w = t > T.flat[0] && t < T.runCut ? 1 : t > T.cut + 0.03 ? weight(t) : t > T.heroOut ? wOut : 1;
    for (const [a, b, k] of DWELL) if (t > a && t < b) w += k;
    w += menlo(t);
    s += w * dt;
  }
  return { t: ts, s: ss, total: s };
}

