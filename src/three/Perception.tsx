"use client";
// Perception boxes: the site's visual language. Dashed boxes with an inverted mono label chip follow real objects on
// screen, like a detector's output. Each target gives an object, a label and when it is visible. The boxes are plain
// DOM elements over the canvas, moved every frame (no React re-render).
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

export type Target = {
  id: string;
  objects: () => THREE.Object3D[];          // the box covers all of them
  label: () => string;
  short?: string;                           // a shorter label for phones (the chips there have little room)
  visible: (t: number) => number;           // 0 hidden ... 1 shown
  pad?: number;                             // extra space round the object, px
};

const CHIP_H = 18, EDGE = 4, GAP = 2;   // phone chips: height (micro step, 3 px padding), screen edge margin, gap
const TOP = 44;                          // phone chips stay below the site name in the top bar
const corners = Array.from({ length: 8 }, () => new THREE.Vector3());

function screenBox(objs: THREE.Object3D[], cam: THREE.Camera, w: number, h: number, cache: WeakMap<THREE.Object3D, THREE.Box3>) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0;
  for (const o of objs) {
    if (!o.visible) continue;
    let lb = cache.get(o);
    if (!lb) {                              // local box, once (in the object's own frame)
      o.updateWorldMatrix(true, true);
      const inv = o.matrixWorld.clone().invert();
      lb = new THREE.Box3();
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh || !m.visible) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        lb!.union(m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
      });
      cache.set(o, lb);
    }
    if (lb.isEmpty()) continue;
    const { min, max } = lb;
    let i = 0;
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) corners[i++].set(x, y, z);
    for (const c of corners) {
      c.applyMatrix4(o.matrixWorld).project(cam);
      if (c.z > 1) continue;              // behind the camera: its place on the screen means nothing
      x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); y0 = Math.min(y0, c.y); y1 = Math.max(y1, c.y);
      n++;
    }
  }
  if (!n) return null;
  // an edge stays at most 60 px outside the screen: near the camera a box grew to over a million px, and painting its
  // dashed border stopped the page for 100 ms and more
  const lim = (v: number, max: number) => Math.min(max + 60, Math.max(-60, v));
  return { left: lim(((x0 + 1) / 2) * w, w), right: lim(((x1 + 1) / 2) * w, w), top: lim(((1 - y1) / 2) * h, h), bottom: lim(((1 - y0) / 2) * h, h) };
}

export default function Perception({ targets, progress, dark }: { targets: Target[]; progress: React.RefObject<number>; dark: (t: number) => number }) {
  const { camera, size } = useThree();
  const els = useRef<Map<string, { box: HTMLDivElement; chip: HTMLSpanElement; w: number }>>(new Map());
  const cache = useMemo(() => new WeakMap<THREE.Object3D, THREE.Box3>(), []);
  const layer = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = document.createElement("div");
    root.className = "perception";
    document.body.appendChild(root);
    layer.current = root;
    for (const t of targets) {
      const box = document.createElement("div"); box.className = "pbox";
      const chip = document.createElement("span"); chip.className = "pchip";
      box.appendChild(chip); root.appendChild(box);
      els.current.set(t.id, { box, chip, w: 0 });
    }
    return () => { root.remove(); els.current.clear(); };
  }, [targets]);

  useFrame(() => {
    const t = progress.current ?? 0;
    // measure with this frame's camera: three only updates the matrices when it draws, after this, so without this
    // the boxes used the camera of the frame before and shook while the camera moved
    camera.updateMatrixWorld();
    if (layer.current) layer.current.classList.toggle("perception-dark", dark(t) > 0.5);
    // phones: short labels, chips kept inside the screen and pushed apart where they overlap (desktop: as placed)
    const phone = size.width < 720;
    const placed: { chip: HTMLSpanElement; x: number; y: number; w: number }[] = [];
    for (const tg of targets) {
      const e = els.current.get(tg.id);
      if (!e) continue;
      const v = tg.visible(t);
      if (v <= 0.01) { e.box.style.opacity = "0"; continue; }
      const objs = tg.objects().filter(Boolean);
      for (const o of objs) o.updateWorldMatrix(true, false);   // and this frame's place of the part
      const r = objs.length ? screenBox(objs, camera, size.width, size.height, cache) : null;
      if (!r || r.right < 0 || r.left > size.width || r.bottom < 0 || r.top > size.height) { e.box.style.opacity = "0"; continue; }
      const pad = tg.pad ?? 8;
      e.box.style.opacity = String(v);
      e.box.style.transform = `translate(${r.left - pad}px, ${r.top - pad}px)`;
      e.box.style.width = `${r.right - r.left + pad * 2}px`;
      e.box.style.height = `${r.bottom - r.top + pad * 2}px`;
      const text = phone && tg.short ? tg.short : tg.label();
      if (e.chip.textContent !== text) { e.chip.textContent = text; e.w = 0; }
      if (phone) {
        if (!e.w) e.w = e.chip.offsetWidth;
        placed.push({ chip: e.chip, x: r.left - pad - 1, y: r.top - pad - CHIP_H - 1, w: e.w });
      } else if (e.chip.style.transform) e.chip.style.transform = "";
    }
    if (!phone) return;
    // top to bottom: clamp each chip into the screen, then move it down below any chip placed before it that it overlaps
    placed.sort((a, b) => a.y - b.y);
    const done: { x: number; y: number; w: number }[] = [];
    for (const c of placed) {
      const x = Math.min(Math.max(c.x, EDGE), size.width - EDGE - c.w);
      let y = Math.max(c.y, TOP);
      for (let k = 0, moved = true; moved && k < 8; k++) {
        moved = false;
        for (const d of done) {
          if (x < d.x + d.w + GAP && d.x < x + c.w + GAP && y < d.y + CHIP_H + GAP && d.y < y + CHIP_H + GAP) { y = d.y + CHIP_H + GAP; moved = true; }
        }
      }
      done.push({ x, y, w: c.w });
      const tf = x === c.x && y === c.y ? "" : `translate(${x - c.x}px, ${y - c.y}px)`;
      if (c.chip.style.transform !== tf) c.chip.style.transform = tf;
    }
  });
  return null;
}
