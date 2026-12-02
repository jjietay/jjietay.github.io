"use client";
// The hub: the tracks of the tank's drive off to a page, while it drives (live.hubTrail). They are not kept: back from
// a side page, the floor at the hub is clean again. Ribbons and shader: trackRibbon.ts.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ribbon, trackFrag, vert, type Pt } from "./trackRibbon";
import { live } from "./live";
import { T } from "./motion";

const TRACK_Y = 0.107, TRACK_W = 0.042;
type Pose = { x: number; z: number; th: number };

/** The two track ribbons of one drive. */
function prints(path: Pose[]) {
  if (path.length < 2) return null;
  const side = (off: number): Pt[] => path.map((p) => ({ x: p.x + Math.sin(p.th) * off, z: p.z + Math.cos(p.th) * off, t: 0 }));
  return mergeGeometries([ribbon(side(-TRACK_Y), TRACK_W, 0.0009).g, ribbon(side(TRACK_Y), TRACK_W, 0.0009).g]);
}

export default function HubTrails({ progress }: { progress: React.RefObject<number> }) {
  const group = useRef<THREE.Group>(null!);
  const liveMesh = useRef<THREE.Mesh>(null!);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: trackFrag, transparent: true, depthWrite: false,
    uniforms: { uNow: { value: 1e6 }, uInk: { value: new THREE.Color("#0e0e0e") }, uFade: { value: 1 } },
    polygonOffset: true, polygonOffsetFactor: -1,
  }), []);
  const seen = useRef(0);
  useEffect(() => () => { liveMesh.current?.geometry.dispose(); }, []);

  useFrame(() => {
    const t = progress.current ?? 0;
    // the tracks to the pages fade out as the visitor scrolls back from the hub, and in again on the way down
    const fade = THREE.MathUtils.smoothstep(t, T.hubArrive - 0.45, T.hubArrive - 0.02);
    mat.uniforms.uFade.value = fade;
    group.current.visible = fade > 0.005;
    const n = live.hubTrail.length;
    if (n !== seen.current) {                              // the drive now: rebuild its prints as it grows
      seen.current = n;
      const g = prints(live.hubTrail);
      liveMesh.current.geometry.dispose();
      liveMesh.current.geometry = g ?? new THREE.BufferGeometry();
    }
  });

  return (
    <group ref={group}>
      <mesh ref={liveMesh} material={mat} frustumCulled={false} renderOrder={1} />
    </group>
  );
}
