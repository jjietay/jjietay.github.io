"use client";
// P-01: the real UR5e + OnRobot RG2. The scroll plays the grip on the tank's LiDAR (joint angles from the Blender IK,
// public/models/ur5e_keys.json): the arm reaches, the fingers close on the base of the LiDAR, the arm lifts the whole
// tank (its tracks hang loose), lifts it up the step onto level 2, puts it down, lets go and goes back.
// tcpAt(t) gives the gripper's world pose at any story time: Tank.tsx hangs the tank from it during the carry.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { STATION, STEP, T } from "./motion";
import keysJson from "../../public/models/ur5e_keys.json";

type KeyPose = { q: number[]; open: number };
const K0 = keysJson.keys as Record<string, KeyPose>;
// the lift keys come from the Blender IK (tank-render/scenes); until they exist, the old grip keys stand in
const K: Record<string, KeyPose> = new Proxy(K0, {
  get: (o, k: string) => o[k] ?? o[({ grip_low_open: "grip", grip_low: "grip_closed", lift: "grip_closed", carry: "grip_closed", place: "grip_closed", place_open: "grip", retreat: "above" } as Record<string, string>)[k] ?? "ready"],
});
const smooth = (u: number) => u * u * (3 - 2 * u);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// the scroll timeline (screens) of the grip; the third value is the ease INTO that key
type Step = [number, string, ((u: number) => number)?];
const A = T.arm;
const SCROLL: Step[] = [
  [A.ready, "ready"], [A.above, "above"], [A.around, "grip_low_open"], [A.closed, "grip_low"],
  [A.lift, "lift"], [A.carry, "carry"], [A.place, "place"], [A.open, "place_open"], [A.retreat, "retreat"], [A.home, "ready"],
];

function blend(a: KeyPose, b: KeyPose, u: number): KeyPose {
  return { q: a.q.map((x, i) => x + (b.q[i] - x) * u), open: a.open + (b.open - a.open) * u };
}

function along(track: Step[], t: number, easeFn = smooth): KeyPose {
  if (t <= track[0][0]) return K[track[0][1]];
  for (let i = 0; i < track.length - 1; i++) {
    const [ta, ka] = track[i], [tb, kb, e] = track[i + 1] as Step;
    if (t <= tb) return blend(K[ka], K[kb], (e ?? easeFn)(clamp01((t - ta) / (tb - ta))));
  }
  return K[track[track.length - 1][1]];
}

export type Ur5eHandle = {
  root: THREE.Group; tcp: THREE.Object3D | null; gripper: THREE.Object3D | null;
  /** the gripper's world pose at story time t (the scroll timeline) */
  tcpAt: (t: number) => THREE.Matrix4 | null;
};

const Ur5eStation = forwardRef<Ur5eHandle, { progress: React.RefObject<number> }>(function Ur5eStation({ progress }, ref) {
  const { scene } = useGLTF("/models/ur5e_rg2.glb");
  const root = useRef<THREE.Group>(null!);
  const model = useMemo(() => scene.clone(true), [scene]);
  const j = useRef<THREE.Object3D[]>([]);
  const fingers = useRef<{ outer: THREE.Object3D[]; finger: THREE.Object3D[]; inner: THREE.Object3D[] }>({ outer: [], finger: [], inner: [] });
  const tcp = useRef<THREE.Object3D | null>(null);

  useEffect(() => {
    j.current = [1, 2, 3, 4, 5, 6].map((i) => model.getObjectByName(`ur5e_j${i}`)!);
    for (const s of ["left", "right"]) {
      fingers.current.outer.push(model.getObjectByName(`rg2_${s}_outer`)!);
      fingers.current.finger.push(model.getObjectByName(`rg2_${s}_finger`)!);
      fingers.current.inner.push(model.getObjectByName(`rg2_${s}_inner`)!);
    }
    tcp.current = model.getObjectByName("rg2_tcp") ?? null;
    model.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }, [model]);

  const apply = (pose: KeyPose) => {
    pose.q.forEach((a, i) => { j.current[i].rotation.set(0, a, 0); });   // joints: Blender local Z = glTF local Y
    const a = pose.open;                                    // RG2 linkage: every joint mimics finger_joint
    fingers.current.outer.forEach((o) => o.rotation.set(-a, 0, 0));
    fingers.current.finger.forEach((o) => o.rotation.set(a, 0, 0));
    fingers.current.inner.forEach((o) => o.rotation.set(-a, 0, 0));
  };
  useImperativeHandle(ref, () => ({
    root: root.current,
    tcp: tcp.current,
    gripper: model.getObjectByName("rg2_base") ?? null,
    tcpAt: (tt: number) => {
      if (!j.current[0] || !tcp.current) return null;
      apply(along(SCROLL, tt));
      root.current.updateMatrixWorld(true);
      return tcp.current.matrixWorld.clone();
    },
  }));

  useFrame(() => {
    if (!j.current.length || !j.current[0]) return;
    const t = progress.current ?? 0;
    // it comes up as the tank leaves the Asimov: before that it would cross behind the Menlo text
    const k = THREE.MathUtils.smoothstep(t, 1.98, 2.17);
    root.current.scale.setScalar(Math.max(0.001, k));
    root.current.visible = k > 0.001 && t < T.p02Depart;    // later shots look back this way: keep the dark empty
    apply(along(SCROLL, t));
  });

  const s = STATION.ur5e;
  return (
    <>
      <group ref={root} position={[s.x, -STEP.h, s.z]} rotation={[0, s.th, 0]}>
        <primitive object={model} />
      </group>
      <Step progress={progress} />
      <BaseShadow progress={progress} />
    </>
  );
});

/** The step between level 1 and level 2 (STEP in motion.ts): a solid wall along the edge of level 2 (three straight
 *  runs), a shade darker than the floor, with a dark line along its top. Solid boxes, so nothing shows through. */
function Step({ progress }: { progress: React.RefObject<number> }) {
  const group = useRef<THREE.Group>(null!);
  // only near P-01: later shots look back this way, and at night the edge drew a stray line across the view
  const mats = useRef<(THREE.Material | null)[]>([]);
  const mat = (i: number) => (m: THREE.Material | null) => { mats.current[i] = m; };
  useFrame(() => {
    const t = progress.current ?? 0;
    // it fades in as the tank comes near (always at full height): before that it would run behind the Menlo text
    const k = THREE.MathUtils.smoothstep(t, 2.12, 2.4);
    group.current.visible = k > 0.001 && t < T.p02Depart;
    for (const m of mats.current) if (m) m.opacity = k;
  });
  const S = STEP, T2 = 0.02, L = 40;                       // it runs on out of sight (it hides after P-02)
  // [x, z, length along x, length along z] of each wall box; each sits just inside level 2, its face on the edge
  const runs: [number, number, number, number][] = [
    [S.x0 + T2 / 2, (S.z + L) / 2, T2, L - S.z],             // x = x0, from z = STEP.z outwards
    [(S.x0 + S.x1 + T2) / 2, S.z + T2 / 2, S.x1 - S.x0 + T2, T2],   // z = STEP.z, between x0 and x1 (and over the corner)
    [S.x1 + T2 / 2, (S.z - L) / 2, T2, L + S.z],             // x = x1, from z = STEP.z the other way
  ];
  // foot shadow strips: [x, z, length, width, turn]; the texture is dark along its top edge (it lies against the wall)
  // the wall's sun shadow on level 1, drawn along its whole length (the sun's shadow map only covers about 2 m round
  // the tank). Its width is the wall height times the sun's slope (sun at (+0.9, 3.6, +0.7) from the target: World),
  // plus a soft edge; the walls themselves cast no shadow, so there is no seam.
  const SX = S.h * (0.9 / 3.6) + 0.02, SZ = S.h * (0.7 / 3.6) + 0.02;
  const foot: [number, number, number, number, number][] = [
    [S.x0 - SX / 2, (S.z + L) / 2, L - S.z, SX, -Math.PI / 2],     // along x = x0, falls to -x
    [(S.x0 + S.x1) / 2, S.z - SZ / 2, S.x1 - S.x0 + SX, SZ, 0],    // along z = STEP.z, falls to -z
    [S.x1 - SX / 2, (S.z - L) / 2, L + S.z, SX, -Math.PI / 2],     // along x = x1, falls to -x
  ];
  const footTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas"); c.width = 4; c.height = 64;
    const g = c.getContext("2d")!, gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, "rgba(0,0,0,0.24)"); gr.addColorStop(0.7, "rgba(0,0,0,0.2)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    return new THREE.CanvasTexture(c);
  }, []);
  // the riser face: a soft fade, a little darker at its foot, so it reads as a lit face and not a flat band
  const riserTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas"); c.width = 4; c.height = 64;
    const g = c.getContext("2d")!, gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.7, "#ecece8"); gr.addColorStop(1, "#c9c9c3");
    g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    return tx;
  }, []);
  const edge = useMemo(() => new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(S.x0, 0.0006, L), new THREE.Vector3(S.x0, 0.0006, S.z), new THREE.Vector3(S.x1, 0.0006, S.z), new THREE.Vector3(S.x1, 0.0006, -L),
  ]), [S]);
  return (
    <group ref={group}>
      {/* (the top stays 2 mm under the level 2 floor, so the two never flicker against each other) */}
      {runs.map(([x, z, w, d], i) => (
        <mesh key={i} position={[x, -S.h / 2 - 0.001, z]} receiveShadow>
          <boxGeometry args={[w, S.h - 0.002, d]} />
          <meshStandardMaterial ref={mat(3 + i)} transparent color="#dcdcd6" roughness={0.9} map={riserTex} />
        </mesh>
      ))}
      <line>
        <primitive object={edge} attach="geometry" />
        <lineBasicMaterial ref={mat(6)} transparent color="#5c5c58" />
      </line>
      {/* the wall's shadow on level 1, the whole way along, so level 2 reads as a raised platform */}
      {foot.map(([x, z, w, d, rot], i) => (
        <mesh key={`f${i}`} position={[x, -S.h + 0.0008, z]} rotation={[-Math.PI / 2, 0, rot]} renderOrder={1}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial ref={mat(i)} map={footTex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** A soft dark patch on the floor under the arm's base, where it stands (contact shadow). It hides with the arm (the
 *  wide shot at SENTINEL looks back this way). */
function BaseShadow({ progress }: { progress: React.RefObject<number> }) {
  const mesh = useRef<THREE.Mesh>(null!);
  useFrame(() => { const t = progress.current ?? 0; mesh.current.visible = t > 2.1 && t < T.p02Depart; });
  const tex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 20, 64, 64, 64);
    r.addColorStop(0, "rgba(0,0,0,0.42)"); r.addColorStop(0.55, "rgba(0,0,0,0.16)"); r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  const b = keysJson.arm_base, U = STATION.ur5e;
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} position={[U.x + b[0], -STEP.h + 0.0008, U.z - b[1]]}>
      <planeGeometry args={[0.32, 0.32]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export default Ur5eStation;
useGLTF.preload("/models/ur5e_rg2.glb");
