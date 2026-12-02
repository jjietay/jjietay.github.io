// P-03 SENTINEL: the flight of the DJI Mini 3 Pro, as one function of story time (and of the real clock, for the
// small hover motion). Drone.tsx draws the drone at this pose, and CameraRig.tsx locks the sensor camera's look point
// on the same pose in the same frame (both call droneAt with the same t and clock), so the drone stays at one place on
// the screen with no lag. The scroll warp (warp.ts) reads the camera's turn rate through it too.
//
// The beats (T in motion.ts):
//   .. droneSeen             the tank stops; the camera pulls out and up to the sensor camera, high and far behind
//                            the tank's right side: the tank is small in a wide frame
//   droneSeen .. droneClose  the drone comes into that frame from out of it (the right), on a curve, and brakes into
//                            a hover between the camera and the tank: near and large, the tank small below it
//   droneClose .. droneOut   it hovers: a slow drift round its point with scroll, plus a small live drift, bob and yaw
//   droneOut .. flat[0]      it flies off round to the right and away up into the dark; the camera turns with it and
//                            zooms in, and the tank leaves the frame. The camera turns off at T.camDrop on the way.
import * as THREE from "three";
import { STATION, T } from "./motion";

const S = STATION.sentinel;
const TANK = new THREE.Vector3(S.x, 0.1, S.z);

/** The sensor camera: a fixed point high and far behind the tank's right side (a pan / tilt / zoom camera on a mast). */
export const SENSOR_CAM = new THREE.Vector3(S.x - 2.35, 1.95, S.z + 3.5);

// points of the flight are given as (azimuth to the right, elevation above the horizontal, distance) from the sensor
// camera, with azimuth 0 towards the tank, so the turns of the camera are easy to set
const FWD = TANK.clone().sub(SENSOR_CAM).setY(0).normalize();
const RIGHT = new THREE.Vector3(-FWD.z, 0, FWD.x);
export function cs(az: number, el: number, d: number) {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  return SENSOR_CAM.clone()
    .addScaledVector(FWD, Math.cos(a) * Math.cos(e) * d)
    .addScaledVector(RIGHT, Math.sin(a) * Math.cos(e) * d)
    .add(new THREE.Vector3(0, Math.sin(e) * d, 0));
}
// (the tank is at about azimuth 0, elevation -24 degrees, 4.5 m)
/** Where the drone hovers: between the camera and the tank, up and to the right of it as the camera sees it. */
const HOVER = cs(12, -12, 1.8);

// the nose (-z of the model) to a direction in the world
const yawTo = (d: THREE.Vector3) => Math.atan2(-d.x, -d.z);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// while it hovers it watches the tank, turned a little towards the camera (so its gimbal camera shows)
const WATCH = yawTo(TANK.clone().sub(HOVER)) + wrap(yawTo(SENSOR_CAM.clone().sub(HOVER)) - yawTo(TANK.clone().sub(HOVER))) * 0.55;

// the slow hover drift (story time, u = 0..1 over the hover): round its point, sideways, up and down and in and out;
// it starts and ends at rest on the hover point
function drift(u: number, out: THREE.Vector3) {
  const w = Math.sin(Math.PI * u);                         // 0 at both ends
  return out.set(0, 0.035 * w * Math.sin(3 * Math.PI * u), 0)
    .addScaledVector(RIGHT, 0.07 * w * Math.sin(2 * Math.PI * u))
    .addScaledVector(FWD, 0.06 * w * w * Math.cos(Math.PI * u));
}

// fly-in: from out of the frame on the right, a curve in, and a brake into the hover
// (it starts just past the right edge of the frame the camera has at T.droneSeen, while it still turns: it comes into
// the view at once)
const IN = new THREE.CatmullRomCurve3([cs(25, -14, 3.7), cs(21, -12, 3.0), cs(16, -11, 2.3), HOVER.clone()], false, "centripetal");
// fly-off: it banks away to the right, speeds up, and goes round and away up into the dark
const OUT = new THREE.CatmullRomCurve3([HOVER.clone(), cs(21, -10, 1.95), cs(34, -5, 2.6), cs(45, 1, 3.9), cs(52, 5, 6.2), cs(56, 7, 9.5)], false, "centripetal");
// fly-in: a short launch, a fast cruise, then a long brake into the hover
const flyIn = (u: number, la = 0.12, lb = 0.55) => {
  const v = 1 / (1 - (la + lb) / 2);
  if (u < la) return (v * u * u) / (2 * la);
  if (u > 1 - lb) { const r = 1 - u; return 1 - (v * r * r) / (2 * lb); }
  return v * (u - la / 2);
};
// fly-off: it speeds up from rest over the first half, then keeps its speed (no jump in speed)
const launch = (u: number, a = 0.5) => (u < a ? (u * u) / (2 * a) : u - a / 2) / (1 - a / 2);

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

/** The drone at story time t and real time `time` (seconds): position (written into `out`) and yaw. */
export function droneAt(t: number, time = 0, out = new THREE.Vector3()) {
  let yaw: number;
  if (t <= T.droneClose) {
    const u = THREE.MathUtils.clamp((t - T.droneSeen) / (T.droneClose - T.droneSeen), 0, 1), s = flyIn(u);
    IN.getPointAt(s, out);
    const travel = yawTo(IN.getTangentAt(Math.min(0.999, s), tmp));
    yaw = travel + wrap(WATCH - travel) * THREE.MathUtils.smoothstep(s, 0.55, 1);
  } else if (t <= T.droneOut) {
    const u = (t - T.droneClose) / (T.droneOut - T.droneClose);
    out.copy(HOVER).add(drift(u, tmp));
    yaw = WATCH + 0.3 * Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * u);    // it looks round a little
  } else {
    const u = THREE.MathUtils.clamp((t - T.droneOut) / (T.flat[0] - T.droneOut), 0, 1), s = launch(u);
    OUT.getPointAt(s, out);
    const travel = yawTo(OUT.getTangentAt(Math.max(0.001, s), tmp2));
    yaw = WATCH + wrap(travel - WATCH) * THREE.MathUtils.smoothstep(s, 0.0, 0.25);
  }
  // the live hover motion: a drone never holds quite still (small drift, bob and yaw, in real time; two
  // frequencies each, so it does not look like one clean sine)
  out.x += Math.sin(time * 1.3) * 0.007 + Math.sin(time * 3.1 + 1) * 0.002;
  out.y += Math.sin(time * 2.1) * 0.009 + Math.sin(time * 4.3) * 0.002;
  out.z += Math.cos(time * 1.7) * 0.007 + Math.cos(time * 2.9 + 2) * 0.002;
  yaw += Math.sin(time * 0.8) * 0.05 + Math.sin(time * 1.9) * 0.015;
  return { p: out, yaw };
}
