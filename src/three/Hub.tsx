"use client";
// The hub: the trip ends with the tank parked, seen from above, and the four destinations (Projects, Resume, Creative,
// Skills) in the bottom row of the page grid (.hub-opts in app/page.tsx). For each option this finds the point on the
// floor just above it on screen (live.hubTargets): the tank drives off towards the one clicked (Tank.tsx).
import { useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { T } from "./motion";
import { live } from "./live";

export default function Hub({ progress }: { progress: React.RefObject<number> }) {
  const { size, camera } = useThree();
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const floor = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);

  useFrame(() => {
    const t = progress.current ?? 0;
    if (t < T.hubArrive - 0.1) { live.hubTargets = []; return; }
    if (live.hubGo >= 0 && live.hubTargets.length === 4) return;   // the target stays put while the tank drives off
    const out: { x: number; z: number }[] = [];
    document.querySelectorAll<HTMLElement>(".hub-opts .opt").forEach((el) => {
      const r = el.getBoundingClientRect();
      ndc.set(((r.left + r.width / 2) / size.width) * 2 - 1, -((r.top - size.height * 0.04) / size.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(floor, hit)) out.push({ x: hit.x, z: hit.z });
    });
    live.hubTargets = out.length === 4 ? out : [];
  });
  return null;
}
