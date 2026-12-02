"use client";
// P-02: the card of a part of the exploded tank. With a mouse it opens when the pointer is over a part, sits beside
// the part at the pointer's height and follows it, and closes when the pointer leaves the part (three/Tank.tsx); it
// takes no clicks then. A new part makes the card pop (and the part float up, three/bounce.ts).
// On touch screens a tap opens it in the middle of the screen, with a close button; drag its top bar to move it. Inside, a small 3D view of the part: drag it to turn the part any way (all the way over); let go
// and it slows to a steady spin in the same direction, for ever. Below, a short description (content/parts.ts); `code` words show as code labels. The small view has
// its own renderer, made when the card opens and freed when it closes.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { live, setLive, subscribe } from "@/three/live";
import { partFor } from "@/content/parts";
import { partBox, type TankHandle } from "@/three/Tank";

// the last pointer position, so a hover card opens at the pointer at once
const pointer = { x: 0, y: 0 };
if (typeof window !== "undefined") window.addEventListener("pointermove", (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });

/** Text with `code` spans. */
function Rich({ text }: { text: string }) {
  return <>{text.split("`").map((bit, i) => (i % 2 ? <code key={i}>{bit}</code> : <span key={i}>{bit}</span>))}</>;
}

export default function PartCard({ tank }: { tank: React.RefObject<TankHandle | null> }) {
  const [key, setKey] = useState(live.part);
  const [hover, setHover] = useState(live.partHover);
  const card = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const offset = useRef({ x: 0, y: 0 });
  useEffect(() => subscribe(() => { setKey(live.part); setHover(live.partHover); }) as unknown as () => void, []);
  // hover card: it sits beside the part (right; left where the screen ends) at the pointer's height, and follows it
  useEffect(() => {
    const el = card.current;
    if (!hover || !key || !el) return;
    const place = (x: number, y: number) => {
      const w = el.offsetWidth, h = el.offsetHeight, gap = 24, W = window.innerWidth;
      // beside the part (not over it, so its hop is seen): right of the part, else left of it; a very wide part (the
      // chassis, the tracks) or no room on either side: beside the pointer
      const b = partBox, onBox = b.key === key && b.r - b.l < W * 0.4;
      const right = onBox ? Math.max(x, b.r) : x, left = onBox ? Math.min(x, b.l) : x;
      const px = right + gap + w < W - 12 ? right + gap : left - gap - w >= 12 ? left - gap - w
        : x + gap + w < W - 12 ? x + gap : Math.max(12, x - gap - w);
      const py = Math.min(Math.max(12, y - h * 0.3), window.innerHeight - h - 12);
      el.style.setProperty("--px", `${px}px`); el.style.setProperty("--py", `${py}px`);
      el.style.setProperty("--ox", px > x ? "0%" : "100%");   // the pop grows from the side next to the pointer
    };
    place(pointer.x, pointer.y);
    const move = (e: PointerEvent) => place(e.clientX, e.clientY);
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [hover, key]);
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") setLive("part", ""); };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, []);
  // each new card opens in the middle again
  useEffect(() => {
    offset.current = { x: 0, y: 0 };
    card.current?.style.setProperty("--dx", "0px");
    card.current?.style.setProperty("--dy", "0px");
  }, [key]);
  // a new part (opened, or the pointer moved on to another part): the card pops, a quick small grow with one soft
  // overshoot (0.94 -> 1.025 -> 0.995 -> 1, 0.3 s), so the visitor sees that it shows a new part. The part itself
  // hops in the 3D view at the same time (three/bounce.ts). Not with reduced motion.
  useEffect(() => {
    const el = card.current;
    if (!key || !el || typeof el.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.getAnimations().forEach((a) => { if (a.id === "pop") a.cancel(); });
    const a = el.animate(
      [{ scale: "0.94" }, { scale: "1.025", offset: 0.42 }, { scale: "0.995", offset: 0.72 }, { scale: "1" }],
      { duration: 300, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
    );
    a.id = "pop";
  }, [key]);
  // while the card fades out, it keeps the text of the part it showed (so it does not go empty first)
  const lastPart = useRef<ReturnType<typeof partFor>>(null);

  // move the card by its top bar
  const onBarDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const el = card.current; if (!el) return;
    const start = { x: e.clientX, y: e.clientY, ox: offset.current.x, oy: offset.current.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    el.classList.add("is-dragging");                       // no easing on the position while it follows the pointer
    const move = (ev: PointerEvent) => {
      offset.current = { x: start.ox + ev.clientX - start.x, y: start.oy + ev.clientY - start.y };
      el.style.setProperty("--dx", `${offset.current.x}px`); el.style.setProperty("--dy", `${offset.current.y}px`);
    };
    const up = () => { el.classList.remove("is-dragging"); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };

  // The small view's renderer, scene and light are made ONCE and kept (a new WebGL renderer, its environment map and
  // its shaders took about 1.2 s each time a card opened, and the page stopped for that time). They are made at load,
  // as soon as the tank is there, and the tank's materials are compiled for this renderer then too, all behind the
  // loader (it waits for live.cardsWarm). (Done a few seconds after load instead, this second renderer's compile held
  // the GPU process for 1 to 2 s, and the start screen or P-01 dropped to 30 frames a second then.)
  const gfx = useRef<null | { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera }>(null);
  const makeGfx = () => {
    const c = canvas.current;
    if (gfx.current || !c) return gfx.current;
    const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    r.toneMapping = THREE.AgXToneMapping;
    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    cam.position.set(1.35, 0.85, 1.6); cam.lookAt(0, 0, 0);
    gfx.current = { r, scene, cam };
    return gfx.current;
  };
  useEffect(() => {
    let warmed = false, timer = 0, idle = 0;
    const warm = () => {
      const g = makeGfx(), groups = tank.current?.groups;
      if (!g || !groups?.size) { timer = window.setTimeout(warm, 200); return; }   // the tank is not loaded yet
      if (warmed) return;
      warmed = true;
      const all = new THREE.Group();
      for (const list of groups.values()) for (const o of list) all.add(o.clone(true));
      g.scene.add(all);
      // Then each part is drawn once, alone, as its card will draw it, one part per idle moment. This builds what
      // the compile above does not: the shader versions of the clear Pi case (transmission: the other parts are drawn
      // into a target first) and the textures in this renderer. Without it, the first card of a part stopped the
      // page for 0.1 to 0.4 s, just when the part floats up and the card pops.
      g.r.compileAsync(all, g.cam, g.scene).catch(() => {}).finally(() => {
        g.scene.remove(all);
        const keys = [...groups.keys()];
        const next = () => {
          idle = 0;
          const list = groups.get(keys.shift() ?? "");
          if (!list || gfx.current !== g) { setLive("cardsWarm", true); return; }
          const holder = new THREE.Group();
          for (const o of list) holder.add(o.clone(true));
          g.scene.add(holder); g.r.render(g.scene, g.cam); g.scene.remove(holder); g.r.clear();
          if (keys.length) idle = window.requestIdleCallback?.(next, { timeout: 300 }) ?? window.setTimeout(next, 50);
          else setLive("cardsWarm", true);
        };
        next();
      });
    };
    timer = window.setTimeout(warm, 0);
    return () => {
      clearTimeout(timer); if (idle) { if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle); else clearTimeout(idle); }
      const g = gfx.current; gfx.current = null;
      if (g) { g.scene.environment?.dispose(); g.r.dispose(); }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tank]);

  useEffect(() => {
    const c = canvas.current, list = key ? tank.current?.groups.get(key) : null;
    if (!c || !list?.length) return;
    const g = makeGfx();
    if (!g) return;
    const { r, scene, cam } = g;
    r.setSize(c.clientWidth, c.clientHeight, false);
    cam.aspect = c.clientWidth / Math.max(1, c.clientHeight); cam.updateProjectionMatrix();
    const holder = new THREE.Group(), spin = new THREE.Group();
    for (const o of list) { const k = o.clone(true); k.position.copy(o.userData.p0 ?? o.position); holder.add(k); }
    const box = new THREE.Box3().setFromObject(holder), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    holder.position.sub(mid);
    spin.add(holder); spin.scale.setScalar(1 / Math.max(size.x, size.y, size.z, 1e-3));
    scene.add(spin);
    // drag to turn the part, freely: sideways turns it about the vertical, up and down tumbles it about the view's
    // horizontal axis (all the way over). Let go: the tumble dies away, the turn slows to a steady spin in the same
    // direction and keeps going.
    const UP = new THREE.Vector3(0, 1, 0);
    const RIGHT = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(new THREE.Vector3(), cam.position).normalize(), UP).normalize();
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    const turn = (yaw: number, pitch: number) => {
      spin.quaternion.premultiply(qa.setFromAxisAngle(UP, yaw)).premultiply(qb.setFromAxisAngle(RIGHT, pitch));
    };
    const st = { vy: 0, vp: 0, dir: 1, drag: null as null | { x: number; y: number }, last: performance.now() };
    const down = (e: PointerEvent) => { st.drag = { x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); c.style.cursor = "grabbing"; };
    const move = (e: PointerEvent) => {
      if (!st.drag) return;
      const dx = e.clientX - st.drag.x, dy = e.clientY - st.drag.y;
      st.drag = { x: e.clientX, y: e.clientY };
      // about the screen's own axes, so it is the same for every part: swipe down and the top comes towards you
      turn(dx * 0.012, dy * 0.012);
      st.vy = dx * 0.012; st.vp = dy * 0.012;
      if (Math.abs(dx) > 1) st.dir = Math.sign(dx);
    };
    const up = () => { st.drag = null; c.style.cursor = "grab"; };
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    c.style.cursor = "grab"; c.style.touchAction = "none";
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - st.last) / 1000); st.last = now;
      if (!st.drag) {
        const base = st.dir * 0.5 * dt;
        st.vy = base + (st.vy - base) * Math.exp(-dt * 2.5); st.vp *= Math.exp(-dt * 4);
        turn(st.vy, st.vp);
      }
      r.render(scene, cam);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      c.removeEventListener("pointerdown", down); c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up); c.removeEventListener("pointercancel", up);
      scene.remove(spin);                                     // the clones share the tank's geometry: nothing to free
      r.clear();
    };
  }, [key, tank]);

  const open = key ? partFor(key) : null;
  if (open) lastPart.current = open;
  const part = open ?? lastPart.current;
  return (
    <aside ref={card} className={`part-card${open ? " is-open" : ""}${hover ? " is-hover" : ""}`} aria-hidden={!open} aria-live="polite">
      {part && (
        <div className="part-bar mono" onPointerDown={onBarDown}>
          <span>{part.kind}</span>
          <button onClick={() => setLive("part", "")} aria-label="Close">×</button>
        </div>
      )}
      {/* always in the page: the kept renderer draws into it */}
      <canvas ref={canvas} className="part-view" />
      {part && (
        <>
          <h3>{part.title}</h3>
          <p className="part-text"><Rich text={part.text} /></p>
          <ul className="part-facts">{part.facts.map((f) => <li key={f}><Rich text={f} /></li>)}</ul>
        </>
      )}
    </aside>
  );
}
