"use client";
// HAND-OVER point cloud (see dissolve.ts): 12k points on the tank's surface, in the tank body's own frame, so the
// cloud follows the tank (hero pose before the cut, route pose after it). The points come up where the scan front
// passes, drift up and out until the cut, and come back onto the tank, where the second front builds it again. The
// pointer (a finger on phones) pushes the points away from it. This component also draws the paper veil that hides
// the jump of the world at the cut: it covers the world, but the points draw over it, so the cloud carries the shot.
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import type { TankHandle } from "./Tank";
import { disDepth, disFronts, disSpread, disUniforms, disVeil, dissolvePatch, setDisCut } from "./dissolve";

const N = 12000;
const TRACK_LINK = /^link_-?1_\d+$/;   // the hidden source links of the instanced tracks (Tank.tsx)
// a LiDAR sees only the outside: no points on the parts inside the shell (Pi, driver, battery, motors) or on the
// wires, so the cloud has the tank's outer shape and not a fog of everything
const INSIDE = /^(g_(pi|mdd|power|motor_l|motor_r)_\d+|wire_\d+)$/;

const pointVert = /* glsl */ `
uniform float uF1, uF2, uSpread, uTime, uSize, uDpr, uMouseOn, uAspect, uMR;
uniform vec2 uMouse;
attribute vec3 aDir;
attribute vec4 aRnd;
attribute float aK;
attribute vec3 aNor;
varying float vA;
void main() {
  // a point shows from the moment the first front passes it until the second front passes it
  vA = smoothstep(aK - 0.03, aK + 0.03, uF1) * (1.0 - smoothstep(aK - 0.03, aK + 0.03, uF2));
  if (vA < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  // drift: a little out along the surface normal and up, so the cloud keeps the tank's shape; the rear leaves first
  // (it was scanned first) and comes back first
  float sp = clamp(uSpread * 1.4 - (0.6 * aK + 0.4 * aRnd.x) * 0.4, 0.0, 1.0);
  sp = sp * sp * (3.0 - 2.0 * sp);
  float ph = aRnd.z * 6.2832;
  vec3 p = position + aDir * sp + vec3(0.0, 0.012 * aRnd.y * aRnd.y * sp, 0.0)
         + vec3(sin(uTime * 0.9 + ph), cos(uTime * 1.1 + ph * 1.7), sin(uTime * 0.7 + ph * 2.3)) * 0.002 * sp;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mv;
  // a surface that faces the camera gives a strong return (a dark point), a grazing one a weak return: it shows the form
  float facing = abs(dot(normalize(normalMatrix * aNor), normalize(-mv.xyz)));
  vA *= 0.5 + 0.5 * facing;
  // the pointer scatters the points: a soft push that fades out with distance, each point by its own amount and in
  // its own direction (a loose spray, not a clean hole)
  vec2 d = clip.xy / clip.w - uMouse;
  d.x *= uAspect;
  float r = length(d);
  float push = uMouseOn * exp(-(r * r) / (uMR * uMR) * 1.6);
  if (push > 0.01) {
    vec2 dir = d / max(r, 1e-4);
    float a = (aRnd.w - 0.5) * 2.4;
    dir = vec2(dir.x * cos(a) - dir.y * sin(a), dir.x * sin(a) + dir.y * cos(a));
    dir.x /= uAspect;
    clip.xy += dir * push * uMR * (0.05 + 0.5 * aRnd.y * aRnd.y) * clip.w;
  }
  gl_Position = clip;
  // a point is bigger for a moment when a front passes it (the scan line)
  float flash = exp(-pow((uF1 - aK) / 0.035, 2.0)) + exp(-pow((uF2 - aK) / 0.035, 2.0));
  gl_PointSize = uSize * uDpr * clamp(0.9 / -mv.z, 0.5, 2.0) * (0.75 + 0.5 * aRnd.w) * (1.0 + 1.2 * flash);
}`;
const pointFrag = /* glsl */ `
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = vA * (1.0 - smoothstep(0.32, 0.5, d));
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.055, 0.055, 0.055, a);
}`;
const veilVert = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const veilFrag = /* glsl */ `uniform float uVeil; void main() { gl_FragColor = vec4(0.9647, 0.9647, 0.9529, uVeil); }`;   // #f6f6f3

/** Sample N points on the tank's surface (area-weighted), in the body's frame, with the parts at home (no burst). */
function sampleTank(body: THREE.Object3D) {
  const model = body.children[0];
  const saved = model.children.map((c) => c.position.clone());
  model.children.forEach((c) => { if (c.userData.p0) c.position.copy(c.userData.p0); });
  body.updateWorldMatrix(true, true);
  const inv = body.matrixWorld.clone().invert();
  type Src = { s: MeshSurfaceSampler; m: THREE.Matrix4; inst: THREE.InstancedMesh | null; area: number };
  const src: Src[] = [];
  body.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || TRACK_LINK.test(mesh.name) || INSIDE.test(mesh.name) || !mesh.geometry.attributes.position) return;
    const n = mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count;
    if (n < 3) return;
    const s = new MeshSurfaceSampler(mesh).build();
    const m = inv.clone().multiply(mesh.matrixWorld);
    const sc = new THREE.Vector3().setFromMatrixScale(m);
    const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
    const area = s.distribution![s.distribution!.length - 1] * sc.x * sc.y * (inst ? inst.count : 1);
    if (area > 0) src.push({ s, m, inst, area });
  });
  model.children.forEach((c, i) => c.position.copy(saved[i]));
  body.updateWorldMatrix(true, true);

  const cum: number[] = [];
  let tot = 0;
  for (const x of src) { tot += x.area; cum.push(tot); }
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3);
  const p = new THREE.Vector3(), nv = new THREE.Vector3(), mi = new THREE.Matrix4(), mt = new THREE.Matrix4(), nm = new THREE.Matrix3();
  for (let i = 0; i < N; i++) {
    const r = Math.random() * tot;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
    const x = src[lo];
    x.s.sample(p, nv);
    if (x.inst) { x.inst.getMatrixAt(Math.floor(Math.random() * x.inst.count), mi); mt.multiplyMatrices(x.m, mi); } else mt.copy(x.m);
    p.applyMatrix4(mt);
    nv.applyMatrix3(nm.getNormalMatrix(mt)).normalize();
    p.toArray(pos, i * 3); nv.toArray(nor, i * 3);
  }
  // the tank's length (body x) and its middle, for the fronts and the drift
  const box = new THREE.Box3().setFromArray(pos);
  const c = box.getCenter(new THREE.Vector3());
  const k = new Float32Array(N), dir = new Float32Array(N * 3), rnd = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    p.fromArray(pos, i * 3); nv.fromArray(nor, i * 3);
    k[i] = (p.x - box.min.x) / Math.max(1e-6, box.max.x - box.min.x);
    const out = p.clone().sub(c).setY(0).normalize();
    const d = nv.multiplyScalar(0.7).addScaledVector(out, 0.5).normalize().multiplyScalar(0.003 + 0.01 * Math.random());
    d.toArray(dir, i * 3);
    for (let j = 0; j < 4; j++) rnd[i * 4 + j] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
  g.setAttribute("aRnd", new THREE.BufferAttribute(rnd, 4));
  g.setAttribute("aK", new THREE.BufferAttribute(k, 1));
  g.setAttribute("aNor", new THREE.BufferAttribute(nor, 3));
  return { g, xmin: box.min.x, xmax: box.max.x };
}

export default function PointDissolve({ progress, tank }: { progress: React.RefObject<number>; tank: React.RefObject<TankHandle | null> }) {
  const { gl, size } = useThree();
  const quad = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  const veil = useMemo(() => new THREE.ShaderMaterial({ vertexShader: veilVert, fragmentShader: veilFrag, uniforms: { uVeil: { value: 0 } },
    transparent: true, depthTest: false, depthWrite: false }), []);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: pointVert, fragmentShader: pointFrag, transparent: true, depthWrite: false,
    uniforms: {
      uF1: { value: -0.15 }, uF2: { value: -0.15 }, uSpread: { value: 0 }, uTime: { value: 0 }, uSize: { value: 2.8 }, uDpr: { value: 1 },
      uMouse: { value: new THREE.Vector2(9, 9) }, uMouseOn: { value: 0 }, uAspect: { value: 1 }, uMR: { value: 0.16 },
    },
  }), []);
  const points = useMemo(() => { const g0 = new THREE.BufferGeometry(); g0.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3)); g0.setDrawRange(0, 0);
    const p = new THREE.Points(g0, mat); p.matrixAutoUpdate = false; p.frustumCulled = false; p.renderOrder = 960; return p; }, [mat]);
  const frames = useRef(0), built = useRef(false);
  const ptr = useRef<{ x: number; y: number } | null>(null);   // pointer in NDC of the canvas, or null
  const box = useRef({ left: 0, top: 0, width: 1, height: 1 });

  // the tank's materials and shadows learn the cut before they are first drawn (no second shader compile)
  useLayoutEffect(() => {
    const body = tank.current?.body;
    if (!body) return;
    body.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      (Array.isArray(m.material) ? m.material : [m.material]).forEach(dissolvePatch);
      if (m.castShadow) m.customDepthMaterial = disDepth;
    });
  }, [tank]);

  useEffect(() => {
    const measure = () => { const r = gl.domElement.getBoundingClientRect(); box.current = { left: r.left, top: r.top, width: r.width, height: r.height }; };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(gl.domElement);
    const at = (x: number, y: number) => { const r = box.current; ptr.current = { x: ((x - r.left) / r.width) * 2 - 1, y: 1 - ((y - r.top) / r.height) * 2 }; };
    const onMove = (e: PointerEvent) => { if (e.pointerType !== "touch") at(e.clientX, e.clientY); };
    const onTouch = (e: TouchEvent) => { const t = e.touches[0]; if (t) at(t.clientX, t.clientY); };
    const off = () => { ptr.current = null; };
    const onTouchEnd = (e: TouchEvent) => { if (!e.touches.length) off(); };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    document.documentElement.addEventListener("pointerleave", off);
    window.addEventListener("blur", off);
    return () => {
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("touchstart", onTouch); window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("touchend", onTouchEnd); window.removeEventListener("touchcancel", onTouchEnd);
      document.documentElement.removeEventListener("pointerleave", off); window.removeEventListener("blur", off);
    };
  }, [gl]);

  useEffect(() => () => { points.geometry.dispose(); }, [points]);

  // (mounted after Tank in Scene, so this runs after the tank has its pose for this frame)
  useFrame((state, dtRaw) => {
    const dt = Math.min(0.05, Math.max(1e-3, dtRaw));
    const body = tank.current?.body;
    if (!body) return;
    // sample once, a few frames after load (the track links have their places by then)
    if (!built.current && ++frames.current > 3) {
      built.current = true;
      const s = sampleTank(body);
      points.geometry.dispose(); points.geometry = s.g;
      disUniforms.uDisBox.value.set(s.xmin, s.xmax);
    }
    const t = progress.current ?? 0;
    const v = disVeil(t);
    veil.uniforms.uVeil.value = v;
    // (the veil and the points stay in the scene and draw nothing when off, so their shaders compile at load, not
    // at the moment the effect starts)
    quad.setDrawRange(0, v > 0 ? Infinity : 0);
    const { f1, f2, on } = disFronts(t);
    const live = on && built.current;
    disUniforms.uDisOn.value = live ? 1 : 0;
    setDisCut(live);                                       // (the cut's shader variant: only while it runs)
    points.geometry.setDrawRange(0, live ? Infinity : 0);
    const u = mat.uniforms;
    // the pointer: eased in and out, and followed with a little lag (it reads as a soft push, not a hard edge)
    const p = ptr.current, k = 1 - Math.exp(-dt * 10);
    u.uMouseOn.value += ((p && live ? 1 : 0) - u.uMouseOn.value) * (1 - Math.exp(-dt * 6));
    if (p) { if (u.uMouseOn.value < 0.02) u.uMouse.value.set(p.x, p.y); else u.uMouse.value.set(u.uMouse.value.x + (p.x - u.uMouse.value.x) * k, u.uMouse.value.y + (p.y - u.uMouse.value.y) * k); }
    if (!live) return;
    body.updateWorldMatrix(true, false);
    points.matrix.copy(body.matrixWorld);
    disUniforms.uDisInv.value.copy(body.matrixWorld).invert();
    disUniforms.uDisF1.value = f1; disUniforms.uDisF2.value = f2;
    u.uF1.value = f1; u.uF2.value = f2;
    u.uSpread.value = disSpread(t);
    u.uTime.value = state.clock.elapsedTime;
    u.uDpr.value = gl.getPixelRatio();
    u.uAspect.value = size.width / Math.max(1, size.height);
  });

  return (
    <>
      <mesh geometry={quad} material={veil} frustumCulled={false} renderOrder={950} />
      <primitive object={points} />
    </>
  );
}
