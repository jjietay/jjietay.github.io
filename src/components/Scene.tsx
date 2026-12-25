"use client";
// The 3D world of the main page. Everything is driven by `progress` (scroll position in screens).
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { addAfterEffect, addEffect, Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import World from "@/three/World";
import Tank, { GROUPS, type TankHandle } from "@/three/Tank";
import Asimov from "@/three/Asimov";
import Ur5eStation, { type Ur5eHandle } from "@/three/Ur5eStation";
import Drone, { type DroneHandle } from "@/three/Drone";
import CameraRig from "@/three/CameraRig";
import MotionBlur from "@/three/MotionBlur";
import Perception, { type Target } from "@/three/Perception";
import { NotesGraph } from "@/three/Stations";
import Hub from "@/three/Hub";
import Beats from "@/three/beats";
import HubTrails from "@/three/HubTrails";
import HeroMap from "@/three/beats/HeroMap";
import PointDissolve from "@/three/PointDissolve";
import { buildWarp } from "@/three/warp";
import { sentinelAt } from "@/three/sentinelData";
import { ASIMOV, burst, darkness, T } from "@/three/motion";
import { live, setLive } from "@/three/live";
import { setDisCut } from "@/three/dissolve";

useGLTF.setDecoderPath("/draco/");

export type SceneRefs = {
  tank: React.RefObject<TankHandle | null>;
  arm: React.RefObject<Ur5eHandle | null>;
  drone: React.RefObject<DroneHandle | null>;
};

const band = (t: number, a: number, b: number, f = 0.15) => Math.min(1, Math.max(0, (t - a) / f)) * Math.min(1, Math.max(0, (b - t) / f));

function Boxes({ refs, menlo, progress }: { refs: SceneRefs; menlo: React.RefObject<THREE.Object3D[] | null>; progress: React.RefObject<number> }) {
  const targets = useMemo<Target[]>(() => {
    const list: Target[] = [
      { id: "menlo", objects: () => menlo.current ?? [], label: () => "MENLO / ASIMOV 1",
        visible: (t) => band(t, ASIMOV.miss - 0.4, ASIMOV.miss + 0.2), pad: 6 },
      // the arm's box sits on the gripper (the part that acts), not on the whole arm
      { id: "arm", objects: () => [refs.arm.current?.gripper].filter(Boolean) as THREE.Object3D[], label: () => "UR5E / ONROBOT RG2",
        visible: (t) => band(t, T.p01Arrive - 0.2, T.arm.around), pad: 10 },
      { id: "grasp", objects: () => (refs.tank.current?.groups.get("lidar") ?? []),
        label: () => { const t = progressRef.current ?? 0; return t > T.arm.closed + 0.04 ? "LIFT" : t > T.arm.closed - 0.04 ? "GRASP / LIDAR BASE / CLOSED" : "TARGET / LIDAR BASE"; },
        visible: (t) => band(t, T.arm.around - 0.1, T.arm.carry, 0.08) },
      { id: "drone", objects: () => [refs.drone.current?.root].filter(Boolean) as THREE.Object3D[],
        label: () => { const s = sentinelAt(progressRef.current ?? 0); return `CAMERA / ${s.drone ? "DRONE" : "NO DRONE"} / P = ${s.p.toFixed(2)}`; },
        // the camera's own detection box: it goes when the camera feed drops out
        visible: (t) => band(t, T.droneClose - 0.04, T.camDrop, 0.06), pad: 10 },
    ];
    for (const g of GROUPS) if (g.label) list.push({
      id: `part_${g.key}`, objects: () => refs.tank.current?.groups.get(g.key) ?? [], label: () => g.label, short: g.short,
      visible: (t) => Math.max(0, (burst(t) - 0.75) / 0.25), pad: 4,
    });
    return list;
  }, [refs, menlo]);
  const progressRef = progress;
  return <Perception targets={targets} progress={progress} dark={darkness} />;
}

/** The flat run (components/FlatRun.tsx) covers the whole screen between T.flat[0] and T.flat[1]: the 3D scene stops
 *  its frame loop then (nothing is drawn), and the page's own loop runs the scroll step (live.tick). The canvas is
 *  clipped away then (the camera-off CRT, SentinelHud.tsx), so the last frame it holds does not show. When it starts
 *  again, the camera goes to its shot at once. The scene counts its frames, so the run can wait for new ones before it
 *  cuts to the view. */
function PauseInRun({ progress }: { progress: React.RefObject<number> }) {
  const get = useThree((s) => s.get);
  useFrame(() => { live.sceneFrames++; });
  useEffect(() => {
    let raf = 0, paused = false;
    const loop = () => {
      const t = progress.current ?? 0;
      const want = t > T.flat[0] && t < T.flat[1];
      if (want !== paused) {
        paused = want;
        live.sceneDrives = !want;
        if (want) live.sceneFrames = 0;
        else live.camSnap = true;
      }
      // (also every frame: a new render of the Canvas, such as a change of pixel density, sets its loop back)
      const st = get();
      if (st.frameloop !== (paused ? "never" : "always")) {
        st.setFrameloop(paused ? "never" : "always");
        if (!paused) st.invalidate();                      // the loop has stopped: start it again
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); if (paused) { get().setFrameloop("always"); get().invalidate(); } };
  }, [progress, get]);
  return null;
}

/** Compile every shader and upload every texture once, at load, behind the loader. Before this, each thing compiled
 *  the first time it was drawn: the arm at the cut to the route (a 0.27 s stop), SENTINEL's motion blur and the drone
 *  later. So for one frame everything is drawn, hidden or not, out of view or not (also into the shadow map); the next
 *  frame draws the real view over it. The frame after, the same with the tank's dissolve variant (three/dissolve.ts),
 *  so its switch on the way out costs no compile either. */
function WarmUp() {
  const n = useRef(0);
  useFrame(({ gl, scene, camera }) => {
    const i = n.current++;
    if (i !== 2 && i !== 3) return;          // (frame 2: every model and the tank's merged meshes are in the scene)
    const shown: THREE.Object3D[] = [], culled: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (!o.visible) { shown.push(o); o.visible = true; }
      if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
    });
    // (drawn, not only compiled: the driver finishes a program at its first draw, so gl.compile still left a stop)
    if (i === 3) setDisCut(true);
    gl.render(scene, camera);
    if (i === 3) setDisCut(false);
    for (const o of shown) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    if (i === 3) setLive("sceneWarm", true);
  }, 2);
  return null;
}

/** Checks only (not in production): the renderer, for draw-call counts. */
function DevHook() {
  const { gl, scene, camera } = useThree();
  useEffect(() => { if (process.env.NODE_ENV !== "production") Object.assign(window, { __gl: gl, __scene: scene, __cam: camera }); }, [gl, scene, camera]);
  return null;
}

export default function Scene({ progress, orbitExtra, refs }: {
  progress: React.RefObject<number>;
  orbitExtra: React.RefObject<number>;
  refs: SceneRefs;
}) {
  const menlo = useRef<THREE.Object3D[] | null>(null);
  // pixel density: start at up to 1.25x; drop to 1x when the frame rate falls (a big, sharp screen on a laptop GPU),
  // and go back up when there is room. A steady frame rate matters more than sharpness: a slow 3D view looks like a
  // separate video behind the page.
  const maxDpr = typeof window === "undefined" ? 1 : Math.min(1.25, window.devicePixelRatio || 1);
  const [dpr, setDpr] = useState(maxDpr);
  // drei counts every incline as a flip, also at full density with a steady 60 fps, so its own fallback fired after
  // about 12 s on any fast GPU and set 1x for good. Count only real changes here: after 4 of them (the density goes
  // back and forth), stay at 1x.
  const changes = useRef(0);
  const change = (to: number) => setDpr((cur) => {
    if (cur === to || changes.current >= 4) return changes.current >= 4 ? 1 : cur;
    changes.current++;
    return changes.current >= 4 ? 1 : to;
  });
  // the frame rate is watched only from a moment after the loader has gone: while the models load and the shaders
  // compile (WarmUp) the frames are slow anyway, and that set 1x at once on every visit, then back up later (each
  // change of density makes the renderer a new drawing buffer: a stop, and a sharpness jump)
  const [watch, setWatch] = useState(false);
  useEffect(() => {
    let id = 0;
    const check = () => { id = window.setTimeout(document.querySelector(".loader") ? check : () => setWatch(true), document.querySelector(".loader") ? 250 : 1500); };
    check();
    return () => clearTimeout(id);
  }, []);
  // the scroll warp: built once here (it needs the camera shots), read by the page script
  useEffect(() => { if (!live.warp) live.warp = buildWarp(); }, []);
  // one loop: the scene's frame first runs the page's scroll step, then draws (see live.tick), then live.afterDraw
  useEffect(() => {
    live.sceneDrives = true;
    const off = addEffect((time) => live.tick?.(time));
    const offAfter = addAfterEffect(() => live.afterDraw?.());   // (just after the draw: its picture can be copied)
    return () => { off(); offAfter(); live.sceneDrives = false; };
  }, []);
  return (
    <Canvas
      className="scene"
      shadows="soft"
      dpr={dpr}
      camera={{ fov: 30, near: 0.005, far: 60, position: [0.6, 0.42, -0.5] }}
      gl={{ antialias: true, toneMapping: THREE.AgXToneMapping, powerPreference: "high-performance" }}
    >
      {watch && <PerformanceMonitor bounds={() => [50, 58]} flipflops={Infinity} onDecline={() => change(1)} onIncline={() => change(maxDpr)} />}
      <Suspense fallback={null}>
        <World progress={progress} />
        <Tank ref={refs.tank} progress={progress} arm={refs.arm} />
        <HeroMap progress={progress} tank={refs.tank} />
        <PointDissolve progress={progress} tank={refs.tank} />
        <Asimov ref={menlo} progress={progress} />
        <Ur5eStation ref={refs.arm} progress={progress} />
        <Drone ref={refs.drone} progress={progress} />
        <NotesGraph progress={progress} />
        <Hub progress={progress} />
        <Beats progress={progress} />
        <HubTrails progress={progress} />
        <CameraRig progress={progress} orbitExtra={orbitExtra} />
        {/* SENTINEL: motion blur while the drone is in the scene; it draws every frame (priority 1) */}
        <MotionBlur progress={progress} />
        <Boxes refs={refs} menlo={menlo} progress={progress} />
        {/* beats (creative direction) */}
        <PauseInRun progress={progress} />
        <WarmUp />
        <DevHook />
      </Suspense>
    </Canvas>
  );
}
