"use client";
// The station after the flat run: P-06 Knowledge Space, the 1096 published notes as a cloud the tank drives through
// (real data). (ST Engineering is flat, not 3D: components/FlatRun.tsx.)
import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { darkness, poseAt, STATION, T } from "./motion";
import { live, setLive } from "./live";
import notes from "@/content/data/notes.json";
import layout from "@/content/data/notes_layout.json";
import { sentinelAt } from "./sentinelData";
export { sentinelAt };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (u: number) => { u = clamp01(u); return u * u * (3 - 2 * u); };

// ---------------------------------------------------------------- P-06: Knowledge Space
const SITE = "https://knowledge-space-vault.pages.dev";
// The cloud lies along the route, low enough that the tank drives through its middle. Layout units -> metres:
const CLOUD_SCALE = new THREE.Vector3(1.25, 0.62, 0.55);
const CLOUD_Y = 0.2;
const PUSH_R = 0.24;      // notes closer than this to the tank move out of its way (m)

/** Notes motion blur: the part of the frame's camera move that a note smears over, and its longest smear (radii). */
const SHUTTER = 0.5, BLUR_MAX = 1.2;

export function NotesGraph({ progress }: { progress: React.RefObject<number> }) {
  const N = STATION.notes;
  const inst = useRef<THREE.InstancedMesh>(null!);
  const lines = useRef<THREE.LineSegments>(null!);
  const group = useRef<THREE.Group>(null!);
  const tip = useRef<HTMLDivElement | null>(null);
  const warmed = useRef(0);
  const pos = layout.pos as number[][];
  const count = pos.length;
  const cur = useMemo(() => new Float32Array(count * 3), [count]);     // where each note is now (local units)
  const lineGeo = useMemo(() => {
    const arr = new Float32Array(notes.links.length * 6);
    notes.links.forEach(([a, b], i) => { arr.set(pos[a], i * 6); arr.set(pos[b], i * 6 + 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(arr, 3)); return g;
  }, [pos]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const prevCam = useRef({ x: 0, y: 0, z: 0, ok: false });

  useEffect(() => {
    const d = document.createElement("div"); d.className = "note-tip"; document.body.appendChild(d); tip.current = d;
    return () => d.remove();
  }, []);

  useFrame((state, dt) => {
    const t = progress.current ?? 0;
    const show = smooth((t - (T.notesDepart - 0.35)) / 0.6) * (1 - smooth((t - (T.hubArrive + 0.1)) / 0.4));
    // the first two frames of the scene (under the loader), and the first two after it starts again under the colour of
    // the flat run (which still covers the screen, FlatRun.tsx), also draw the cloud, unseen (all its notes in one point
    // at its centre, the links clear), so its shaders are ready: compiled on first sight, they cost one long frame
    // (about 270 ms) just as the cloud comes in
    const warm = warmed.current < 2 || (live.sceneFrames < 2 && t >= T.flat[1] && t < T.runCut);
    if (warmed.current < 2) warmed.current++;
    group.current.visible = show > 0.01 || warm;
    if (!group.current.visible) { if (tip.current) tip.current.style.opacity = "0"; return; }
    const dark = darkness(t);
    // the tank in the cloud's own units: notes near it part to let it through, and close again behind it
    const pose = poseAt(t);
    const tx = (pose.x - N.x) / CLOUD_SCALE.x, ty = (0.09 - CLOUD_Y) / CLOUD_SCALE.y, tz = (pose.z - N.z) / CLOUD_SCALE.z;
    const field = layout.field as number[], degree = layout.degree as number[];
    const S = CLOUD_SCALE;
    const cam = state.camera.position, cx = cam.x - N.x, cy = cam.y - CLOUD_Y, cz = cam.z - N.z;   // camera, cloud-centred (m)
    // motion blur (JJ: the notes keep their round look at any scroll speed, only a little blur): the camera's move in
    // this frame; a note smears along its own motion across the view (the part of the move not along its line of
    // sight), SHUTTER of the frame's move, never longer than BLUR_MAX radii; a jump of the story (a link) is no blur
    const pc = prevCam.current;
    let mx = pc.ok ? pc.x - cam.x : 0, my = pc.ok ? pc.y - cam.y : 0, mz = pc.ok ? pc.z - cam.z : 0;
    if (Math.hypot(mx, my, mz) > 0.5) { mx = 0; my = 0; mz = 0; }
    pc.x = cam.x; pc.y = cam.y; pc.z = cam.z; pc.ok = true;
    const im = inst.current.instanceMatrix.array as Float32Array;
    for (let i = 0; i < count; i++) {
      // nodes grow out from their field's centre, staggered by field
      const u = smooth(show * 1.6 - field[i] * 0.06);
      let x = pos[i][0] * u, y = pos[i][1] * u, z = pos[i][2] * u;
      const dx = (x - tx) * CLOUD_SCALE.x, dy = (y - ty) * CLOUD_SCALE.y, dz = (z - tz) * CLOUD_SCALE.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < PUSH_R && d > 1e-5) {
        const k = (PUSH_R - d) / d;                      // out to the edge of the free space round the tank
        x += (dx * k) / CLOUD_SCALE.x; y += (dy * k) / CLOUD_SCALE.y; z += (dz * k) / CLOUD_SCALE.z;
      }
      cur[i * 3] = x; cur[i * 3 + 1] = y; cur[i * 3 + 2] = z;
      const r = (0.0016 + Math.min(0.0038, Math.log1p(degree[i]) * 0.0009)) * (i === live.note ? 2.6 : 1);
      // the group is scaled unevenly: undo it on the sphere so the notes stay round (world metres, then / S)
      const rc = Math.max(1e-5, r * u);
      // the blur: the note's motion relative to the camera, without the part along the line of sight
      let nx = x * S.x - cx, ny = y * S.y - cy, nz = z * S.z - cz;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const along = mx * nx + my * ny + mz * nz;
      let ux = mx - along * nx, uy = my - along * ny, uz = mz - along * nz;
      const ul = Math.hypot(ux, uy, uz);
      const a = rc + Math.min((SHUTTER * ul) / 2, BLUR_MAX * rc);          // half length along the motion
      const o = i * 16;
      if (ul < 1e-6 || a - rc < 1e-6) {
        im[o] = rc / S.x; im[o + 1] = 0; im[o + 2] = 0; im[o + 3] = 0;
        im[o + 4] = 0; im[o + 5] = rc / S.y; im[o + 6] = 0; im[o + 7] = 0;
        im[o + 8] = 0; im[o + 9] = 0; im[o + 10] = rc / S.z; im[o + 11] = 0;
      } else {
        ux /= ul; uy /= ul; uz /= ul;
        // two axes across the motion
        let vx = Math.abs(uy) < 0.9 ? 0 : 1, vy = Math.abs(uy) < 0.9 ? 1 : 0, vz = 0;
        const d = vx * ux + vy * uy; vx -= d * ux; vy -= d * uy; vz -= d * uz;
        const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
        const wx = uy * vz - uz * vy, wy = uz * vx - ux * vz, wz = ux * vy - uy * vx;
        im[o] = (ux * a) / S.x; im[o + 1] = (uy * a) / S.y; im[o + 2] = (uz * a) / S.z; im[o + 3] = 0;
        im[o + 4] = (vx * rc) / S.x; im[o + 5] = (vy * rc) / S.y; im[o + 6] = (vz * rc) / S.z; im[o + 7] = 0;
        im[o + 8] = (wx * rc) / S.x; im[o + 9] = (wy * rc) / S.y; im[o + 10] = (wz * rc) / S.z; im[o + 11] = 0;
      }
      im[o + 12] = x; im[o + 13] = y; im[o + 14] = z; im[o + 15] = 1;
    }
    inst.current.instanceMatrix.needsUpdate = true;
    const la = lineGeo.attributes.position as THREE.BufferAttribute, arr = la.array as Float32Array;
    notes.links.forEach(([a, b], i) => {
      arr[i * 6] = cur[a * 3]; arr[i * 6 + 1] = cur[a * 3 + 1]; arr[i * 6 + 2] = cur[a * 3 + 2];
      arr[i * 6 + 3] = cur[b * 3]; arr[i * 6 + 4] = cur[b * 3 + 1]; arr[i * 6 + 5] = cur[b * 3 + 2];
    });
    la.needsUpdate = true;
    (lines.current.material as THREE.LineBasicMaterial).opacity = 0.22 * show;
    (inst.current.material as THREE.MeshStandardMaterial).color.set(dark > 0.5 ? "#ecece8" : "#0e0e0e");
    if (tip.current) {
      if (live.note >= 0) {
        inst.current.getMatrixAt(live.note, m); v.setFromMatrixPosition(m).applyMatrix4(group.current.matrixWorld).project(state.camera);
        const x = ((v.x + 1) / 2) * state.size.width, y = ((1 - v.y) / 2) * state.size.height;
        tip.current.style.transform = `translate(${x + 10}px, ${y - 26}px)`;
        tip.current.style.opacity = "1";
        const n = notes.nodes[live.note];
        tip.current.textContent = n.title;                 // the note's own name only (JJ: no folder name)
      } else tip.current.style.opacity = "0";
    }
  });

  const over = (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); if (e.instanceId !== undefined && e.instanceId !== live.note) setLive("note", e.instanceId); document.body.style.cursor = "pointer"; };
  const out = () => { setLive("note", -1); document.body.style.cursor = ""; };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const id = e.instanceId;
    if (id === undefined) return;
    if (live.note !== id) { setLive("note", id); return; }        // phones: first tap shows the title, the second opens it
    window.open(SITE + notes.nodes[id].url, "_blank", "noopener");
  };

  return (
    <group ref={group} position={[N.x, CLOUD_Y, N.z]} scale={CLOUD_SCALE}>
      <instancedMesh ref={inst} args={[undefined, undefined, count]} onPointerMove={over} onPointerOut={out} onClick={click} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#0e0e0e" roughness={0.4} />
      </instancedMesh>
      <lineSegments ref={lines} geometry={lineGeo} frustumCulled={false}>
        <lineBasicMaterial color="#8a8a86" transparent opacity={0.2} depthWrite={false} />
      </lineSegments>
    </group>
  );
}
