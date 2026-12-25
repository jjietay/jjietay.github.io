"use client";
// The camera shot list. Each shot key gives the camera position and the point it looks at, in one of three frames:
//   "tank":  tank-local (x forward, y up, z to the tank's right): the camera rides with the tank
//   "trail": like "tank", but the camera turns a little later than the tank, so a turn of the tank shows
//   "world": fixed in the world: reveals, crane moves, tracking past a wall
//   "orbit": [angle (deg, 0 = in front), radius, height] around the tank: the P-02 turn
// and the look point can also be in the frame "drone": an offset from the SENTINEL drone (droneFlight.ts). There the
// look point is locked on the drone: the camera computes the drone's pose from the same t and clock as Drone.tsx,
// and the damped follow does not apply to the look point, so the drone stays at one place on the screen.
// Between keys the camera eases; on top of that a damped follow removes jitter. While a text panel is on screen the
// view is shifted so the subject sits in columns 5-12 (desktop) or in the top half (phone); "lift" also moves it up
// (desktop).
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ASIMOV, burst, CHASE, groundY, HERO, PLACE, poseAt, STATION, STEP, T } from "./motion";
import { live } from "./live";
import play from "../../public/models/asimov1_keys.json";
import { cs, droneAt, SENSOR_CAM } from "./droneFlight";

type Frame = "tank" | "trail" | "world" | "orbit";
type Shot = { t: number; f: Frame; p: [number, number, number]; lf?: "tank" | "trail" | "world" | "drone"; l: [number, number, number]; fov: number; shift: number; lift?: number; lookPow?: number };

const SC = SENSOR_CAM.toArray() as [number, number, number];
// SENTINEL: while the camera rises it already pans to the right, towards the side the drone comes from (azimuth from
// the sensor camera, 0 = the tank; elevation; distance): the path behind the tank, with the gap where the arm lifted
// it, leaves the frame on the left (JJ), and the tank stays in view, lower left of the aim. Only 4 degrees past the
// drone's hover point (12): at 21 the camera swung 9 degrees back onto the drone in a short scroll (JJ: a sudden jump)
const AIM3 = cs(16, -13, 3.6).toArray() as [number, number, number];
const PL = PLACE, U = STATION.ur5e, SN = STATION.sentinel, HB = STATION.hub;

// Each shot says why the camera moves. Times follow T in motion.ts.
export const SHOTS: Shot[] = [
  // HERO - straight down on the contour map: the visitor drives the tank inside the circle
  { t: 0.0, f: "world", p: [HERO.x, 3.4, HERO.z + 0.02], lf: "world", l: [HERO.x, 0, HERO.z], fov: 30, shift: 0 },
  { t: T.cut - 0.001, f: "world", p: [HERO.x, 3.4, HERO.z + 0.02], lf: "world", l: [HERO.x, 0, HERO.z], fov: 30, shift: 0 },
  // the route starts in the same view the hero's way out ends in: low behind the driving tank
  { t: T.cut, f: "tank", p: CHASE.p, l: CHASE.l, fov: CHASE.fov, shift: 0 },
  // MENLO - third person behind the tank, down at the floor and looking up: the Asimov runs up like a giant in a film,
  // leaps and grabs for the tank with one hand (JJ). It comes and goes on the right, so it never stands behind the
  // text. The camera passes the lunge on the far side of the hand, then rises again
  { t: 1.22, f: "trail", p: [-0.75, 0.32, 0], lf: "trail", l: [0.5, 0.07, 0], fov: 38, shift: 0.08 },
  { t: ASIMOV.miss - 0.4, f: "trail", p: [-0.85, 0.1, 0.06], lf: "trail", l: [0.9, 0.3, 0.12], fov: 44, shift: 0.15 },
  { t: ASIMOV.miss - 0.28, f: "trail", p: [-0.84, 0.05, 0.14], lf: "world", l: [ASIMOV.x + 0.08, 0.42, ASIMOV.z + 0.8], fov: 40, shift: 0.16 },
  { t: ASIMOV.miss - 0.1, f: "trail", p: [-0.8, 0.04, 0.18], lf: "world", l: [ASIMOV.x + 0.08, 0.44, ASIMOV.z], fov: 42, shift: 0.16 },
  { t: ASIMOV.miss + 0.03, f: "trail", p: [-0.85, 0.06, 0.02], lf: "world", l: [ASIMOV.x + 0.16, 0.22, ASIMOV.z - 0.3], fov: 46, shift: 0.16 },
  { t: ASIMOV.miss + 0.17, f: "trail", p: [-0.85, 0.26, -0.1], lf: "trail", l: [0.65, 0.12, 0.04], fov: 42, shift: 0.17 },
  { t: 2.17, f: "trail", p: [-0.85, 0.42, 0.05], lf: "trail", l: [0.6, 0.1, 0], fov: 36, shift: 0.17 },
  // ... and swings out round the tank's right side, so the way to P-01 stays clear of the arm and keeps the tank in view
  { t: 2.42, f: "world", p: [U.x - 0.55, 0.62, U.z + 1.35], lf: "world", l: [U.x + 0.1, 0.2, U.z - 0.05], fov: 36, shift: 0.17 },
  // P-01 - crane up: the arm and the tank in one frame, the tank stops beside it
  { t: 2.62, f: "world", p: [U.x + 0.95, 0.8, U.z + 1.25], lf: "world", l: [U.x + 0.3, 0.28, U.z - 0.15], fov: 34, shift: 0.17 },
  { t: 2.98, f: "tank", p: [0.36, 0.26, 0.4], l: [0.06, 0.15, -0.02], fov: 30, shift: 0.17 },      // the reach
  { t: 3.3, f: "tank", p: [0.27, 0.17, 0.32], l: [0.05, 0.11, 0], fov: 28, shift: 0.16 },          // the fingers close on the base
  // the lift: arm, tank and platform in one frame; the tracks hang loose in the air
  { t: 3.6, f: "world", p: [U.x + 0.9, 0.5, U.z + 1.25], lf: "world", l: [U.x + 0.35, 0.18, U.z + 0.12], fov: 34, shift: 0.16 },
  { t: 4.25, f: "world", p: [U.x + 1.0, 0.46, U.z + 1.15], lf: "world", l: [U.x + 0.45, 0.12, U.z + 0.22], fov: 34, shift: 0.16 },
  // down the ramp, then the chase to P-02
  { t: 4.75, f: "world", p: [PL.x + 0.55, 0.32, PL.z + 0.85], lf: "tank", l: [0.2, 0.05, 0], fov: 32, shift: 0.16 },
  { t: 5.2, f: "orbit", p: [232, 1.05, 0.5], l: [0.45, 0.05, 0], fov: 34, shift: 0.16 },
  // P-02 - the camera comes round to the tank's left side, and the tank bursts open at once; then only a small drift
  // (it looks a little higher than the tank's middle: the raised LiDAR stays in view, the tracks use the space below)
  { t: 5.75, f: "orbit", p: [90, 0.86, 0.45], l: [0, 0.14, 0], fov: 32, shift: 0.17 },
  { t: 6.3, f: "orbit", p: [78, 1.1, 0.55], l: [0, 0.17, 0], fov: 32, shift: 0.17 },
  { t: 6.9, f: "orbit", p: [64, 1.1, 0.53], l: [0, 0.17, 0], fov: 32, shift: 0.17 },
  { t: 7.45, f: "orbit", p: [48, 0.7, 0.32], l: [0, 0.08, 0], fov: 32, shift: 0.17 },
  // NIGHT and SENTINEL - from the tank's left side, as it drives away into the dark, the camera rises, pulls out
  // and turns right towards the side the drone will come from, all in ONE move (JJ: a pull-out, a stop, then a pan
  // felt stiff): at the end it is the sensor camera, high and far behind the tank's right side, with the tank small at
  // the lower left of a wide frame; the path behind the tank (with the gap where the arm lifted it) stays out of it
  { t: 7.85, f: "orbit", p: [0, 0.85, 0.4], l: [0, 0.06, 0], fov: 33, shift: 0.17 },
  { t: 8.88, f: "world", p: SC, lf: "world", l: AIM3, fov: 38, shift: 0.17, lookPow: 2.2 },
  // ... the drone comes into the frame from the right; the camera turns onto it and locks on before it stops. From
  // here the camera only pans, tilts and zooms: it holds the drone at one place, right of the text, while it hovers
  // between the camera and the tank (the tank small below it) ...
  { t: T.droneClose - 0.04, f: "world", p: SC, lf: "drone", l: [0, 0, 0], fov: 34, shift: 0.17, lift: 0.07 },
  { t: T.droneOut, f: "world", p: SC, lf: "drone", l: [0, 0, 0], fov: 34, shift: 0.17, lift: 0.07 },
  // ... and as it flies off round and away up into the dark: the camera turns with it and zooms in, the tank leaves the
  // frame. The camera turns off on the way (T.camDrop); the 3D scene then rests during the flat run
  { t: T.camDrop, f: "world", p: SC, lf: "drone", l: [0, 0, 0], fov: 21, shift: 0.17, lift: 0.07 },
  { t: T.flat[0], f: "world", p: SC, lf: "drone", l: [0, 0, 0], fov: 19, shift: 0.17, lift: 0.07 },
  // DAY - a hard cut from the dive (its colour washed to paper) to the day (the camera starts here at once, under the
  // colour, T.flat[1]). JJ: after the cut the tank drives into the frame from the bottom left corner: a fixed camera ahead of the tank
  // and to its right, looking down the way to the notes; at the cut the tank is just out of the frame at the bottom
  // left, then drives in and away from the camera; the chase below takes over as it reaches the notes
  { t: T.flat[1], f: "world", p: [8.95, 0.5, 0.8], lf: "world", l: [10.7, 0.05, -0.55], fov: 38, shift: 0.16 },
  { t: T.runCut + 0.3, f: "world", p: [8.95, 0.5, 0.8], lf: "world", l: [10.7, 0.05, -0.55], fov: 38, shift: 0.16 },
  // P-06 - ... and comes down into the notes: a low chase, the cloud parts round the tank as it drives through
  { t: T.notesDepart + 0.3, f: "tank", p: [-0.55, 0.15, 0.32], l: [0.6, 0.13, 0], fov: 46, shift: 0.15 },
  { t: T.notesDepart + 1.2, f: "tank", p: [-0.5, 0.17, -0.3], l: [0.6, 0.15, 0], fov: 46, shift: 0.12 },
  // HUB - the camera swings round as it drives the last leg, then looks down on it, the trail behind it; the four
  // options sit in the bottom row of the screen
  { t: T.hubArrive - 0.3, f: "orbit", p: [300, 1.1, 0.5], l: [0, 0.08, 0], fov: 36, shift: 0.04 },
  { t: T.hubArrive + 0.25, f: "world", p: [HB.x + 1.05, 1.85, HB.z + 0.05], lf: "world", l: [HB.x + 0.2, 0.0, HB.z], fov: 36, shift: 0 },
  { t: T.end, f: "world", p: [HB.x + 1.03, 1.87, HB.z + 0.05], lf: "world", l: [HB.x + 0.2, 0.0, HB.z], fov: 36, shift: 0 },
];

const tankMat = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);

// the real clock of this frame (CameraRig sets it): the drone's live hover motion uses it (droneFlight.ts)
let clock = 0;
const OFF = new THREE.Vector3();

function toWorld(frame: Frame | "drone", v: [number, number, number], t: number, out: THREE.Vector3) {
  if (frame === "world") return out.set(...v);
  if (frame === "drone") return droneAt(t, clock, out).p.add(OFF.set(...v));
  const pose = t >= T.hubArrive ? live.hubPose : { ...poseAt(t) };   // at the hub the visitor drives: ride on the real tank
  if (frame === "trail") { let th = 0; for (let i = 0; i < 8; i++) th += poseAt(t - i * 0.025).th / 8; pose.th = th; }
  tankMat.compose(new THREE.Vector3(pose.x, groundY(pose.x, pose.z), pose.z), tmpQ.setFromAxisAngle(Y, pose.th), new THREE.Vector3(1, 1, 1));
  if (frame === "orbit") {
    const a = (v[0] * Math.PI) / 180;
    return out.set(Math.cos(a) * v[1], v[2], -Math.sin(a) * v[1]).applyMatrix4(tankMat);
  }
  return out.set(...v).applyMatrix4(tankMat);
}

const ease = (u: number) => u * u * (3 - 2 * u);
const A = new THREE.Vector3(), B = new THREE.Vector3(), LA = new THREE.Vector3(), LB = new THREE.Vector3();
const lift = (s: Shot) => s.lift ?? 0;

/** Camera target at scroll time t: position, look point, fov, shift, lift. */
export function shotAt(t: number) {
  let i = SHOTS.findIndex((s) => s.t > t) - 1;
  if (i < 0) i = t < SHOTS[0].t ? 0 : SHOTS.length - 2;
  i = Math.min(i, SHOTS.length - 2);
  const a = SHOTS[i], b = SHOTS[i + 1];
  const u = ease(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  const pos = new THREE.Vector3(), look = new THREE.Vector3();
  if (a.f === "orbit" && b.f === "orbit") {                 // interpolate the orbit itself, not the chord
    toWorld("orbit", [a.p[0] + (b.p[0] - a.p[0]) * u, a.p[1] + (b.p[1] - a.p[1]) * u, a.p[2] + (b.p[2] - a.p[2]) * u], t, pos);
  } else {
    toWorld(a.f, a.p, t, A); toWorld(b.f, b.p, t, B); pos.copy(A).lerp(B, u);
  }
  // (lookPow: the aim turns later in the move than the camera travels, e.g. while the camera is still near its subject)
  toWorld(a.lf ?? "tank", a.l, t, LA); toWorld(b.lf ?? "tank", b.l, t, LB); look.copy(LA).lerp(LB, b.lookPow ? Math.pow(u, b.lookPow) : u);
  return { pos, look, fov: a.fov + (b.fov - a.fov) * u, shift: a.shift + (b.shift - a.shift) * u, lift: lift(a) + (lift(b) - lift(a)) * u };
}

/** 1 while the camera holds the drone (SENTINEL): the look point then follows it with no lag. It comes in over the
 *  last part of the turn onto the drone, so the hand-over from the damped follow has no jump. */
function droneLock(t: number) {
  return t > T.flat[0] ? 0 : THREE.MathUtils.smoothstep(t, T.droneClose - 0.2, T.droneClose - 0.04);
}

/** How fast the shot turns and moves at t (rad per screen; a move counts as its size over the viewing distance). The
 *  scroll warp (warp.ts) reads it, so a fast camera move gets more scroll. */
export function shotRate(t: number) {
  const h = 0.01, a = shotAt(t - h), b = shotAt(t + h);
  const da = a.look.clone().sub(a.pos), db = b.look.clone().sub(b.pos);
  const dist = Math.max(0.2, (da.length() + db.length()) / 2);
  return (da.angleTo(db) + a.pos.distanceTo(b.pos) / dist) / (2 * h);
}

export default function CameraRig({ progress, orbitExtra }: { progress: React.RefObject<number>; orbitExtra: React.RefObject<number> }) {
  const { camera, size } = useThree();
  const cur = useRef<{ pos: THREE.Vector3; look: THREE.Vector3; up: THREE.Vector3; fov: number; shift: number; lift: number } | null>(null);
  const prev = useRef(0);
  const calm = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  // phone: top of the P-02 text panel (fixed at the bottom; its height depends on the text), measured on resize
  const p02Top = useRef(0);
  // phone start screen: the free band between the title (sticky: its css top + height) and the joystick (fixed)
  const heroBand = useRef<[number, number] | null>(null);
  useEffect(() => {
    const m = () => {
      p02Top.current = document.querySelector('[data-panel="p02"]')?.getBoundingClientRect().top ?? size.height * 0.6;
      const h1 = document.querySelector<HTMLElement>(".hero .huge"), pad = document.querySelector(".hero-pad")?.getBoundingClientRect();
      heroBand.current = h1 && pad?.height ? [parseFloat(getComputedStyle(h1).top) + h1.offsetHeight, pad.top] : null;
    };
    m(); document.fonts?.ready.then(m);
  }, [size.width, size.height]);
  useFrame((state, dtRaw) => {
    const dt = Math.min(0.05, dtRaw);
    const t = progress.current ?? 0;
    clock = state.clock.elapsedTime;                          // the same clock as Drone.tsx in this frame
    const want = { ...shotAt(t), up: new THREE.Vector3(0, 1, 0) };
    // the giant's steps shake the floor camera a little, more as it comes near
    for (const [i, l] of play.lands.entries()) {
      const u = t - ASIMOV.miss - l;
      if (u > 0 && u < 0.08 && !calm) want.pos.y += 0.004 * (i + 1) * Math.exp(-u / 0.018) * Math.sin(u * 260);
    }
    let heroTop = 0;                                          // 1 while the hero's top view is on screen
    if (t < T.cut) {
      // HERO: straight down on the map. On the way out (T.heroOut .. T.cut) the map first turns so the tank points up
      // the screen, then the camera comes down behind it into the chase view. It is the same move from every point of
      // the circle, and it ends in the view the route starts with.
      const h = live.heroPose;
      const a = THREE.MathUtils.smoothstep(t, T.heroOut, T.heroOut + 0.15), b = THREE.MathUtils.smoothstep(t, T.heroOut + 0.12, T.cut);
      const upAng = Math.PI / 2 + Math.atan2(Math.sin(h.th - Math.PI / 2), Math.cos(h.th - Math.PI / 2)) * a;
      const upH = new THREE.Vector3(Math.cos(upAng), 0, -Math.sin(upAng));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(h.x, groundY(h.x, h.z), h.z), new THREE.Quaternion().setFromAxisAngle(Y, h.th), new THREE.Vector3(1, 1, 1));
      const cp = new THREE.Vector3(...CHASE.p).applyMatrix4(m), cl = new THREE.Vector3(...CHASE.l).applyMatrix4(m);
      // the top view follows the tank a little on the way out, so the descent ends right behind it
      const top = new THREE.Vector3(HERO.x, -STEP.h, HERO.z).lerp(new THREE.Vector3(h.x, -STEP.h, h.z), a);
      want.pos.set(top.x, 3.4, top.z).lerp(cp, b);
      want.look.copy(top).lerp(cl, b);
      want.up.copy(upH).lerp(Y, b).normalize();
      want.fov = 30 + (CHASE.fov - 30) * b; want.shift = 0; want.lift = 0;
      heroTop = 1 - b;
    }
    // the hand-over from the hero to the route: the world jumps (the hero area is elsewhere), so carry the camera's
    // own state over with the tank; the view stays the same
    const crossed = (prev.current < T.cut) !== (t < T.cut);
    if (crossed && cur.current) {
      const h = live.heroPose, r = poseAt(T.cut);
      const toM = (x: number, z: number, th: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(Y, th), new THREE.Vector3(1, 1, 1));
      const M = t >= T.cut ? toM(r.x, r.z, r.th).multiply(toM(h.x, h.z, h.th).invert()) : toM(h.x, h.z, h.th).multiply(toM(r.x, r.z, r.th).invert());
      cur.current.pos.applyMatrix4(M); cur.current.look.applyMatrix4(M);
    }
    prev.current = t;
    // phone: the portrait view is narrow, so a look point ahead of the subject puts the tank at the screen edge;
    // pull the look point part of the way to the tank (desktop keeps the shot as written)
    const lock = droneLock(t);
    const up = THREE.MathUtils.smoothstep(t, 1.3, 1.5) * (1 - THREE.MathUtils.smoothstep(t, ASIMOV.miss, ASIMOV.miss + 0.12));   // (Menlo: the Asimov is the subject)
    if (size.width < 720 && t >= T.cut) { const pose = poseAt(t); want.look.lerp(new THREE.Vector3(pose.x, 0.08, pose.z), (0.6 - 0.25 * burst(t)) * (1 - lock) * (1 - 0.75 * up)); }   // (0.35 in P-02's burst: its fit below was measured with it)
    // narrow screens: step back on the hero area, and at the hub so the tank fits above the options
    // (phone start screen: the circle's size fits the band between the title and the joystick, 36 px clear of each)
    const band = size.width < 720 && heroTop > 0 ? heroBand.current : null;
    if (band) {
      const r = Math.min((band[1] - band[0]) / 2 - 36, size.width / 2 - 40);
      const dist = (HERO.r * size.height / 2) / (Math.tan(THREE.MathUtils.degToRad(30 * 1.35) / 2) * r);
      want.pos.sub(want.look).multiplyScalar(1 + (dist / (3.4 + STEP.h) - 1) * heroTop).add(want.look);
    } else if (size.width / size.height < 0.9 && (t > T.hubArrive - 0.4 || heroTop > 0)) {
      const u = t < T.cut ? heroTop : Math.min(1, (t - (T.hubArrive - 0.4)) / 0.4);
      want.pos.sub(want.look).multiplyScalar(1 + 0.45 * u).add(want.look);
    }
    // phone, along the route: step back 30 % (the portrait view is narrow, so the close shots cut the tank at the
    // edges); eased in after the hero, and handed over to the P-02 fit, SENTINEL's drone lock and the hub's own step back
    if (size.width < 720 && t > T.cut) {
      const hubU = THREE.MathUtils.clamp((t - (T.hubArrive - 0.4)) / 0.4, 0, 1);
      const f = 0.3 * THREE.MathUtils.smoothstep(t, T.cut, 1.4) * (1 - lock) * (1 - hubU) * (1 - burst(t)) * (1 - up);
      want.pos.sub(want.look).multiplyScalar(1 + f).add(want.look);
    }
    // phone, P-02 exploded view: step back until the parts fit between the top bar (44 px) and the text panel. At full
    // burst the parts need about 0.63 x 0.52 screen heights, and sit 4 % of the width left of the middle (measured
    // 2026-12-03 on 390 x 844, 375 x 667 and 360 x 640)
    const bu = size.width < 720 ? burst(t) : 0;
    if (bu > 0) {
      const s = Math.min(1, (p02Top.current - 52) / (0.63 * size.height), (size.width - 2 * 24) / (0.52 * size.height));
      want.pos.sub(want.look).multiplyScalar(1 + (1 / s - 1) * bu).add(want.look);
    }
    if (!cur.current) cur.current = { pos: want.pos.clone(), look: want.look.clone(), up: want.up.clone(), fov: want.fov, shift: want.shift, lift: want.lift };
    // the 3D scene starts again after the flat run (FlatRun.tsx): the camera starts on its new shot at once
    const snap = live.camSnap || (process.env.NODE_ENV !== "production" && (window as unknown as { __snap?: boolean }).__snap);   // (__snap: checks only)
    live.camSnap = false;
    const c = cur.current, k = snap ? 1 : 1 - Math.exp(-dt * 12);   // a short follow: the view keeps up with the scroll
    c.pos.lerp(want.pos, k); c.look.lerp(want.look, k); c.up.lerp(want.up, k).normalize();
    c.fov += (want.fov - c.fov) * k; c.shift += (want.shift - c.shift) * k; c.lift += (want.lift - c.lift) * k;
    // SENTINEL: locked on the drone (no lag; the shift and lift too, so its place on the screen does not move)
    c.look.lerp(want.look, lock); c.shift += (want.shift - c.shift) * lock; c.lift += (want.lift - c.lift) * lock;
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.copy(c.pos);
    cam.up.copy(c.up);
    cam.lookAt(c.look);
    const phone = size.width < 720;
    cam.fov = phone ? c.fov * 1.35 : c.fov;
    // shift the view: subject to the right of the text (desktop) or into the top part (phone)
    // (phone, SENTINEL's drone track: "lift" puts the drone lower and a little to the right, below the verdict, with
    // the tank in view at the left)
    // (short phones: while lift is on, the drone stays at least 290 px down, so its box label stays under the verdict)
    if (phone) {
      const oy = size.height * (c.shift * 1.3 - c.lift), cap = size.height / 2 - 290;
      let y = c.lift > 0 && oy > cap ? oy + (cap - oy) * Math.min(1, c.lift / 0.07) : oy;
      if (bu > 0) y += (size.height / 2 - (44 + p02Top.current) / 2 - y) * bu;   // (P-02: the parts in the middle of the free space)
      if (band) y += (size.height / 2 - (band[0] + band[1]) / 2) * heroTop;        // (start screen: the circle in the middle of its band)
      cam.setViewOffset(size.width, size.height, -size.width * (c.lift * 1.7 + 0.04 * bu), y, size.width, size.height);
    }
    else cam.setViewOffset(size.width, size.height, -size.width * c.shift, size.height * c.lift, size.width, size.height);
    cam.updateProjectionMatrix();
    live.focus.x = size.width / 2 - (cam.view?.offsetX ?? 0); live.focus.y = size.height / 2 - (cam.view?.offsetY ?? 0);
  });
  return null;
}
