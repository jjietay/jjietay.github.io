// Tank motion over the scroll story. Units: t in screens (1 screen = one viewport height of scroll), metres, radians.
// World (three.js): ground = XZ plane, +Y up. Heading theta = rotation about +Y; theta = 0 faces +X, theta > 0 turns left.
//
// The story has one idea: a robot SEES, PLANS and MOVES. Every move of the tank shows one of the three:
//   move  - its tracks leave two lines (beats/TrackPrints), so the floor keeps the trip (hidden in the shot after P-02)
// The page scrolls from t = 0 to t = T.end. Plan: site-data/scene-script.md
//
// The route is a list of STOPS. Between two stops the tank either PIVOTS in place (skid steer: same position, new
// heading) or DRIVES. A drive can pass through VIA points without stopping (the tank keeps its speed through them).
// The path of a drive is a chain of Hermite curves whose end tangents follow the headings, so it arcs like a real
// tracked vehicle. The tank moves along the path BY ARC LENGTH, so equal scroll gives equal distance: it accelerates
// out of the stop ("launch"), cruises at one constant speed, and brakes into the next stop ("brake"). A short brake is
// a hard stop. "rev" drives backwards.
//
// The HERO (t < T.cut) is not on the route: it is a separate drive area on a contour map (beats/HeroMap), where the
// visitor drives the tank with W A S D. Driving out of its circle, or scrolling down, CUTS to the first route shot.
//
// Scroll: the page maps scroll to story time through a warp (three/warp.ts): fast moves get more scroll, so one wheel
// step always moves the scene by about the same amount, and nothing quick is skipped.
//
// SENTINEL -> the FLAT RUN -> P-06: at SENTINEL the camera turns off (T.camDrop), and one flat 2D screen runs ST
// Engineering (components/FlatRun.tsx); the 3D scene does not render then (T.flat), so the tank moves on out of sight.
// The run dives into one drone burst until its colour fills the screen; then a hard cut to the day, where the tank
// drives on into the notes of P-06.
//
// P-01: the UR5e lifts the tank by the base of its LiDAR and puts it down on a platform ("carry" move: the arm holds
// the tank, Tank.tsx hangs it from the gripper). The platform has a ramp; groundY() gives the floor height.

export type Pose = { x: number; z: number; th: number };
type Key = {
  t: number; x: number; z: number; th: number;
  via?: boolean;     // a point the drive passes through without a stop (its t is set from the drive's speed profile)
  v0?: number;       // the speed (m per screen) the drive OUT of this key starts with (default 0)
  launch?: number;   // part of the next drive (or pivot) spent accelerating out of this stop (0..0.5), default 0.32
  brake?: number;    // part of the drive INTO this stop spent braking (0..0.5), default 0.32
  rev?: boolean;     // the drive INTO this key goes backwards
  carry?: boolean;   // the move INTO this key is the arm carrying the tank (no track prints; Tank.tsx follows the arm)
};

const deg = (d: number) => (d * Math.PI) / 180;

/** Named times of the story (screens). Station components read these, so the whole page keeps one clock. */
export const T = {
  heroOut: 0.55,        // the hero's way out: the tank drives straight on, the camera comes down behind it
  cut: 1.0,             // the hero ends; the route starts from the same view behind the tank (no visible jump)
  p01Arrive: 2.6,       // stops at the UR5e
  // the arm (Ur5eStation): reach, open round the LiDAR base, close, lift, carry, put down, let go, back
  arm: { ready: 2.65, above: 2.95, around: 3.2, closed: 3.33, lift: 3.6, carry: 3.95, place: 4.2, open: 4.28, retreat: 4.45, home: 4.75 },
  p02Arrive: 5.5,
  burstOut: 5.75,       // P-02: exploded view as soon as the camera reaches the tank's left side
  burstBack: 6.9,       // parts fly back (0.5 screens), then the wires go back in
  wiresIn: [7.4, 7.57] as const,
  p02Depart: 7.6,
  nightStart: 7.65,     // the tank drives into the dark: SENTINEL
  nightFull: 8.25,
  sentinelArrive: 8.45,
  // the drone (droneFlight.ts): the sensor camera locks on it from droneClose and tracks it to the camera off
  droneSeen: 8.5,       // the drone flies into the frame while the camera still pulls out and turns (JJ: no wait)
  droneClose: 9.05,      // it brakes into a hover between the camera and the tank: SENTINEL says DETECTED (camera, RF, audio)
  droneOut: 9.6,        // it flies off round and away up into the dark; the camera turns with it, the tank leaves the frame
  sentinelSensors: [8.55, 10.3] as const, // the sensors listen from the tank's arrival; they pick the drone up as it comes in
  camDrop: 10.0,        // the camera turns off like an old monitor (SentinelHud.tsx); RF and audio hold DETECTED
  // THE FLAT RUN (components/FlatRun.tsx): the 3D view is off and paused; one flat 2D screen runs ST Engineering, then
  // the dive into one drone burst, which ends with the burst's colour over the whole screen; then a hard cut to 3D
  flat: [10.3, 13.7] as const,     // the 3D scene does not render between these times (it starts again under the colour)
  crtOn: [10.6, 10.84] as const,   // the screen comes back on: the RF spectrogram, flat (scroll = signal time)
  dive: [12.7, 13.76] as const,    // the spectrogram bends like the inside of a cylinder; the burst comes to the middle while the zoom rushes into it
  runCut: 13.8,         // hard cut (one frame) from the burst's colour (washed to paper) to the 3D day: the tank drives on
  dayStart: 13.45,
  dayFull: 13.68,
  notesGo: 13.2,        // the tank sets off towards P-06 out of sight: at the cut it already drives, the notes ahead
  notesDepart: 14.0,    // P-06: drives through the cloud of notes, without a stop, on to the hub
  hubArrive: 16.4,      // parks at the end of its own trail
  end: 17.1,
};

/** Hero drive area: centre of the contour map, radius of the circle the visitor drives out of. */
export const HERO = { x: -3.2, z: 0.0, r: 0.75 };
/** Hero way out (T.heroOut .. T.cut): the tank drives straight on at the route's first speed (m per unit of t). */
export const HERO_OUT_SPEED = 1.3;
/** The chase view behind the tank (tank frame) that the hero's way out ends in and the route starts from. */
export const CHASE = { p: [-0.72, 0.4, 0] as [number, number, number], l: [0.42, 0.03, 0] as [number, number, number], fov: 34 };

/** P-01 platform (metres, world): the arm puts the tank down on it; a ramp runs down from its +x edge. */
/** P-01: the world has two levels. Level 2 starts where the old platform stood: the corner x > STEP.x0, z > STEP.z
 *  (in front of the tank and to its right, where the arm puts it down), and everything beyond x > STEP.x1. Level 1
 *  (STEP.h lower) is the rest: the start, the drive to the UR5e, and the arm itself. A solid wall runs along the edge. */
export const STEP = { h: 0.16, x0: 2.25, z: 0.1, x1: 2.75 };
export const PLACE = { x: 2.45, z: 0.3 };

/** Floor height under a point: level 1 (-STEP.h) or level 2 (0). */
export function groundY(x: number, z: number) {
  return (x > STEP.x0 && z > STEP.z) || x > STEP.x1 ? 0 : -STEP.h;
}

// The route. Each comment says what the move means.
const KEYS: Key[] = [
  { t: T.cut, x: -1.9, z: -2.75, th: deg(0), v0: HERO_OUT_SPEED, launch: 0.2 }, // after the hero: already driving (same speed)
  { t: 0, x: -1.3, z: -2.75, th: deg(0), via: true },                // MENLO: turns right ...
  { t: 0, x: -0.62, z: -2.1, th: deg(-84), via: true },              // ... and the Asimov runs up to it like a giant ...
  { t: 0, x: -0.54, z: -0.72, th: deg(-86), via: true },             // ... it drives straight at it, the Asimov leaps ...
  { t: 0, x: -0.15, z: -0.08, th: deg(-6), via: true },              // ... and swerves left at the last moment, just past its hand
  { t: T.p01Arrive, x: 1.9, z: 0.0, th: deg(0), brake: 0.32 },      // P-01: drives to the UR5e and stops
  { t: T.arm.closed, x: 1.9, z: 0.0, th: deg(0) },                  // ... the arm reaches and closes on the LiDAR base
  { t: T.arm.place, x: PLACE.x, z: PLACE.z, th: deg(0), carry: true }, // ... lifts the tank up the step onto level 2
  { t: 4.42, x: PLACE.x, z: PLACE.z, th: deg(0), launch: 0.3 },     // ... lets go; the tank drives on, on level 2
  { t: 0, x: 3.1, z: PLACE.z, th: deg(0), via: true },               // 6
  { t: T.p02Arrive, x: 3.9, z: 0.3, th: deg(-6), brake: 0.3 },      // P-02
  { t: T.p02Depart, x: 3.9, z: 0.3, th: deg(-6), launch: 0.3 },     // ... burst, parts back
  { t: T.sentinelArrive, x: 5.15, z: -0.05, th: deg(-8), brake: 0.4 }, // drives into the night; stops, listens
  { t: T.flat[0] + 0.15, x: 5.15, z: -0.05, th: deg(-8), launch: 0.4 }, // ... the drone comes, SENTINEL decides
  { t: T.flat[0] + 0.7, x: 8.4, z: 0.0, th: deg(0), brake: 0.4 },     // (out of sight: the flat run covers the screen)
  { t: T.notesGo, x: 8.4, z: 0.0, th: deg(0), launch: 0.3 },        // ... it sets off under the colour of the dive
  { t: 0, x: 10.3, z: -0.58, th: deg(18), via: true },              // on to P-06 ...
  { t: 0, x: 11.9, z: -1.05, th: deg(22), via: true },              // P-06: through the middle of the notes cloud ...
  { t: T.hubArrive, x: 13.35, z: 0.0, th: deg(0), brake: 0.42 },    // ... on to the hub: parks at the end of its trail
  { t: T.end, x: 13.35, z: 0.0, th: deg(0) },                       // 16
];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (u: number) => { u = clamp01(u); return u * u * (3 - 2 * u); };

// Speed profile of one move, as the fraction s (0..1) of the path done at the time fraction u (0..1).
// Speed rises with a smoothstep over `la`, stays at cruise, falls with a smoothstep over `lb` (no jerk at the ends).
// I(x) = integral of the smoothstep 3x^2 - 2x^3 from 0 to x.
const I = (x: number) => x * x * x - (x * x * x * x) / 2;
// v0 = the speed at u = 0 (in path lengths per move): a drive can start out of a running one.
function profile(u: number, la: number, lb: number, v0 = 0) {
  const vmax = (1 - (la * v0) / 2) / (1 - (la + lb) / 2);
  if (u < la) return v0 * u + (vmax - v0) * la * I(u / la);
  if (u > 1 - lb) return 1 - vmax * lb * I((1 - u) / lb);
  return (la * v0) / 2 + vmax * (la / 2 + (u - la));
}

function hermite(p0: number, p1: number, m0: number, m1: number, s: number) {
  const s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * p1 + (s3 - s2) * m1;
}

// ---- drives: sampled once, then walked by arc length ----
type Drive = { a: number; b: number; la: number; lb: number; v0: number; rev: boolean; xs: Float64Array; zs: Float64Array; ths: Float64Array; arc: Float64Array; L: number };
const SAMPLES = 160;    // per Hermite piece

function buildDrive(a: number, b: number): Drive {
  const xs: number[] = [], zs: number[] = [], ths: number[] = [], arc: number[] = [];
  const rev = !!KEYS[b].rev;
  const dir = rev ? -1 : 1;                               // backwards: the path runs against the heading
  for (let i = a; i < b; i++) {
    const p = KEYS[i], q = KEYS[i + 1];
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    const m = d * 1.15;                                   // tangent length: a natural arc
    const fa = { x: dir * Math.cos(p.th), z: -dir * Math.sin(p.th) }, fb = { x: dir * Math.cos(q.th), z: -dir * Math.sin(q.th) };
    for (let k = i === a ? 0 : 1; k <= SAMPLES; k++) {
      const s = k / SAMPLES;
      const x = hermite(p.x, q.x, fa.x * m, fb.x * m, s), z = hermite(p.z, q.z, fa.z * m, fb.z * m, s);
      if (xs.length) arc.push(arc[arc.length - 1] + Math.hypot(x - xs[xs.length - 1], z - zs[zs.length - 1])); else arc.push(0);
      xs.push(x); zs.push(z);
    }
  }
  // heading: along the path (backwards: against it); the ends keep the keys' own headings
  for (let i = 0; i < xs.length; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(xs.length - 1, i + 1);
    ths.push(Math.atan2(-(zs[i1] - zs[i0]), xs[i1] - xs[i0]) + (rev ? Math.PI : 0));
  }
  ths[0] = KEYS[a].th; ths[ths.length - 1] = KEYS[b].th;
  for (let i = 1; i < ths.length; i++) ths[i] = ths[i - 1] + wrap(ths[i] - ths[i - 1]);   // unwrap
  return {
    a, b, la: KEYS[a].launch ?? 0.32, lb: KEYS[b].brake ?? 0.32, rev,
    v0: ((KEYS[a].v0 ?? 0) * (KEYS[b].t - KEYS[a].t)) / arc[arc.length - 1],
    xs: Float64Array.from(xs), zs: Float64Array.from(zs), ths: Float64Array.from(ths), arc: Float64Array.from(arc), L: arc[arc.length - 1],
  };
}

function walk(dr: Drive, dist: number): Pose {
  const { arc } = dr;
  let lo = 0, hi = arc.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arc[m] <= dist) lo = m; else hi = m; }
  const f = clamp01((dist - arc[lo]) / Math.max(1e-9, arc[hi] - arc[lo]));
  return { x: dr.xs[lo] + (dr.xs[hi] - dr.xs[lo]) * f, z: dr.zs[lo] + (dr.zs[hi] - dr.zs[lo]) * f, th: dr.ths[lo] + (dr.ths[hi] - dr.ths[lo]) * f };
}

// stops (keys that are not via points) and the moves between them
const STOPS = KEYS.map((k, i) => (k.via ? -1 : i)).filter((i) => i >= 0);
type Move = { a: number; b: number; drive: Drive | null };
const MOVES: Move[] = [];
for (let j = 0; j < STOPS.length - 1; j++) {
  const a = STOPS[j], b = STOPS[j + 1];
  const moves = !KEYS[b].carry && (Math.hypot(KEYS[b].x - KEYS[a].x, KEYS[b].z - KEYS[a].z) > 1e-4 || b - a > 1);
  MOVES.push({ a, b, drive: moves ? buildDrive(a, b) : null });
}
// a via point's time: when the drive's profile reaches its arc length
for (const mv of MOVES) {
  if (!mv.drive || mv.b - mv.a < 2) continue;
  const dr = mv.drive, A = KEYS[mv.a], B = KEYS[mv.b];
  for (let i = mv.a + 1; i < mv.b; i++) {
    const k = KEYS[i];
    let best = 0, bestD = Infinity;
    for (let n = 0; n < dr.xs.length; n++) { const d = Math.hypot(dr.xs[n] - k.x, dr.zs[n] - k.z); if (d < bestD) { bestD = d; best = n; } }
    const target = dr.arc[best] / dr.L;
    let lo = 0, hi = 1;
    for (let it = 0; it < 40; it++) { const m = (lo + hi) / 2; if (profile(m, dr.la, dr.lb, dr.v0) < target) lo = m; else hi = m; }
    k.t = A.t + (B.t - A.t) * lo;
  }
}

/** The route keys (via points carry the time the tank passes them). */
export const ROUTE: readonly Key[] = KEYS;

/** Pose of the tank at scroll time t. */
export function poseAt(t: number): Pose {
  const k = KEYS;
  if (t <= k[0].t) return { x: k[0].x, z: k[0].z, th: k[0].th };
  for (const mv of MOVES) {
    const a = k[mv.a], b = k[mv.b];
    if (t > b.t) continue;
    const u = clamp01((t - a.t) / Math.max(1e-6, b.t - a.t));
    if (b.carry) {                                        // in the arm: a straight line (Tank.tsx hangs it from the gripper)
      const s = smooth(u);
      return { x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s, th: a.th + wrap(b.th - a.th) * s };
    }
    if (!mv.drive) {                                      // hold, or pivot in place (skid steer)
      const s = profile(u, a.launch ?? 0.4, b.brake ?? 0.4);
      return { x: a.x, z: a.z, th: a.th + wrap(b.th - a.th) * s };
    }
    const dr = mv.drive;
    return walk(dr, profile(u, dr.la, dr.lb, dr.v0) * dr.L);
  }
  const l = k[k.length - 1];
  return { x: l.x, z: l.z, th: l.th };
}

// station anchors (where things are built), in world coordinates
export const STATION = {
  ur5e: KEYS[5],
  tank: KEYS[10],
  sentinel: KEYS[12],
  notes: KEYS[17],
  hub: KEYS[18],
};

/** Menlo: where the Asimov lands (it faces the tank as it comes, -z) and when its hand misses the tank. */
export const ASIMOV = { x: -0.5, z: 0.5, th: Math.PI / 2, miss: KEYS[4].t - 0.06 };

/** Hub: the four destinations, in the bottom row of the screen (left to right). The tank turns to the one the pointer
 *  is on and drives off towards the one clicked (three/Hub.tsx finds the floor point above each option). */
export const HUB_DEST = ["Projects", "Resume", "Creative", "Hobbies"] as const;

/** Night amount: 0 day, 1 night (SENTINEL, and the flat run after it). The tank drives into the dark; the day comes
 *  back under the colour at the end of the flat run's dive. */
export function darkness(t: number) {
  return smooth((t - T.nightStart) / (T.nightFull - T.nightStart)) * (1 - smooth((t - T.dayStart) / (T.dayFull - T.dayStart)));
}

/** Burst amount for P-02 (0 assembled, 1 exploded), with an overshoot on the way out. */
export function burst(t: number) {
  const u = clamp01((t - T.burstOut) / 0.55), v = clamp01((t - T.burstBack) / 0.5);
  const out = u < 1 ? 1 - Math.pow(1 - u, 3) + Math.sin(u * Math.PI) * 0.12 : 1;
  return out * (1 - (v * v * (3 - 2 * v)));
}

/** Speed of the tank along the route (m and rad per screen) at t, from a small finite difference. */
export function routeRate(t: number) {
  const h = 0.004, a = poseAt(t - h), b = poseAt(t + h);
  return { v: Math.hypot(b.x - a.x, b.z - a.z) / (2 * h), w: Math.abs(wrap(b.th - a.th)) / (2 * h) };
}
