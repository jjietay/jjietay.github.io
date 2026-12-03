"use client";
// The tank: pose from the route, rolling tracks (one instanced mesh per side, links placed on the real track loop
// every frame), turning sprockets and idlers, and a body that pitches when it brakes and leans a little in turns.
// The body motion comes from heavily filtered speeds, so it is smooth (no hum, no frame-to-frame shake).
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import { burst, groundY, HERO, HERO_OUT_SPEED, poseAt, STATION, STEP, T } from "./motion";
import { live, setLive } from "./live";
import { newHop, step as stepHop, stop as stopHop, type Hop } from "./bounce";
import { DIS, dissolvePatch } from "./dissolve";
import { partFor } from "@/content/parts";
import type { Ur5eHandle } from "./Ur5eStation";

// track geometry: the same numbers as tank-render/build_tank.py (metres, Blender tank frame: +X front, +Y left, +Z up)
const WHEEL_R = 0.019, TRACK_T = 0.0045, PATH_R = WHEEL_R + 0.0025;
const WHEEL_Z = PATH_R + TRACK_T * 0.5 + 0.0012;
const TRACK_Y = 0.08 + 0.006 + 0.042 / 2;
const PITCH = 0.0095;
const AXLES: Record<string, [number, number]> = { "1": [-0.0933, 0.0875], "-1": [-0.0881, 0.0927] };

type Loop = { xr: number; xf: number; L: number; perim: number; n: number };
const loops: Record<string, Loop> = Object.fromEntries(
  Object.entries(AXLES).map(([k, [xr, xf]]) => {
    const L = xf - xr, perim = 2 * L + 2 * Math.PI * PATH_R;
    return [k, { xr, xf, L, perim, n: Math.round(perim / PITCH) }];
  }),
);

/** Point (x, z) and pitch angle phi of a link at arc length s on one loop (Blender tank frame). */
function onLoop(lp: Loop, s: number, sag = 0): [number, number, number] {
  s = ((s % lp.perim) + lp.perim) % lp.perim;
  const arc = Math.PI * PATH_R;
  let x: number, z: number, nx: number, nz: number;
  // bottom run: on the floor it is straight; in the air (sag > 0) it hangs loose between the wheels
  if (s < lp.L) { x = lp.xr + s; z = WHEEL_Z - PATH_R - sag * Math.sin((Math.PI * (x - lp.xr)) / lp.L); nx = 0; nz = -1; }
  else if ((s -= lp.L) < arc) { const a = -Math.PI / 2 + s / PATH_R; nx = Math.cos(a); nz = Math.sin(a); x = lp.xf + nx * PATH_R; z = WHEEL_Z + nz * PATH_R; }
  else if ((s -= arc) < lp.L) { x = lp.xf - s; z = WHEEL_Z + PATH_R; nx = 0; nz = 1; z -= 0.0015 * Math.sin((Math.PI * (x - lp.xr)) / lp.L); }
  else { s -= lp.L; const a = Math.PI / 2 + s / PATH_R; nx = Math.cos(a); nz = Math.sin(a); x = lp.xr + nx * PATH_R; z = WHEEL_Z + nz * PATH_R; }
  return [x, z + TRACK_T * 0.45 * nz, Math.atan2(nx, nz)];
}

// The burst (P-02): part groups and where each one flies (kept close, so the whole tank, LiDAR included, stays in view), in the tank's own frame (three.js: +x front, +y up, +z right).
export type PartGroup = { key: string; label: string; short?: string; test: RegExp; off: [number, number, number] };   // short: the phone label
export const GROUPS: PartGroup[] = [
  { key: "lidar", label: "LIDAR / YDLIDAR X3 PRO / 7 HZ SCAN", short: "LIDAR", test: /^(lidar|lidar_standoff)/, off: [0, 0.26, 0] },   // well clear of the deck and its headers (JJ)
  // the Pico W has its own box; the top plate and the breadboard move with it but carry no label
  { key: "pico", label: "PICO W / MICRO-ROS", short: "PICO W", test: /^pico/, off: [-0.015, 0.235, 0] },      // lifts out of its breadboard
  { key: "deck", label: "", test: /^(top_plate|standoff_screw|screw_slot|Torus|breadboard|dupont|link_(red|black|x_))/, off: [-0.015, 0.16, 0] },
  { key: "posts", label: "", test: /^standoff(\d{3})?$/, off: [0, 0.1, 0] },
  { key: "pi", label: "RASPBERRY PI 4 / ROS 2 / NAV2 / EKF", short: "PI 4", test: /^(pi_case|rpi4b)/, off: [0.06, 0.11, 0] },
  { key: "mdd", label: "MDD10A / DUAL MOTOR DRIVER", short: "MDD10A", test: /^(mdd10a|md_)/, off: [0, 0.11, 0] },       // the Cytron board rises clear of the chassis
  { key: "power", label: "4S 18650 PACK / POWER BANK", short: "18650 PACK", test: /^(bat_(floor|side|end|rib|contact)|cell|powerbank|pb_)/, off: [-0.07, 0.1, 0] },
  { key: "camera", label: "CAMERA", test: /^cam_/, off: [0.11, 0, 0] },
  { key: "us_front", label: "HC-SR04 / E-STOP", short: "HC-SR04", test: /^us_front(_plug)?$/, off: [0.09, 0, 0] },
  { key: "us_back", label: "", test: /^us_back(_plug)?$/, off: [-0.09, 0, 0] },
  { key: "us_left", label: "", test: /^us_left(_plug)?$/, off: [0, 0, -0.09] },
  { key: "us_right", label: "", test: /^us_right(_plug)?$/, off: [0, 0, 0.09] },
  { key: "shell", label: "3D-PRINTED CHASSIS", short: "CHASSIS", test: /^shell/, off: [0, 0, 0] },
  { key: "track_l", label: "TRACK / SKID STEER", short: "TRACK", test: /^(track_1$|wheel_.*_1$|axle_1_)/, off: [0, 0, -0.12] },
  { key: "track_r", label: "", test: /^(track_-1$|wheel_.*_-1$|axle_-1_)/, off: [0, 0, 0.12] },
  // the motors slide straight out of their casings in the shell (same height as the casing)
  { key: "motor_l", label: "JGB37 MOTOR / HALL ENCODER", short: "JGB37", test: /^(motor_1$|gearbox_1$|motor_cap_1$|enc_(pcb|magnet|header|plug)_1$)/, off: [0, 0, -0.09] },   // fully out of the chassis (JJ), still inside the track
  { key: "motor_r", label: "", test: /^(motor_-1$|gearbox_-1$|motor_cap_-1$|enc_(pcb|magnet|header|plug)_-1$)/, off: [0, 0, 0.09] },
];
// wires and plugs: they join parts, so they hide while the tank is apart. When the parts are back, the wires go back
// in one after the other: each one drops the last few centimetres into place and fades in.
// (the four USB-A plugs in the Pi belong to their cables, not to the Pi)
const WIRE = /^(cable_|usb_a_|hdr_|enc_[lr]_|motor_(red|black)|us_(front|back|left|right)_(red|black|yellow|green|blue|orange|white|purple|teal|solder)|bat_lead|tape_|plug_)/;
const TRACK_LINK = /^link_-?1_\d+$/;
// the track treads of the model reach 2.3 mm below its origin: lift the tank by this much so they rest on the ground
const TREAD = 0.0025;

/** P-02: where the part under the mouse is on the screen (px, at its place, without the hop). The hover card
 *  (components/PartCard.tsx) opens beside this box, so it does not hide the part and its hop. */
export const partBox = { key: "", l: 0, r: 0, t: 0, b: 0 };

export type TankHandle = { group: THREE.Group; body: THREE.Group; parts: Map<string, THREE.Object3D>; groups: Map<string, THREE.Object3D[]> };

const Tank = forwardRef<TankHandle, { progress: React.RefObject<number>; arm: React.RefObject<Ur5eHandle | null> }>(function Tank({ progress, arm }, ref) {
  const { scene } = useGLTF("/models/tank.glb");
  const group = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const tracks = useRef<Record<string, THREE.InstancedMesh>>({});
  const wheels = useRef<{ obj: THREE.Object3D; side: string }[]>([]);
  const st = useRef({
    phase: { "1": 0, "-1": 0 } as Record<string, number>, prev: null as null | { x: number; z: number; th: number },
    v: 0, w: 0, vPrev: 0, acc: 0, pitch: 0, roll: 0, time: 0, ramp: 0, sag: 0, turn: 0,
    hero: { x: HERO.x, z: HERO.z, th: Math.PI / 2, v: 0, w: 0 }, wasHero: true, left: false,
    base: null as null | { x: number; z: number; th: number },
  });
  const { camera, gl } = useThree();

  const model = useMemo(() => scene.clone(true), [scene]);
  const parts = useMemo(() => new Map<string, THREE.Object3D>(), []);
  const groups = useMemo(() => new Map<string, THREE.Object3D[]>(), []);
  const wires = useRef<THREE.Object3D[]>([]);
  const bState = useRef({ b: 0, wire: 1, hub: { on: false, x: 0, z: 0, th: 0, v: 0, w: 0, go: 0 } });
  const rel = useRef<THREE.Matrix4 | null>(null);        // the tank in the gripper's frame, while the arm holds it

  useLayoutEffect(() => {
    // build once per model (React may run this twice in development): the second time, only take back what was built
    const built = model.userData.built as undefined | { groups: [string, THREE.Object3D[]][]; wires: THREE.Object3D[]; tracks: Record<string, THREE.InstancedMesh>; wheels: { obj: THREE.Object3D; side: string }[] };
    if (built) {
      groups.clear(); built.groups.forEach(([k, v]) => groups.set(k, v));
      wires.current = built.wires; tracks.current = built.tracks; wheels.current = built.wheels;
      return;
    }
    wheels.current = [];
    let linkMesh: THREE.Mesh | null = null;
    const links: THREE.Object3D[] = [];
    model.traverse((o) => {
      if (TRACK_LINK.test(o.name)) { links.push(o); if (!linkMesh && (o as THREE.Mesh).isMesh) linkMesh = o as THREE.Mesh; }
      if (o.name.startsWith("wheel_")) wheels.current.push({ obj: o, side: o.name.endsWith("-1") ? "-1" : "1" });
      if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; }
      parts.set(o.name, o);
    });
    links.forEach((o) => (o.visible = false));
    // The clear Pi case (transmission 1, thin wall). For a transmissive material three draws the whole scene a second
    // time each frame, into a full-size target, only so the case can show what is behind it: on a laptop GPU that
    // halved the frame rate wherever the tank was in view. Nearly the same look by blending: the case adds its
    // reflections (no diffuse light: a black base) and a faint grey haze (emissive), and dims the picture behind it.
    // Opacity and haze are matched on screen to the old frosted case (P-02, the P-01 close-up: within about 10 grey
    // levels on the paper and on the board); only its slight blur of what lies behind is gone. (Shared with the part
    // cards' copies: done once.)
    model.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
      if (!m || Array.isArray(m) || !m.transmission || m.userData.glass) return;
      m.userData.glass = true;
      m.transmission = 0;
      m.color.setRGB(0, 0, 0);
      m.emissive.setScalar(0.025);
      m.transparent = true; m.depthWrite = false; m.opacity = 0.32;
      m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
      m.needsUpdate = true;
    });
    if (linkMesh) {
      const lm = linkMesh as THREE.Mesh;
      for (const side of ["1", "-1"]) {
        const im = new THREE.InstancedMesh(lm.geometry, lm.material, loops[side].n);
        im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
        im.name = `track_${side}`;
        model.add(im);
        tracks.current[side] = im;
      }
    }
    for (const w of wheels.current) w.obj.userData.q0 = w.obj.quaternion.clone();
    // burst: sort the top-level parts into their groups; remember where each one sits
    groups.clear(); wires.current = [];
    for (const o of model.children) {
      o.userData.p0 = o.position.clone();
      if (WIRE.test(o.name)) { wires.current.push(o); continue; }   // merged below, with their own fading materials
      // parts with no side in their name (hall sensors, solder pads) follow the nearer motor
      let g = GROUPS.find((gr) => gr.test.test(o.name));
      if (!g && /^(hall_sensor|solder_pad)/.test(o.name)) g = GROUPS.find((gr) => gr.key === (o.position.z < 0 ? "motor_l" : "motor_r"));
      if (!g) continue;
      if (!groups.has(g.key)) groups.set(g.key, []);
      groups.get(g.key)!.push(o);
      o.userData.off = new THREE.Vector3(...g.off);
    }

    // Fewer draw calls: the model has about 400 small meshes, each drawn twice (shadow and picture). Merge them once,
    // here: one mesh per material within each burst group (they move together), the parts outside the groups the
    // same way, and the wires one mesh per colour (they come back colour by colour). Wheels (they turn) and the
    // instanced track links stay as they are. Only meshes bigger than 2 cm cast shadows.
    model.updateMatrixWorld(true);
    const inv = model.matrixWorld.clone().invert();
    const keepAlone = (o: THREE.Object3D) => o.name.startsWith("wheel_") || (o as THREE.InstancedMesh).isInstancedMesh;
    // materials with the same look count as one (the file has many copies of the same black, grey, ...)
    const same = new Map<string, THREE.Material>();
    const canon = (m: THREE.Material) => {
      const x = m as THREE.MeshStandardMaterial & { clearcoat?: number; transmission?: number };
      const k = [x.type, x.color?.getHexString(), x.roughness, x.metalness, x.map?.uuid, x.normalMap?.uuid, x.roughnessMap?.uuid,
        x.emissive?.getHexString(), x.transparent, x.opacity, x.clearcoat, x.transmission, x.side].join("|");
      if (!same.has(k)) same.set(k, m);
      return same.get(k)!;
    };
    const merge = (objs: THREE.Object3D[], name: string, wire: boolean) => {
      const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
      const kept: THREE.Object3D[] = [];
      for (const o of objs) {
        if (keepAlone(o)) { kept.push(o); continue; }
        let multi = false;
        o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && Array.isArray(m.material)) multi = true; });
        if (multi) { kept.push(o); continue; }
        o.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh || !m.visible) return;
          const g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
          for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
          if (!g.attributes.normal) g.computeVertexNormals();
          if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
          const mat = canon(m.material as THREE.Material);
          if (!buckets.has(mat)) buckets.set(mat, []);
          buckets.get(mat)!.push(g);
        });
        model.remove(o);
      }
      const out: THREE.Object3D[] = [...kept];
      buckets.forEach((geos, mat) => {
        const mixed = geos.some((g) => g.index) && geos.some((g) => !g.index);
        const g = mergeGeometries(mixed ? geos.map((x) => (x.index ? x.toNonIndexed() : x)) : geos);
        if (!g) return;
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, wire ? (() => { const k = mat.clone(); k.transparent = true; return k; })() : mat);
        mesh.name = `${name}_${out.length}`;
        mesh.castShadow = !wire && (g.boundingSphere?.radius ?? 0) > 0.02;
        mesh.receiveShadow = true;
        mesh.userData.p0 = new THREE.Vector3();
        model.add(mesh);
        out.push(mesh);
      });
      return out;
    };
    for (const [k, list] of groups) {
      const off = list.find((o) => o.userData.off)?.userData.off as THREE.Vector3;
      const merged = merge(list, `g_${k}`, false);
      merged.forEach((o) => { o.userData.off = off; if (!o.userData.p0) o.userData.p0 = o.position.clone(); });
      groups.set(k, merged);
    }
    const inGroup = new Set([...groups.values()].flat());
    const rest = model.children.filter((o) => !inGroup.has(o) && !wires.current.includes(o) && !TRACK_LINK.test(o.name) && !keepAlone(o));
    merge(rest, "rest", false);
    wires.current = merge(wires.current, "wire", true);
    // each wheel: its pieces (teeth, holes, bolts, rim) become one mesh per material, in the wheel's own frame, so
    // the wheel still turns as one
    for (const { obj } of wheels.current) {
      obj.updateMatrixWorld(true);
      const winv = obj.matrixWorld.clone().invert();
      const wb = new Map<THREE.Material, THREE.BufferGeometry[]>();
      const old: THREE.Object3D[] = [];
      obj.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        const g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(winv, m.matrixWorld));
        for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        const mat = canon(m.material);
        if (!wb.has(mat)) wb.set(mat, []);
        wb.get(mat)!.push(g);
        old.push(m);
      });
      if (!old.length) continue;
      // (the wheel object itself keeps its place in the tree, so it is emptied, not hidden: hiding it would hide the new meshes)
      old.forEach((m) => { if (m === obj) (m as THREE.Mesh).geometry = new THREE.BufferGeometry(); else m.parent?.remove(m); });
      wb.forEach((geos, mat) => {
        const mixed = geos.some((g) => g.index) && geos.some((g) => !g.index);
        const g = mergeGeometries(mixed ? geos.map((x) => (x.index ? x.toNonIndexed() : x)) : geos);
        if (!g) return;
        const mesh = new THREE.Mesh(g, mat); mesh.castShadow = true; mesh.receiveShadow = true;
        obj.add(mesh);
      });
    }
    model.userData.built = { groups: [...groups.entries()], wires: wires.current, tracks: tracks.current, wheels: wheels.current };
  }, [model, parts]);

  useImperativeHandle(ref, () => ({ group: group.current, body: body.current, parts, groups }), [parts, groups]);

  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const zAxis = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  const pos = useMemo(() => new THREE.Vector3(), []);

  // P-02: the part cards (components/PartCard.tsx). With a mouse: the card of the part under the pointer opens next
  // to the pointer, and closes when the pointer leaves the part. On touch screens (no hover): a tap opens the card of
  // that part, a tap on no part closes it. A drag turns the exploded tank (app/page.tsx) and opens nothing.
  // A part that gets a card floats up a little (three/bounce.ts).
  // The mouse is followed on the whole window (not on the canvas only: text panels and other layers over the canvas
  // take its events there, and then the canvas did not hear that the pointer left). Each frame (useFrame below) the
  // pick is done again where the pointer is now, so a card closes at once when the pointer is over anything that is
  // not the 3D view, when it leaves the window, or when the parts move away under a still pointer.
  const hover = useRef({ x: 0, y: 0, in: false, buttons: 0, offAt: 0, cursor: false });
  const hops = useMemo(() => new Map<string, Hop>(), []);
  const pickRef = useRef<(x: number, y: number) => string>(() => "");
  useEffect(() => {
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    // (only the visible top-level parts: the hidden track links and wires are skipped, which makes a pick 6x faster)
    const shown: THREE.Object3D[] = [];
    pickRef.current = (x: number, y: number) => {
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      shown.length = 0;
      for (const o of model.children) if (o.visible) shown.push(o);
      const hit = ray.intersectObjects(shown, true).find((h) => h.object.visible);
      let k = "";
      if (hit) {
        let o: THREE.Object3D | null = hit.object;
        while (o && o.parent !== model) o = o.parent;
        // (the deck has no card; the standoffs are hidden while the tank is apart and are never picked)
        for (const [g, list] of groups) if (o && list.includes(o)) { k = partFor(g) && g !== "posts" ? g : ""; break; }
      }
      // the Pico W is only a few pixels on screen (JJ: too hard to hit): a pointer within PICO_PAD px of its screen box
      // also picks it, unless it is on another part that has a card
      if (!k && picoNear(x, y, r)) k = "pico";
      return k;
    };
    const PICO_PAD = 18;
    const picoBox = new THREE.Box3(), corner = new THREE.Vector3();
    const picoNear = (x: number, y: number, r: DOMRect) => {
      const list = groups.get("pico");
      if (!list?.length) return false;
      picoBox.makeEmpty();
      for (const o of list) if (o.visible) picoBox.expandByObject(o);
      if (picoBox.isEmpty()) return false;
      let l = Infinity, rt = -Infinity, t = Infinity, b = -Infinity;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? picoBox.max.x : picoBox.min.x, i & 2 ? picoBox.max.y : picoBox.min.y, i & 4 ? picoBox.max.z : picoBox.min.z).project(camera);
        const sx = r.left + ((corner.x + 1) / 2) * r.width, sy = r.top + ((1 - corner.y) / 2) * r.height;
        l = Math.min(l, sx); rt = Math.max(rt, sx); t = Math.min(t, sy); b = Math.max(b, sy);
      }
      return x >= l - PICO_PAD && x <= rt + PICO_PAD && y >= t - PICO_PAD && y <= b + PICO_PAD;
    };
    const exploded = () => bState.current.b > 0.6;
    let down: { x: number; y: number } | null = null;
    const h = hover.current;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; h.buttons = e.buttons; };
    const onUp = (e: PointerEvent) => {
      h.buttons = 0;
      if (e.pointerType === "mouse") { down = null; return; }              // a mouse opens cards by hover only
      if (!down || !exploded() || e.target !== gl.domElement) { down = null; return; }
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
      if (moved > 6) return;                                // a drag turns the view; only a tap picks
      const k = pickRef.current(e.clientX, e.clientY);
      live.partHover = false;
      if (k && !hops.has(k)) hops.set(k, newHop());
      setLive("part", k === live.part ? "" : k);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      h.x = e.clientX; h.y = e.clientY; h.buttons = e.buttons; h.in = true;
      // over a text panel or any other layer: the card closes now, not one frame later
      if (e.target !== gl.domElement && live.part && live.partHover) setLive("part", "");
    };
    // the pointer left the window (no element under it now), or the window lost the focus
    const onOut = (e: PointerEvent) => { if (e.pointerType === "mouse" && !e.relatedTarget) h.in = false; };
    const onBlur = () => { h.in = false; };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerout", onOut);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onDown); window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerout", onOut);
      window.removeEventListener("blur", onBlur);
    };
  }, [camera, gl, model, groups, hops]);
  const upLocal = useMemo(() => new THREE.Vector3(), []);
  const qInv = useMemo(() => new THREE.Quaternion(), []);
  const box = useMemo(() => new THREE.Box3(), []);

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, Math.max(1e-3, dtRaw));
    const s = st.current;
    s.time += dt;
    const t = progress.current ?? 0;
    const p = { ...poseAt(t) };
    const bs = bState.current;
    let y = 0, carried: THREE.Matrix4 | null = null;

    if (t < T.cut) {
      // HERO: the visitor drives (W A S D / arrows / the phone joystick): skid steer, with a little inertia
      const h = s.hero, d = live.drive;
      if (!s.wasHero) { h.x = HERO.x; h.z = HERO.z; h.th = Math.PI / 2; h.v = 0; h.w = 0; s.left = false; s.base = null; }
      s.wasHero = true;
      if (t < T.heroOut) {
        if (s.base) { s.base = null; h.v = 0; h.w = 0; }      // back from the way out: drive on from where it is
        const k = 1 - Math.exp(-dt * 6);
        const fwd = THREE.MathUtils.clamp(Number(d.f) - Number(d.b) + live.stick.y, -1, 1);
        const turn = THREE.MathUtils.clamp(Number(d.l) - Number(d.r) - live.stick.x, -1, 1);
        h.v += (fwd * 0.42 - h.v) * k;
        // reversing (S without W) steers like a car in reverse (JJ): A and D turn the other way, so A + S swings the
        // back of the tank to the left (the joystick only below a small dead band, so the turn does not flip at the centre line)
        const rev = fwd < -0.15 ? -1 : 1;
        h.w += (turn * 1.9 * rev - h.w) * k;
        h.th += h.w * dt;
        h.x += Math.cos(h.th) * h.v * dt; h.z -= Math.sin(h.th) * h.v * dt;
        if (!s.left && Math.hypot(h.x - HERO.x, h.z - HERO.z) > HERO.r) { s.left = true; live.onLeaveHero?.(); }
        p.x = h.x; p.z = h.z; p.th = h.th;
      } else {
        // the way out: straight on from wherever it left the circle, at the speed the route starts with
        if (!s.base) s.base = { x: h.x, z: h.z, th: h.th };
        const b = s.base, dist = (t - T.heroOut) * HERO_OUT_SPEED;
        p.x = b.x + Math.cos(b.th) * dist; p.z = b.z - Math.sin(b.th) * dist; p.th = b.th;
        h.x = p.x; h.z = p.z;
      }
      live.heroPose = { x: p.x, z: p.z, th: p.th };
    } else {
      s.wasHero = false;
      y = groundY(p.x, p.z);
      // P-01: from the moment the fingers close until the tank is down on the platform, it hangs from the gripper
      const a = arm.current;
      if (a && t > T.arm.closed && t < T.arm.place) {
        if (!rel.current) {
          const atGrip = new THREE.Matrix4().compose(new THREE.Vector3(STATION.ur5e.x, TREAD - STEP.h, STATION.ur5e.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), STATION.ur5e.th), one);
          const tcp0 = a.tcpAt(T.arm.closed);
          if (tcp0) rel.current = tcp0.clone().invert().multiply(atGrip);
        }
        const tcp = a.tcpAt(t);
        if (tcp && rel.current) carried = tcp.clone().multiply(rel.current);
      }
    }

    // HUB: the tank stays parked while the visitor looks at the options (hovering does nothing). On a click it drives
    // straight ahead first, then curves round towards that option (a damped turn), speeding up smoothly, out of the
    // bottom of the screen (the option block grows over the screen at the same time: app/page.tsx).
    const hb = bs.hub;
    if (t >= T.hubArrive - 0.02 && live.hubTargets.length === 4) {
      if (!hb.on) { hb.on = true; hb.x = p.x; hb.z = p.z; hb.th = p.th; hb.v = 0; hb.w = 0; hb.go = 0; }
      const g = live.hubGo >= 0 ? live.hubTargets[live.hubGo] : null;
      if (g) {
        hb.go += dt;
        // first straight ahead for a moment, then it turns towards the option (a damped turn) while it drives on
        const err = Math.atan2(Math.sin(Math.atan2(-(g.z - hb.z), g.x - hb.x) - hb.th), Math.cos(Math.atan2(-(g.z - hb.z), g.x - hb.x) - hb.th));
        const steer = THREE.MathUtils.smoothstep(hb.go, 0.35, 0.6);
        hb.w += (22 * err * steer - 9.4 * hb.w) * dt;
        hb.th += hb.w * dt;
        const want = 0.9 * THREE.MathUtils.smoothstep(hb.go, 0.0, 0.85);
        hb.v += (want - hb.v) * (1 - Math.exp(-dt * 5));
        hb.x += Math.cos(hb.th) * hb.v * dt; hb.z -= Math.sin(hb.th) * hb.v * dt;
        // its tracks: the path is kept (live.hubTrail) and drawn by three/HubTrails; the page saves it for the next visit
        const last = live.hubTrail[live.hubTrail.length - 1];
        if (!last || Math.hypot(hb.x - last.x, hb.z - last.z) > 0.006) live.hubTrail.push({ x: hb.x, z: hb.z, th: hb.th });
      } else { hb.x = p.x; hb.z = p.z; hb.th = p.th; hb.v = 0; hb.w = 0; hb.go = 0; if (live.hubTrail.length) live.hubTrail = []; }
      p.x = hb.x; p.z = hb.z; p.th = hb.th;
    } else hb.on = false;
    live.hubPose = { x: p.x, z: p.z, th: p.th };
    // P-02: the visitor's turntable turn (smoothed, so a drag or the ease back is never a jump)
    s.turn += (live.turntable - s.turn) * (1 - Math.exp(-dt * 10));
    if (Math.abs(s.turn) > 1e-4) p.th += s.turn;

    if (carried) {
      carried.decompose(group.current.position, group.current.quaternion, pos);
    } else {
      // on the platform and the ramp: the tank rests on the highest ground under its tracks. Ground heights are taken
      // along its length; the line it rests on is the edge of their upper hull under its centre. So it tips over
      // the platform edge (it never cuts into it), and it lies flat on the ramp.
      if (t < T.cut) { y = groundY(p.x, p.z); s.ramp += (0 - s.ramp) * (1 - Math.exp(-dt * 12)); }
      else {
        const N = 9, half = 0.115, cx = Math.cos(p.th), cz = -Math.sin(p.th);
        const xs: number[] = [], gs: number[] = [];
        for (let i = 0; i < N; i++) { const u = -half + (2 * half * i) / (N - 1); xs.push(u); gs.push(groundY(p.x + cx * u, p.z + cz * u)); }
        const hull: number[] = [];                          // upper hull (monotone chain), as indices
        for (let i = 0; i < N; i++) {
          while (hull.length >= 2) {
            const a = hull[hull.length - 2], b = hull[hull.length - 1];
            if ((xs[b] - xs[a]) * (gs[i] - gs[a]) - (gs[b] - gs[a]) * (xs[i] - xs[a]) >= 0) hull.pop(); else break;
          }
          hull.push(i);
        }
        let slope = 0;
        for (let j = 0; j < hull.length - 1; j++) {
          const a = hull[j], b = hull[j + 1];
          if (xs[a] <= 0 && xs[b] >= 0) { slope = (gs[b] - gs[a]) / (xs[b] - xs[a]); break; }
        }
        s.ramp += (Math.atan(slope) - s.ramp) * (1 - Math.exp(-dt * 14));
        // the height goes with the tilt it has now: the track line is as low as it can be without going under any
        // ground point, so the tracks never sink in, also while it tips
        const k = Math.tan(s.ramp);
        y = Math.max(...xs.map((u, i) => gs[i] - k * u));
      }
      group.current.position.set(p.x, y + TREAD, p.z);
      group.current.rotation.set(0, p.th, s.ramp);
    }
    // the tracks hang loose while it is in the air
    // (never more than the gap under it, so the loose track can not go into the ground when the arm sets it down)
    const lift = group.current.position.y - TREAD - groundY(group.current.position.x, group.current.position.z);
    s.sag += (Math.min(1, Math.max(0, (lift - 0.004) / 0.02)) * 0.01 - s.sag) * (1 - Math.exp(-dt * 8));
    s.sag = Math.min(s.sag, Math.max(0, lift - 0.001));

    // burst: the scroll drives it
    bs.b = burst(t);
    for (const list of groups.values()) for (const o of list) o.position.copy(o.userData.p0).addScaledVector(o.userData.off, bs.b);
    // the standoffs (the tall posts between the deck and the chassis) are not shown in the exploded view: they fade
    // out in the first centimetre of the burst, while the parts start to move, and fade in again in the last
    // centimetre, when the parts are nearly home (each post mesh has its own copy of its material for this)
    const postOp = 1 - THREE.MathUtils.smoothstep(bs.b, 0.02, 0.12);
    for (const o of groups.get("posts") ?? []) {
      if (o.userData.postOp === postOp) continue;
      o.userData.postOp = postOp;
      o.visible = postOp > 0.01;
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        if (!m.userData.ownMat) {
          // (a copy loses the hand-over dissolve patch, three/dissolve.ts: give it to the copy again, or the posts
          // stay solid inside the point cloud at the start)
          const k = m.material.clone(); delete k.userData.disPatched; k.transparent = true; dissolvePatch(k);
          m.material = k; m.userData.ownMat = true; m.userData.shadow = m.castShadow;
        }
        m.material.opacity = postOp; m.material.depthWrite = postOp > 0.98;
        m.castShadow = m.userData.shadow && postOp > 0.5;
      });
    }
    // wires: out just before the parts fly apart; back in, one after the other, once the parts are home
    {
      let wantWire = t < T.burstOut - 0.12 || t > T.wiresIn[1] ? 1 : t < T.burstOut ? 1 - (t - (T.burstOut - 0.12)) / 0.12
        : t > T.wiresIn[0] ? (t - T.wiresIn[0]) / (T.wiresIn[1] - T.wiresIn[0]) : 0;
      // the hand-over (three/dissolve.ts): out before the tank breaks into points, back in after it is whole again
      if (t > DIS.wireOut[0] && t < DIS.wireIn[1]) {
        wantWire = Math.min(wantWire, t < T.cut ? 1 - Math.min(1, (t - DIS.wireOut[0]) / (DIS.wireOut[1] - DIS.wireOut[0]))
          : Math.max(0, (t - DIS.wireIn[0]) / (DIS.wireIn[1] - DIS.wireIn[0])));
      }
      bs.wire = wantWire;
    }
    const nW = wires.current.length;
    wires.current.forEach((o, i) => {
      const u = Math.min(1, Math.max(0, bs.wire * 1.7 - (i / Math.max(1, nW - 1)) * 0.7));
      const e = u * u * (3 - 2 * u);
      o.visible = e > 0.01;
      o.position.copy(o.userData.p0);
      o.position.y += (1 - e) * 0.03;
      if (o.userData.op !== e) {
        o.userData.op = e;
        o.traverse((c) => {
          const m = c as THREE.Mesh;
          if (!m.isMesh) return;
          for (const mt of Array.isArray(m.material) ? m.material : [m.material]) { mt.opacity = e; mt.depthWrite = e > 0.98; }
        });
      }
    });

    // speeds from the pose change (real time): forward speed v and turn rate w, filtered so the body stays calm
    let v = 0, w = 0;
    if (s.prev && !carried) {
      const dx = p.x - s.prev.x, dz = p.z - s.prev.z;
      v = (dx * Math.cos(p.th) - dz * Math.sin(p.th)) / dt;
      w = Math.atan2(Math.sin(p.th - s.turn - s.prev.th), Math.cos(p.th - s.turn - s.prev.th)) / dt;
    }
    s.prev = { x: p.x, z: p.z, th: p.th - s.turn };   // (the turntable turn is not driving: the tracks do not run for it)
    if (Math.abs(v) > 3 || Math.abs(w) > 12) { v = 0; w = 0; }   // a cut or a jump: no fake speed
    const kv = 1 - Math.exp(-dt * 14);
    s.v += (v - s.v) * kv; s.w += (w - s.w) * kv;
    const accRaw = (s.v - s.vPrev) / dt; s.vPrev = s.v;
    s.acc += (THREE.MathUtils.clamp(accRaw, -6, 6) - s.acc) * (1 - Math.exp(-dt * 5));

    // body: the nose lifts when it accelerates and dips when it brakes (it tips over the rear or the front track
    // end, so the tracks stay on the floor); a small lean in turns
    const k = 1 - Math.exp(-dt * 6);
    s.pitch += (THREE.MathUtils.clamp(s.acc * 0.012, -0.035, 0.035) * (carried ? 0 : 1) - s.pitch) * k;
    s.roll += (THREE.MathUtils.clamp(-s.v * s.w * 0.012, -0.02, 0.02) - s.roll) * k;
    const px = s.pitch > 0 ? -0.11 : 0.11;                  // tip point: rear track end (nose up) or front (nose down)
    body.current.rotation.set(s.roll, 0, s.pitch);
    body.current.position.set(px - px * Math.cos(s.pitch), -px * Math.sin(s.pitch), 0);
    // in the gripper the tracks keep turning slowly, as if the motors still try
    const slip = carried ? 0.06 : 0;

    // tracks: each side runs at v -/+ w * half track width (skid steer)
    for (const side of ["1", "-1"]) {
      const sideV = s.v - Number(side) * s.w * TRACK_Y + slip;
      s.phase[side] -= sideV * dt;                         // driving forward moves the ground run backwards
      const im = tracks.current[side];
      if (!im) continue;
      const lp = loops[side];
      for (let i = 0; i < lp.n; i++) {
        const [bx, bz, phi] = onLoop(lp, i * (lp.perim / lp.n) + s.phase[side], s.sag);
        // Blender tank frame -> glTF/three: (x, y, z) -> (x, z, -y); a turn about Blender +Y is a turn about three -Z
        pos.set(bx, bz, -Number(side) * TRACK_Y);
        q.setFromAxisAngle(zAxis, -phi);
        im.setMatrixAt(i, m4.compose(pos, q, one));
      }
      im.instanceMatrix.needsUpdate = true;
      for (const wh of wheels.current) {
        if (wh.side !== side) continue;
        const ang = -s.phase[side] / PATH_R;
        wh.obj.quaternion.copy(wh.obj.userData.q0).multiply(q.setFromAxisAngle(zAxis, -ang));
      }
    }

    // P-02: the mouse card. The pick is done on the parts at their places (before the hops are added), so a part that
    // hops away from under the pointer keeps its card. Only while the tank is apart and no button is held (a drag
    // turns the tank).
    const hv = hover.current, now = performance.now();
    let pointed = "", overView = false;
    if (bs.b > 0.6 && hv.in && hv.buttons === 0) {
      overView = hv.x >= 0 && hv.y >= 0 && hv.x < window.innerWidth && hv.y < window.innerHeight
        && document.elementFromPoint(hv.x, hv.y) === gl.domElement;
      if (overView) { group.current.updateMatrixWorld(true); pointed = pickRef.current(hv.x, hv.y); }
      if (pointed) {
        box.makeEmpty();
        for (const o of groups.get(pointed) ?? []) box.expandByObject(o);
        const r = gl.domElement.getBoundingClientRect(), pb = partBox;
        pb.key = pointed; pb.l = pb.t = Infinity; pb.r = pb.b = -Infinity;
        for (let i = 0; i < 8; i++) {
          pos.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
          const sx = r.left + ((pos.x + 1) / 2) * r.width, sy = r.top + ((1 - pos.y) / 2) * r.height;
          pb.l = Math.min(pb.l, sx); pb.r = Math.max(pb.r, sx); pb.t = Math.min(pb.t, sy); pb.b = Math.max(pb.b, sy);
        }
      }
    }
    if (pointed) {
      hv.offAt = 0;
      if (pointed !== live.part || !live.partHover) {
        if (!hops.has(pointed)) hops.set(pointed, newHop());
        live.partHover = true; setLive("part", pointed);
      }
    } else if (live.part && live.partHover) {
      // over the empty 3D view: a very short wait (a pointer that crosses a thin gap in a part keeps its card);
      // over a text panel or any other layer, or out of the window: at once
      if (!hv.offAt) hv.offAt = now + (overView ? 16 : 0);
      if (now >= hv.offAt) { hv.offAt = 0; setLive("part", ""); }
    } else hv.offAt = 0;
    if (hv.cursor !== !!pointed) { hv.cursor = !!pointed; gl.domElement.style.cursor = pointed ? "pointer" : ""; }
    // the lifts: the part with the open card floats up, the others sink back; straight up in world space (the tank's
    // own tilt is taken out); they fade out with the burst, so a scroll out of P-02 takes the parts home smoothly
    const fade = THREE.MathUtils.smoothstep(bs.b, 0.5, 0.9);
    let up = false;
    for (const [k, hp] of hops) { if (fade > 0) stepHop(hp, dt, k === live.part); else stopHop(hp); if (hp.y !== 0) up = true; }
    if (up) {
      model.updateWorldMatrix(true, false);
      model.getWorldQuaternion(qInv).invert();
      upLocal.set(0, 1, 0).applyQuaternion(qInv).divideScalar(model.getWorldScale(pos).x);
      for (const [k, hp] of hops) if (hp.y !== 0) for (const o of groups.get(k) ?? []) o.position.addScaledVector(upLocal, hp.y * fade);
    }
  });

  return (
    <group ref={group}>
      <group ref={body}>
        <primitive object={model} />
      </group>
    </group>
  );
});

export default Tank;
useGLTF.preload("/models/tank.glb");
