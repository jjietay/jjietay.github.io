"use client";
// SENTINEL: motion blur, like a camera's shutter (JJ). Only while the drone is in the scene (T.droneSeen .. the flat
// run); the rest of the page renders as before, at no extra cost.
//
// How: the scene is drawn to the screen as always (sharp). The finished picture is then copied into a texture (a fast
// copy on the GPU; a second render of the scene cost too much on a laptop GPU), and one screen pass lays a blurred
// copy of it over the screen, only where something moves (a still or held part keeps the sharp picture). The blur
// runs along a motion vector. There are two vectors, from how far things moved on the screen since the last frame: the background's (the tank: it streaks
// while the camera pans to follow the drone) and the drone's own (it streaks while it crosses a still frame, and is
// sharp while the camera holds it). A soft disc round the drone picks the drone's vector, the rest the background's.
// When neither moves, the pass is skipped.
//
// This component's frame step has priority 1, so React Three Fiber no longer draws by itself: it draws every frame,
// after all other frame steps (the camera, the tank and the drone have their poses for this frame by then).
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { T } from "./motion";

const SHUTTER = 0.65;    // part of the frame's motion that is blurred (a 0.65 x 360 degree shutter)
const MAX_PX = 70;       // the longest blur (CSS px), so a jump never smears the whole picture
const TAPS = 6;
const ZERO = new THREE.Vector2();

const vert = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const frag = /* glsl */ `
uniform sampler2D tScene;
uniform vec2 uRes;          // drawing-buffer size (px)
uniform vec2 uBg, uFg;      // the blur of the background and of the drone (px, the whole streak)
uniform vec3 uFgC;          // the drone on the screen: centre (px, y up) and radius (px)
varying vec2 vUv;
void main() {
  vec2 px = vUv * uRes;
  float m = 1.0 - smoothstep(uFgC.z * 0.8, uFgC.z * 1.3, length(px - uFgC.xy));
  vec2 v = mix(uBg, uFg, m);
  // the copy shows only where the streak is longer than a few pixels: elsewhere the sharp picture stays
  float a = smoothstep(3.0, 10.0, length(v));
  if (a < 0.01) discard;
  vec4 c = vec4(0.0);
  for (int i = 0; i < ${TAPS}; i++) {
    float f = float(i) / ${TAPS - 1}.0 - 0.5;
    c += texture2D(tScene, (px + v * f) / uRes);
  }
  gl_FragColor = vec4(c.rgb / ${TAPS}.0, a);         // (the copy is the finished picture: no tone mapping again)
}`;

export default function MotionBlur({ progress }: { progress: React.RefObject<number> }) {
  const { gl, scene, camera } = useThree();
  const shot = useRef<THREE.FramebufferTexture | null>(null);       // the picture of this frame (made at its size)
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false, transparent: true,
    uniforms: { tScene: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2() }, uBg: { value: new THREE.Vector2() }, uFg: { value: new THREE.Vector2() }, uFgC: { value: new THREE.Vector3() } },
  }), []);
  const pass = useMemo(() => {
    const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    m.frustumCulled = false; s.add(m);
    return { scene: s, cam: new THREE.Camera() };
  }, [mat]);
  useEffect(() => () => { shot.current?.dispose(); mat.dispose(); }, [mat]);

  const st = useRef({ tank: null as THREE.Object3D | null, drone: null as THREE.Object3D | null, prevBg: null as THREE.Vector2 | null, prevFg: null as THREE.Vector2 | null, compiled: false });
  const buf = useMemo(() => new THREE.Vector2(), []);
  const w = useMemo(() => new THREE.Vector3(), []);
  const toPx = (o: THREE.Object3D, out: THREE.Vector2) => {
    o.getWorldPosition(w).project(camera);
    return out.set((w.x + 1) / 2 * buf.x, (w.y + 1) / 2 * buf.y);
  };

  useFrame(() => {
    const t = progress.current ?? 0;
    const s = st.current;
    const on = t > T.droneSeen - 0.05 && t < T.flat[0];
    if (on && (!s.tank || !s.drone)) scene.traverse((o) => {
      if (!s.tank && /^g_shell_\d+$/.test(o.name)) s.tank = o;
      if (!s.drone && o.name === "sentinel-drone") s.drone = o;
    });
    gl.render(scene, camera);                               // the sharp picture, as always
    // ready before it is needed: the pass's shader at load, and the copy of the picture (its texture) a little before
    // the drone comes (the first use of each stopped one frame for 50 ms)
    // (drawn once, not only compiled: the driver finishes a program at its first draw. With no streak it draws
    // nothing: every pixel is discarded)
    if (!s.compiled) {
      s.compiled = true;
      mat.uniforms.uBg.value.set(0, 0); mat.uniforms.uFg.value.set(0, 0);
      const clear = gl.autoClear; gl.autoClear = false; gl.render(pass.scene, pass.cam); gl.autoClear = clear;
    }
    gl.getDrawingBufferSize(buf);
    const fresh = !shot.current || shot.current.image.width !== buf.x || shot.current.image.height !== buf.y;
    if (fresh && t > T.droneSeen - 0.6 && t < T.flat[0]) {
      shot.current?.dispose();
      shot.current = new THREE.FramebufferTexture(buf.x, buf.y);
      mat.uniforms.tScene.value = shot.current;
      gl.copyFramebufferToTexture(shot.current, ZERO);
    }
    if (!on || !s.tank || !s.drone) { s.prevBg = s.prevFg = null; return; }
    const bg = toPx(s.tank, new THREE.Vector2()), fg = toPx(s.drone, new THREE.Vector2());
    const dpr = gl.getPixelRatio(), cap = MAX_PX * dpr;
    const vb = s.prevBg ? bg.clone().sub(s.prevBg).multiplyScalar(SHUTTER) : new THREE.Vector2();
    const vf = s.prevFg && s.drone.visible ? fg.clone().sub(s.prevFg).multiplyScalar(SHUTTER) : new THREE.Vector2();
    s.prevBg = bg; s.prevFg = fg;
    if (vb.length() > cap) vb.setLength(cap);
    if (vf.length() > cap) vf.setLength(cap);
    if (vb.length() < 3 && vf.length() < 3) return;         // nothing streaks: no pass
    // the drone's size on the screen: about 0.17 m round its middle, seen from the camera
    const persp = camera as THREE.PerspectiveCamera;
    const dist = s.drone.getWorldPosition(w).distanceTo(persp.position);
    const rad = (0.17 / Math.max(0.05, dist)) / Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2) * buf.y / 2;
    const u = mat.uniforms;
    u.uRes.value.copy(buf); u.uBg.value.copy(vb); u.uFg.value.copy(vf); u.uFgC.value.set(fg.x, fg.y, rad);
    gl.copyFramebufferToTexture(shot.current!, ZERO);
    const clear = gl.autoClear;
    gl.autoClear = false;                                   // over the sharp picture
    gl.render(pass.scene, pass.cam);
    gl.autoClear = clear;
  }, 1);
  return null;
}
