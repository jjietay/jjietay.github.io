"use client";
// HERO: the drive area. Seen straight from above on the plain floor: a dashed circle round the start, and the lines
// the tank's tracks leave as the visitor drives it (W A S D). The contour map was removed (too busy). Driving out of
// the circle plays the way out to the first project (Tank.tsx calls live.onLeaveHero).
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { HERO, STEP, T } from "../motion";
import type { TankHandle } from "../Tank";

const SIZE = 2.2;
const vert = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */ `
precision highp float;
varying vec2 vP; uniform float uR; uniform float uTime; uniform float uFade;
void main() {
  vec2 p = vP;
  // the circle round the start: dashed, with a short tick every 30 degrees (no map: JJ found it too busy)
  float r = length(p);
  float ang = atan(p.y, p.x);
  float ring = (1.0 - smoothstep(0.004, 0.007, abs(r - uR))) * step(0.5, fract(ang * 24.0 / 6.2832 - uTime * 0.05));
  float tick = (1.0 - smoothstep(0.002, 0.004, abs(r - uR - 0.03))) * step(0.97, fract(ang * 12.0 / 6.2832 + 0.015));
  float a = max(ring, tick) * 0.85 * uFade;
  if (a < 0.01) discard;
  gl_FragColor = vec4(0.055, 0.055, 0.055, a);
}`;

const TRAIL = 900;      // points per track line
const TRACK_Y = 0.107;

export default function HeroMap({ progress, tank }: { progress: React.RefObject<number>; tank: React.RefObject<TankHandle | null> }) {
  const group = useRef<THREE.Group>(null!);
  const uniforms = useMemo(() => ({ uR: { value: HERO.r }, uTime: { value: 0 }, uFade: { value: 1 } }), []);
  // the tracks' lines: a ring buffer per side, drawn as one line strip each
  const trail = useMemo(() => [0, 1].map(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
    g.setDrawRange(0, 0);
    return g;
  }), []);
  const lines = useMemo(() => trail.map((g) => {
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#0e0e0e", transparent: true, opacity: 0.45, depthWrite: false }));
    l.frustumCulled = false; l.renderOrder = 2;
    return l;
  }), [trail]);
  const st = useRef({ n: 0, last: new THREE.Vector3(1e9, 0, 0), was: false });

  useFrame((state) => {
    const t = progress.current ?? 0;
    const on = t < T.cut;
    group.current.visible = on;
    if (!on) { st.current.was = false; return; }
    uniforms.uTime.value = state.clock.elapsedTime;
    const fade = 1 - THREE.MathUtils.smoothstep(t, T.heroOut + 0.05, T.cut - 0.08);
    uniforms.uFade.value = fade;
    lines.forEach((l) => { (l.material as THREE.LineBasicMaterial).opacity = 0.45 * fade; });
    const g = tank.current?.group;
    if (!g) return;
    const s = st.current;
    if (!s.was) { s.n = 0; s.last.set(1e9, 0, 0); trail.forEach((tr) => tr.setDrawRange(0, 0)); }
    s.was = true;
    if (g.position.distanceTo(s.last) > 0.008) {
      s.last.copy(g.position);
      if (s.n >= TRAIL) {                                  // full: drop the oldest point
        for (const tr of trail) { const a = tr.attributes.position.array as Float32Array; a.copyWithin(0, 3); }
        s.n = TRAIL - 1;
      }
      const th = g.rotation.y;
      trail.forEach((tr, i) => {
        const side = i ? 1 : -1;
        const a = tr.attributes.position.array as Float32Array;
        a[s.n * 3] = g.position.x + Math.sin(th) * TRACK_Y * side;
        a[s.n * 3 + 1] = -STEP.h + 0.0012;
        a[s.n * 3 + 2] = g.position.z + Math.cos(th) * TRACK_Y * side;
        tr.attributes.position.needsUpdate = true;
        tr.setDrawRange(0, s.n + 1);
      });
      s.n++;
    }
  });

  return (
    <group ref={group}>
      <mesh rotation-x={-Math.PI / 2} position={[HERO.x, -STEP.h + 0.0006, HERO.z]} renderOrder={1}>
        <planeGeometry args={[SIZE, SIZE]} />
        <shaderMaterial vertexShader={vert} fragmentShader={frag} uniforms={uniforms} transparent depthWrite={false} />
      </mesh>
      {lines.map((l, i) => <primitive key={i} object={l} />)}
    </group>
  );
}
