"use client";
// Beat: MOVE. The two tracks leave prints on the floor (with the link pattern of the real track), so the floor keeps
// the whole trip: at the hub the visitor looks back along everything the tank did. Drawn from the route in motion.ts,
// so the prints are always the exact path the tank drives. (The dashed plan line and the goal boxes were removed on
// 2026-11-28 for a cleaner floor.)
import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { darkness, poseAt, ROUTE, T } from "../motion";
import { ribbon, trackFrag, vert, type Pt } from "../trackRibbon";

const DAY = new THREE.Color("#0e0e0e"), NIGHT = new THREE.Color("#ecece8");
const TRACK_Y = 0.107;          // track centre from the tank centre (m), as in Tank.tsx
const TRACK_W = 0.042;          // track width (m)
const T_END = ROUTE[ROUTE.length - 1].t;

/** Sample the route; keep a point only when that line moved (so stops add nothing). `from`/`to` limit the time. */
function sampleLine(offset: number, from = 0, to = T_END) {
  const pts: Pt[] = [];
  for (let t = from; t <= to + 1e-6; t += 0.004) {
    const p = poseAt(t);
    const x = p.x + Math.sin(p.th) * offset, z = p.z + Math.cos(p.th) * offset;
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(x - last.x, z - last.z) > 0.002) pts.push({ x, z, t });
  }
  return pts;
}

/** Story time when the prints are hidden (they fade over 0.12 at each end). */
const HIDE = [T.p02Depart - 0.2, T.sentinelArrive + 0.35] as const;

export default function TrackPrints({ progress }: { progress: React.RefObject<number> }) {
  const ink = useMemo(() => new THREE.Color(), []);
  const { tracks, trackMat } = useMemo(() => {
    // no prints while the arm carries the tank (it is in the air)
    const prints = (off: number) => mergeGeometries([
      ribbon(sampleLine(off, 0, T.arm.closed), TRACK_W, 0.0009).g,
      ribbon(sampleLine(off, T.arm.place, T_END), TRACK_W, 0.0009).g,
    ]);
    const trackMat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: trackFrag, transparent: true, depthWrite: false,
      uniforms: { uNow: { value: 0 }, uInk: { value: new THREE.Color() }, uFade: { value: 1 } },
      polygonOffset: true, polygonOffsetFactor: -1,
    });
    return { tracks: [prints(-TRACK_Y), prints(TRACK_Y)], trackMat };
  }, []);

  useFrame(() => {
    const t = progress.current ?? 0;
    const d = darkness(t);
    ink.copy(DAY).lerp(NIGHT, d);
    trackMat.uniforms.uNow.value = t;
    trackMat.uniforms.uInk.value.copy(ink);
    // JJ (2026-11-30): no prints in the shot where the tank leaves P-02 and drives towards the camera (they lay
    // behind it as a road): they fade out as that shot starts and come back once the sensor camera has pulled out
    const hide = Math.min(1, Math.max(0, (t - HIDE[0]) / 0.12)) * Math.min(1, Math.max(0, (HIDE[1] - t) / 0.12));
    trackMat.uniforms.uFade.value = (1 + 0.6 * d) * (1 - hide);   // the prints glow a little at night
  });

  return (
    <group>
      {tracks.map((g, i) => <mesh key={i} geometry={g} material={trackMat} frustumCulled={false} renderOrder={1} />)}
    </group>
  );
}
