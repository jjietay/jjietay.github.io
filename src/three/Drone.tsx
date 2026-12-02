"use client";
// P-03 SENTINEL: the DJI Mini 3 Pro (the drone flown for the TRIDENT data). The camera has pulled out wide over the
// stopped tank; the drone flies into the frame, brakes into a hover between the camera and the tank (SENTINEL says
// DETECTED), then flies off round and away up into the dark, until the camera turns off (T.camDrop) and the 3D scene
// stops (T.flat). Its pose comes from droneFlight.ts, the same function the sensor camera (CameraRig.tsx) locks on.
// It leans into its acceleration, wobbles a little at the hover, and its props spin (with a blur) in real time.
// Its 672 parts are merged by material (a few draw calls); the propeller blades are found by shape and place and
// spin about their own motor.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { T } from "./motion";
import { droneAt } from "./droneFlight";

export type DroneHandle = { root: THREE.Group };

const Drone = forwardRef<DroneHandle, { progress: React.RefObject<number> }>(function Drone({ progress }, ref) {
  const { scene } = useGLTF("/models/mini3pro.glb");
  const root = useRef<THREE.Group>(null!);
  const tilt = useRef<THREE.Group>(null!);
  const strobe = useRef<THREE.Group>(null!);
  const glow = useRef<THREE.Sprite>(null!);
  // the glow: a soft round falloff (bright core, wide faint halo), drawn additive so it reads as light
  const glowTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.08, "rgba(255,255,255,0.85)");
    r.addColorStop(0.25, "rgba(235,240,255,0.25)"); r.addColorStop(1, "rgba(235,240,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    return tx;
  }, []);
  const st = useRef({ prev: new THREE.Vector3(), vel: new THREE.Vector3(), acc: new THREE.Vector3(), pitch: 0, roll: 0, init: false });

  const { body, props, discs } = useMemo(() => {
    scene.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    const centre = new THREE.Box3().setFromObject(scene).getCenter(new THREE.Vector3());
    // blades: long, flat parts out at the motors (more than 11 cm from the middle; the motors are 12.4 cm out). They
    // are not thin in height (they have pitch), and each prop has two, side by side round its motor.
    const box = new THREE.Box3(), size = new THREE.Vector3(), c = new THREE.Vector3();
    const blades: { m: THREE.Mesh; c: THREE.Vector3 }[] = [], rest: THREE.Mesh[] = [];
    for (const m of meshes) {
      box.setFromObject(m); box.getSize(size); box.getCenter(c);
      const r = Math.hypot(c.x - centre.x, c.z - centre.z);
      const blade = r > 0.11 && Math.max(size.x, size.z) > 0.055 && size.y < 0.035;
      if (blade) blades.push({ m, c: c.clone() }); else rest.push(m);
    }
    // a prop = a blade and its nearest blade; its motor axis is half-way between them (vertical)
    const hubs: { mc: THREE.Vector3; list: THREE.Mesh[] }[] = [];
    const lone: { m: THREE.Mesh; c: THREE.Vector3 }[] = [];
    const used = new Set<number>();
    blades.forEach((bl, i) => {
      if (used.has(i)) return;
      let best = -1, bd = 0.09;
      blades.forEach((o, k) => { const d = Math.hypot(o.c.x - bl.c.x, o.c.z - bl.c.z); if (k !== i && !used.has(k) && d < bd) { bd = d; best = k; } });
      used.add(i);
      if (best < 0) { lone.push(bl); return; }
      used.add(best);
      hubs.push({ mc: bl.c.clone().add(blades[best].c).multiplyScalar(0.5), list: [bl.m, blades[best].m] });
    });
    // the small parts of a prop (the orange blade tips, a blade with no pair) must spin with it: they stayed still
    // and stuck out past the blur disc (JJ). A part belongs to the prop whose motor axis is nearest, if it lies in
    // that prop's plane, off the motor itself and within a blade's length.
    const hubY = hubs.map((h) => h.list.reduce((a, m) => a + box.setFromObject(m).getCenter(c).y, 0) / h.list.length);
    const nearHub = (cc: THREE.Vector3) => {
      let bi = -1, bd = 1e9;
      hubs.forEach((h, k) => { const d = Math.hypot(h.mc.x - cc.x, h.mc.z - cc.z); if (d < bd) { bd = d; bi = k; } });
      return { bi, bd };
    };
    for (const bl of lone) { const { bi } = nearHub(bl.c); if (bi >= 0) hubs[bi].list.push(bl.m); else rest.push(bl.m); }
    for (let i = rest.length - 1; i >= 0; i--) {
      const m = rest[i];
      box.setFromObject(m); box.getSize(size); box.getCenter(c);
      const { bi, bd } = nearHub(c);
      if (bi >= 0 && bd > 0.012 && bd < 0.075 && Math.abs(c.y - hubY[bi]) < 0.012 && size.y < 0.015) { hubs[bi].list.push(m); rest.splice(i, 1); }
    }
    // round the middle in order, so the spin directions alternate: diagonal props turn the same way
    hubs.sort((a, b) => Math.atan2(a.mc.z - centre.z, a.mc.x - centre.x) - Math.atan2(b.mc.z - centre.z, b.mc.x - centre.x));
    const byMat = (list: THREE.Mesh[], matOf = (m: THREE.Material) => m) => {
      const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
      for (const m of list) {
        const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
        for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
        if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        if (!g.attributes.normal) g.computeVertexNormals();
        const mat = matOf(Array.isArray(m.material) ? m.material[0] : m.material);
        if (!groups.has(mat)) groups.set(mat, []);
        groups.get(mat)!.push(g.index ? g.toNonIndexed() : g);
      }
      const out = new THREE.Group();
      groups.forEach((geos, mat) => {
        const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
        mesh.castShadow = true; out.add(mesh);
      });
      return out;
    };
    // a spinning blade is a blur: the blades are drawn see-through, with a fainter copy a little behind them
    const see = new Map<string, THREE.Material>();
    const clear = (op: number) => (m: THREE.Material) => {
      const k = m.uuid + op;
      if (!see.has(k)) { const n = m.clone(); n.transparent = true; n.opacity = op; n.depthWrite = false; see.set(k, n); }
      return see.get(k)!;
    };
    const bodyG = byMat(rest);
    let reach = 0;
    const propGroups = hubs.map(({ mc, list }, i) => {
      const piv = new THREE.Group(); piv.position.set(mc.x, 0, mc.z);
      piv.userData.dir = i % 2 ? -1 : 1;
      for (const [op, lag] of [[0.6, 0], [0.25, -0.45]] as const) {
        const g = byMat(list, clear(op));
        // (the blades in the model are tilted, so spinning they swept a cone that stuck out above the blur disc: they
        // are flattened into the disc's plane here, at the prop's height, keeping only a little of their thickness)
        const py = list.reduce((a, m) => a + box.setFromObject(m).getCenter(c).y, 0) / list.length;
        g.children.forEach((ch) => {
          const geo = (ch as THREE.Mesh).geometry; geo.translate(-mc.x, 0, -mc.z);
          const fp = geo.attributes.position;
          for (let i = 0; i < fp.count; i++) fp.setY(i, py + (fp.getY(i) - py) * 0.15);
          fp.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
          (ch as THREE.Mesh).castShadow = op > 0.5;
          const pos = geo.attributes.position;
          for (let i = 0; i < pos.count; i++) reach = Math.max(reach, Math.hypot(pos.getX(i), pos.getZ(i)));
        });
        g.rotation.y = lag * piv.userData.dir; piv.add(g);     // (the faint copy trails the spin)
      }
      return piv;
    });
    // the blur disc of each prop: one faint ring per motor (one draw call for the four)
    const discGeos = hubs.map(({ mc, list }) => {
      const y = list.reduce((a, m) => a + box.setFromObject(m).getCenter(c).y, 0) / list.length;
      return new THREE.RingGeometry(0.012, reach * 1.02, 40, 1).rotateX(-Math.PI / 2).translate(mc.x, y, mc.z);
    });
    const discTex = (() => {
      if (typeof document === "undefined") return null;
      const cv = document.createElement("canvas"); cv.width = 64; cv.height = 4;
      const g = cv.getContext("2d")!, gr = g.createLinearGradient(0, 0, 64, 0);
      // (solid out to the blade tips, with only a thin soft edge: JJ saw the tips stick out past a disc that faded early)
      gr.addColorStop(0, "rgba(255,255,255,0.15)"); gr.addColorStop(0.55, "rgba(255,255,255,0.6)"); gr.addColorStop(0.97, "rgba(255,255,255,0.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 4);
      return new THREE.CanvasTexture(cv);
    })();
    // (RingGeometry's u runs round the ring: the radius is the u here, for the fade out to the blade tips)
    const discG = discGeos.length ? mergeGeometries(discGeos) : new THREE.BufferGeometry();
    if (discGeos.length) {
      const pos = discG.attributes.position, uv = discG.attributes.uv as THREE.BufferAttribute;
      const hubAt = (x: number, z: number) => hubs.reduce((b, h) => (Math.hypot(h.mc.x - x, h.mc.z - z) < Math.hypot(b.x - x, b.z - z) ? h.mc : b), hubs[0].mc);
      for (let i = 0; i < pos.count; i++) {
        const h = hubAt(pos.getX(i), pos.getZ(i));
        uv.setXY(i, Math.hypot(pos.getX(i) - h.x, pos.getZ(i) - h.z) / (reach * 1.02), 0.5);
      }
    }
    const discM = new THREE.Mesh(discG, new THREE.MeshBasicMaterial({ map: discTex, color: "#aab0b8", transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    // centre the drone on its own origin (the model's parts sit off-centre in the file), so it flies where it is told
    const mid = new THREE.Box3().setFromObject(bodyG).getCenter(new THREE.Vector3());
    bodyG.position.sub(mid);
    propGroups.forEach((pg) => pg.position.sub(mid));
    discM.position.sub(mid);
    return { body: bodyG, props: propGroups, discs: discM };
  }, [scene]);

  useImperativeHandle(ref, () => ({ root: root.current }));

  // it is drawn for two frames, out of sight below the floor, when the page is idle a few seconds after load, so its
  // shaders (with the shadow pass) and textures are ready: made on first sight, they stopped the page for about
  // 0.6 s just as the drone's strobe came into view
  const warm = useRef(0);
  useEffect(() => {
    root.current.traverse((o) => { o.frustumCulled = false; });   // (also drawn when out of the view, as in the warm-up)
    const id = window.setTimeout(() => { warm.current = 2; }, 3000);
    return () => window.clearTimeout(id);
  }, []);

  useFrame((state, dtRaw) => {
    const dt = Math.min(0.05, Math.max(1e-3, dtRaw));
    const s = st.current;
    const t = progress.current ?? 0;
    // the same t and clock as the camera's look point (CameraRig.tsx), so the camera holds the drone exactly
    const time = state.clock.elapsedTime;
    const f = droneAt(t, time);
    root.current.visible = t > T.droneSeen && t < T.flat[0];
    const warming = warm.current > 0 && !root.current.visible;
    if (warm.current > 0) warm.current--;
    // anti-collision light: a double flash every 1.4 s (a glow only: a scene light that comes and goes would make
    // every material recompile). Each flash comes on at once and dies away fast (about 60 ms),
    // like a real LED strobe; the glow keeps its size on screen far away, so it is all you see of the drone at first
    const ph = time % 1.4;
    const pulse = (a: number) => (ph >= a ? Math.exp(-(ph - a) / 0.028) : 0);
    const e = Math.min(1, pulse(0) + 0.8 * pulse(0.17));
    const dist = f.p.distanceTo(state.camera.position);
    strobe.current.visible = e > 0.02;
    (glow.current.material as THREE.SpriteMaterial).opacity = e;
    glow.current.scale.setScalar((0.035 + 0.05 * Math.min(1, dist / 3)) * (0.6 + 0.4 * e) * Math.max(1, dist / 1.2));

    const p = f.p;
    if (!s.init) { s.prev.copy(p); s.init = true; }
    const v = p.clone().sub(s.prev).divideScalar(dt);
    const vOld = s.vel.clone();
    s.vel.lerp(v, Math.min(1, dt * 4));
    s.acc.lerp(s.vel.clone().sub(vOld).divideScalar(dt), Math.min(1, dt * 5));
    s.prev.copy(p);
    root.current.position.copy(p);
    if (warming) { root.current.visible = strobe.current.visible = true; root.current.position.set(p.x, -30, p.z); (glow.current.material as THREE.SpriteMaterial).opacity = 0; }
    root.current.rotation.y = f.yaw;
    // a drone leans to move: it pitches and banks into its acceleration (and a little into its speed, against the
    // drag), so it leans back as it brakes into the hover; the lean follows like a spring, and at the hover it
    // wobbles a little
    const lean = s.acc.clone().multiplyScalar(0.05).add(s.vel.clone().multiplyScalar(0.1)).applyAxisAngle(new THREE.Vector3(0, 1, 0), -f.yaw);
    const k = Math.min(1, dt * 7);
    s.pitch += (THREE.MathUtils.clamp(lean.z, -0.4, 0.4) - s.pitch) * k;
    s.roll += (THREE.MathUtils.clamp(-lean.x, -0.4, 0.4) - s.roll) * k;
    tilt.current.rotation.set(s.pitch + 0.025 * Math.sin(time * 1.9) + 0.01 * Math.sin(time * 5.3), 0, s.roll + 0.025 * Math.sin(time * 1.4 + 1) + 0.01 * Math.sin(time * 4.7));
    // the props spin fast, in real time (diagonal props the same way; about 10 turns a second, seen as a blur)
    props.forEach((pg) => (pg.rotation.y += dt * 62 * pg.userData.dir));
  });

  return (
    <group ref={root} name="sentinel-drone">
      <group ref={tilt}>
        <primitive object={body} />
        {props.map((pg, i) => <primitive key={i} object={pg} />)}
        <primitive object={discs} />
        <group ref={strobe} position={[0, 0.028, 0.06]}>
          <mesh><sphereGeometry args={[0.0035, 12, 8]} /><meshBasicMaterial color="#ffffff" toneMapped={false} /></mesh>
          <sprite ref={glow}>
            <spriteMaterial map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
      </group>
    </group>
  );
});

export default Drone;
useGLTF.preload("/models/mini3pro.glb");
