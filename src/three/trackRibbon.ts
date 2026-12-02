// Track print ribbons (the link pattern of the real track): shared by the trip's prints (beats/TrackPrints) and the
// hub's drive-off trail (HubTrails.tsx).
import * as THREE from "three";
import { groundY } from "./motion";

const LINK = 0.0095;            // track link pitch (m)

export type Pt = { x: number; z: number; t: number };

/** A flat ribbon along a polyline: attributes aT (scroll time), aS (arc length), aE (-1..1 across). */
export function ribbon(pts: Pt[], width: number, y: number) {
  const pos: number[] = [], aT: number[] = [], aS: number[] = [], aE: number[] = [], idx: number[] = [];
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    if (i > 0) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    for (const e of [-1, 1]) {
      pos.push(pts[i].x - tz * e * width / 2, y + groundY(pts[i].x, pts[i].z), pts[i].z + tx * e * width / 2);
      aT.push(pts[i].t); aS.push(s); aE.push(e);
    }
    if (i > 0) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aT", new THREE.Float32BufferAttribute(aT, 1));
  g.setAttribute("aS", new THREE.Float32BufferAttribute(aS, 1));
  g.setAttribute("aE", new THREE.Float32BufferAttribute(aE, 1));
  g.setIndex(idx);
  return { g, length: s, times: pts.map((p) => p.t), arcs: (() => { const out: number[] = [0]; for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); return out; })() };
}

export const vert = /* glsl */ `
attribute float aT; attribute float aS; attribute float aE;
varying float vT; varying float vS; varying float vE;
void main() { vT = aT; vS = aS; vE = aE; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const trackFrag = /* glsl */ `
uniform float uNow; uniform vec3 uInk; uniform float uFade;
varying float vT; varying float vS; varying float vE;
void main() {
  if (vT > uNow) discard;
  float age = uNow - vT;
  float a = mix(0.07, 0.17, exp(-age * 1.2));             // fresh prints are darker; old ones stay, faint
  float st = fract(vS / ${LINK.toFixed(4)});
  float link = smoothstep(0.0, 0.12, st) * smoothstep(0.72, 0.58, st);
  float aa = clamp(1.0 - fwidth(vS) / ${LINK.toFixed(4)} * 1.2, 0.0, 1.0);   // far away: no stripes (no moire)
  a *= mix(0.8, 0.35 + 0.65 * link, aa);
  a *= smoothstep(1.0, 0.7, abs(vE));
  gl_FragColor = vec4(uInk, a * uFade);
}`;
