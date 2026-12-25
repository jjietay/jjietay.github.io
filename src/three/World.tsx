"use client";
// The studio: an endless plain off-white floor (no grid), soft studio reflections (light formers, the same idea as the
// Blender soft boxes), a sun that follows the tank so its shadow stays sharp, and the change to night for SENTINEL
// (the day comes back under the colour at the end of the flat run's dive, components/FlatRun.tsx).
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { ASIMOV, darkness, poseAt, STEP, T } from "./motion";
import { live } from "./live";

const DAY = new THREE.Color("#f6f6f3"), NIGHT = new THREE.Color("#0b0b0c");
const UP = new THREE.Vector3(0, 1, 0);
// floor rectangles [x0, x1, z0, z1, level]
const LEVELS: [number, number, number, number, 1 | 2][] = [
  [STEP.x1, 36.5, -15, 15, 2], [STEP.x0, STEP.x1, STEP.z, 15, 2],
  [-27, STEP.x0, -15, 15, 1], [STEP.x0, STEP.x1, -15, STEP.z, 1],
];

export default function World({ progress }: { progress: React.RefObject<number> }) {
  const { scene, gl } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null!);
  const fill = useRef<THREE.HemisphereLight>(null!);
  const rim = useRef<THREE.SpotLight>(null!);
  const bg = useMemo(() => new THREE.Color(), []);
  // level 2's opaque floor: exactly the background colour (unlit, not tone mapped), so it looks like empty space
  const occluder = useMemo(() => new THREE.MeshBasicMaterial({ color: bg, toneMapped: false }), [bg]);
  const target = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => () => { document.documentElement.classList.remove("is-night"); }, []);

  useFrame(() => {
    const t = progress.current ?? 0;
    const d = darkness(t);
    const p = poseAt(t);
    bg.copy(DAY).lerp(NIGHT, d);
    occluder.color.copy(bg);
    scene.background = bg;
    if (scene.fog) (scene.fog as THREE.Fog).color.copy(bg);
    gl.toneMappingExposure = 1.0 - 0.25 * d;
    scene.environmentIntensity = 1 - 0.8 * d;
    // In the hero the tank is elsewhere (live.heroPose). On its way out the view turns until the tank points up the
    // screen; the light turns with it, so light and shadows fall the same way in the hero's last frame and the
    // route's first frame (the route starts with the tank at heading 0).
    let q = { x: p.x, z: p.z }, turn = 0;
    if (t < T.cut) {
      const h = live.heroPose;
      q = { x: h.x, z: h.z };
      const a = THREE.MathUtils.smoothstep(t, T.heroOut, T.heroOut + 0.15);
      // the light turns with the tank's heading (the start heading is pi / 2): at the end of the way out it sits where
      // the route has it for a tank at heading 0
      turn = Math.PI / 2 + Math.atan2(Math.sin(h.th - Math.PI / 2), Math.cos(h.th - Math.PI / 2)) * a;
    }
    else {                                                  // Menlo: between the tank and the Asimov, so both have their shadow
      const k = 0.5 * THREE.MathUtils.smoothstep(t, 1.1, 1.3) * (1 - THREE.MathUtils.smoothstep(t, ASIMOV.miss + 0.1, ASIMOV.miss + 0.4));
      q = { x: q.x + (ASIMOV.x - q.x) * k, z: q.z + (ASIMOV.z + 0.6 - q.z) * k };
    }
    target.position.set(q.x, 0, q.z);
    const sunOff = new THREE.Vector3(0.9, 3.6, 0.7).applyAxisAngle(UP, turn);   // high sun: short shadows
    sun.current.position.set(q.x + sunOff.x, sunOff.y, q.z + sunOff.z);
    scene.environmentRotation.y = turn;
    sun.current.intensity = 1.6 * (1 - 0.85 * d);
    fill.current.intensity = 0.55 * (1 - 0.75 * d);
    const rimOff = new THREE.Vector3(-1.2, 1.4, -1.6).applyAxisAngle(UP, turn);
    rim.current.position.set(q.x + rimOff.x, rimOff.y, q.z + rimOff.z);
    rim.current.target.position.set(q.x, 0.05, q.z);
    rim.current.intensity = 6 + 40 * d;                     // at night a cool rim light picks out the black parts
    document.documentElement.style.setProperty("--night", d.toFixed(3));
    if (document.documentElement.classList.contains("is-night") !== (d > 0.5)) {
      document.documentElement.classList.toggle("is-night", d > 0.5);
    }
  });

  return (
    <>
      <fog attach="fog" args={["#f6f6f3", 6, 16]} />
      <Environment resolution={256} frames={1}>
        <Lightformer intensity={2.4} position={[3, 5, 4]} scale={[6, 4, 1]} />
        <Lightformer intensity={1.5} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
        <Lightformer intensity={3.2} position={[-6, 2, -3]} scale={[8, 1, 1]} />
        <Lightformer intensity={2} position={[-2, 1.5, 6]} scale={[6, 0.6, 1]} />
        <Lightformer intensity={0.8} position={[6, 1, -5]} scale={[4, 4, 1]} color="#dfe8ff" />
      </Environment>
      <hemisphereLight ref={fill} args={["#ffffff", "#d9d6cf", 0.55]} />
      <primitive object={target} />
      <directionalLight
        ref={sun}
        target={target}
        castShadow
        intensity={1.6}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.002}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-2.2}
        shadow-camera-near={0.5}
        shadow-camera-far={8}
        shadow-radius={6}
      />
      <spotLight ref={rim} angle={0.6} penumbra={1} intensity={6} color="#cfe0ff" distance={6} />
      {/* floor: catches shadows only. Half a millimetre down, so the bottom faces of things that stand on the floor
          (the platform, the ramp) never fight with it for the same depth (that flickered while the camera moved) */}
      {/* the floors. Level 2 (where the old platform stood and beyond, see STEP) has an opaque floor in the background
          colour under its shadow catcher, so nothing on level 1 shows through it; level 1 lies STEP.h lower */}
      {LEVELS.map(([x0, x1, z0, z1, lvl], i) => (
        <group key={i} position={[(x0 + x1) / 2, lvl === 2 ? 0 : -STEP.h, (z0 + z1) / 2]} rotation-x={-Math.PI / 2}>
          {lvl === 2 && (
            <mesh position={[0, 0, -0.001]} material={occluder}>
              <planeGeometry args={[x1 - x0, z1 - z0]} />
            </mesh>
          )}
          <mesh position={[0, 0, -0.0005]} receiveShadow>
            <planeGeometry args={[x1 - x0, z1 - z0]} />
            <shadowMaterial transparent opacity={0.22} />
          </mesh>
        </group>
      ))}
    </>
  );
}
