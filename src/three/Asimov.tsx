"use client";
// Menlo Research: the Asimov 1 humanoid at full size (official open model, see tank-render/assets/CREDITS.md). It runs up like
// a giant, leaps and grabs for the tank with one hand; the tank swerves away and the hand closes on air. The scroll plays the
// baked performance (one frame each 0.01 screens round the miss: tank-render/scripts/asimov_poses.py).
import { forwardRef, useImperativeHandle, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { ASIMOV, STEP, T } from "./motion";
import play from "../../public/models/asimov1_keys.json";

const { lerp, smoothstep, clamp } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);

const Asimov = forwardRef<THREE.Object3D[], { progress: React.RefObject<number> }>(function Asimov({ progress }, ref) {
  const { scene } = useGLTF("/models/asimov1.glb");
  const rig = useMemo(() => {
    const model = scene.clone(true);
    const joints = play.joints.map((name, i) => {
      const node = model.getObjectByName(name)!;
      return { node, rest: node.quaternion.clone(), axis: new THREE.Vector3(...play.axes[i]).normalize() };
    });
    const fingers: { node: THREE.Object3D; rest: THREE.Quaternion; side: number }[] = [], meshes: THREE.Object3D[] = [];
    model.traverse((o) => {
      const m = /^(left|right)_[fg]\d$/.exec(o.name);
      if (m) fingers.push({ node: o, rest: o.quaternion.clone(), side: m[1] === "left" ? -1 : 1 });
      if ((o as THREE.Mesh).isMesh) { o.castShadow = !/_[fg]\d_mesh/.test(o.name) && !/_[fg]\d$/.test(o.parent?.name ?? "");   // (the fingers' own shadows are too small to see)
        o.receiveShadow = true; meshes.push(o); }
    });
    return { model, joints, fingers, meshes, pelvis: model.getObjectByName("pelvis_link")! };
  }, [scene]);
  useImperativeHandle(ref, () => rig.meshes, [rig]);
  const q = useMemo(() => new THREE.Quaternion(), []);

  useFrame(() => {
    const t = progress.current ?? 0;
    rig.model.visible = t > T.cut && t < ASIMOV.miss + 0.4;    // (behind the camera by then)
    if (!rig.model.visible) return;
    const f = clamp((t - ASIMOV.miss - play.t0) / play.dt, 0, play.frames.length - 1.001), i = Math.floor(f), u = f - i;
    const a = play.frames[i], b = play.frames[i + 1];
    rig.pelvis.position.set(lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u));
    rig.pelvis.quaternion.set(a[3], a[4], a[5], a[6]).slerp(q.set(b[3], b[4], b[5], b[6]), u);
    rig.joints.forEach((j, k) => j.node.quaternion.copy(j.rest).multiply(q.setFromAxisAngle(j.axis, lerp(a[k + 7], b[k + 7], u))));
    const s = t - ASIMOV.miss;                                 // the right hand: loose, wide open in the air, closed on the miss
    const grab = 0.4 - 0.35 * smoothstep(s, -0.18, -0.08) + 0.85 * smoothstep(s, 0.0, 0.035) - 0.4 * smoothstep(s, 0.08, 0.2);
    for (const g of rig.fingers) g.node.quaternion.copy(g.rest).multiply(q.setFromAxisAngle(UP, g.side * (g.side > 0 ? grab : 0.25)));
  });
  return <primitive object={rig.model} position={[ASIMOV.x, -STEP.h, ASIMOV.z]} rotation-y={ASIMOV.th} />;
});
export default Asimov;
useGLTF.preload("/models/asimov1.glb");
