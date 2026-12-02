"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import Lenis from "lenis";
import Loader from "@/components/Loader";
import SentinelHud from "@/components/SentinelHud";
import FlatRun from "@/components/FlatRun";
import Header from "@/components/Header";
import { cameBack, markBackUsed } from "@/components/backNav";
import Rich from "@/components/Rich";
import { sections, TOTAL_SCREENS } from "@/content/story";
import type { SceneRefs } from "@/components/Scene";
import type { TankHandle } from "@/three/Tank";
import type { Ur5eHandle } from "@/three/Ur5eStation";
import type { DroneHandle } from "@/three/Drone";
import { BandControls, PartHint, ProjectLinks } from "@/components/StationControls";
import { live, setLive } from "@/three/live";
import { HUB_DEST, T } from "@/three/motion";
import { sOf, tOf } from "@/three/scrollmap";
import HeroPad from "@/components/HeroPad";
import ScrollCue from "@/components/ScrollCue";

const Scene = dynamic(() => import("@/components/Scene"), { ssr: false });
const PartCard = dynamic(() => import("@/components/PartCard"), { ssr: false });   // three.js: not in the first load

export default function Home() {
  const progress = useRef(0);        // scroll position in screens
  const orbitExtra = useRef(0);      // the visitor's own turn at P-02 (radians)
  const refs: SceneRefs = {
    tank: useRef<TankHandle | null>(null),
    arm: useRef<Ur5eHandle | null>(null),
    drone: useRef<DroneHandle | null>(null),
  };

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.body.classList.add("story-page");                 // no text selection by dragging on the story page
    const lenis = reduce ? null : new Lenis({ lerp: 0.1, wheelMultiplier: 0.8, touchMultiplier: 1.1 });
    // Scroll -> story time. The scene follows the scroll directly (Lenis only smooths it), through the warp table that
    // the 3D scene builds (live.warp): a part where much moves gets more scroll, so each wheel step moves the scene
    // by about the same amount and a quick scroll cannot skip a fast part. Before the table is ready: 1 screen = 1.
    // (Lenis's own position, not window.scrollY: the browser rounds the page scroll to whole pixels, so as a scroll
    // eased out the story time moved in 1 px steps every few frames, and the arm and the tank stepped)
    const scrollS = () => (lenis ? lenis.animatedScroll : window.scrollY) / window.innerHeight;
    let sized = false;
    const read = () => {
      const w = live.warp;
      if (w && !sized) {                                   // the page is as long as the warped story
        sized = true;
        const m = document.querySelector<HTMLElement>("main");
        if (m) m.style.height = `${(w.total + 1) * 100}vh`;
        lenis?.resize();                                   // Lenis must know the new length before any jump
      }
      if (w && sized && !toHub) {
        // back from another page: to the selection (a "#hub" link), or (the Back button) to the story time the
        // visitor left at. The browser can not do this itself: it puts the scroll back while the page is still short
        // (before the warp is ready), so it stopped at the drone part.
        const saved = Number(sessionStorage.getItem("story-t"));
        const back = wasBack && Number.isFinite(saved) && saved > 0;
        const t = window.location.hash === "#hub" || (back && saved >= T.hubArrive - 0.4) ? T.hubArrive + 0.4 : back ? saved : -1;
        toHub = true;
        if (back) markBackUsed();
        if (t >= 0) {
          const y = sOf(w, t) * window.innerHeight;
          if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
          if (window.location.hash) history.replaceState(null, "", window.location.pathname);
        }
      }
      progress.current = Math.max(0, w ? tOf(w, scrollS()) : scrollS());
    };
    let toHub = false;
    const wasBack = cameBack();
    // the page puts the scroll back itself (above); and it saves where the visitor is when they leave (a full page
    // change: pagehide; a change inside the app: the unmount below)
    history.scrollRestoration = "manual";
    // (only once the page has its full length and has put the scroll back: a mount that ends before that, such as
    // React's second mount in development, must not save 0)
    const onHide = () => { if (!toHub) return; try { sessionStorage.setItem("story-t", String(progress.current)); } catch {} };
    window.addEventListener("pagehide", onHide);
    // HERO: drive with W A S D or the arrow keys (the on-screen pad on phones). Leaving the circle plays the way out.
    const KEYMAP: Record<string, string> = { w: "f", arrowup: "f", s: "b", arrowdown: "b", a: "l", arrowleft: "l", d: "r", arrowright: "r" };
    // driving is only on the start screen itself; from the way out on (the tank drives itself), W moves the story on
    const inHero = () => progress.current < T.heroOut - 0.01;
    // After the start screen, holding W moves on through the story (S moves back), at an even pace; the arrow keys
    // scroll as usual. A or D there only shows the cue.
    const held = { w: false, s: false };
    const onKey = (e: KeyboardEvent, down: boolean) => {
      const key = e.key.toLowerCase(), k = KEYMAP[key];
      if (!k || (e.target as HTMLElement)?.closest?.("input, textarea")) return;
      if (key === "w" || key === "s") held[key] = down;
      if (!down) { live.drive[k as "f"] = false; return; }
      if (!inHero()) {
        if (key === "a" || key === "d") live.scrollNudge = performance.now();
        return;
      }
      e.preventDefault();                                  // on the start screen the arrow keys drive; they do not scroll
      live.drive[k as "f"] = true;
    };
    const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    // leaving the circle: jump to the start of the way out (nothing on screen changes there), then scroll through the
    // way out at the tank's own speed, slowing at the end, so the move from the map to P-01 plays as one shot
    const cutTo = () => {
      const w = live.warp;
      const at = (t: number) => (w ? sOf(w, t) : t) * window.innerHeight;
      // (it ends when the tank is whole again and its wires are back in: three/dissolve.ts, DIS.wireIn)
      const end = T.cut + 0.44;
      if (!lenis) { window.scrollTo(0, at(end)); return; }
      lenis.scrollTo(at(T.heroOut), { immediate: true, force: true });
      const ease = (x: number) => (x < 0.6 ? x : 0.6 + (x - 0.6) - ((x - 0.6) ** 2) / 0.8) / 0.8;   // constant, then slows
      lenis.scrollTo(at(end), { duration: ((end - T.heroOut) * 1.25 * 1.3) / 0.42, easing: ease, force: true, lock: true });
    };
    live.onLeaveHero = cutTo;
    if (process.env.NODE_ENV !== "production") {                  // checks only: read the story time, jump to one
      (window as unknown as { __t: () => number }).__t = () => progress.current;
      (window as unknown as { __goto: (t: number) => void }).__goto = (t: number) => {
        const y = (live.warp ? sOf(live.warp, t) : t) * window.innerHeight;
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
      };
    }
    let raf = 0;
    // each panel shows only inside its own scroll window (no two panels on screen at once)
    const panels = () => Array.from(document.querySelectorAll<HTMLElement>("[data-from]"));
    const fadePanels = () => {
      const t = progress.current;
      for (const el of panels()) {
        const a = Number(el.dataset.from), b = Number(el.dataset.to);
        const o = Math.min(1, Math.max(0, (t - a + 0.05) / 0.3)) * Math.min(1, Math.max(0, (b - t - 0.05) / 0.3));
        el.style.opacity = o.toFixed(3);
        el.style.visibility = o < 0.01 ? "hidden" : "visible";
        el.style.transform = `translateY(${(1 - o) * (t < (a + b) / 2 ? 18 : -18)}px)`;
      }
    };
    // back from another page (bfcache): the tank is parked again, no option chosen
    const onShow = () => { setLive("hubGo", -1); document.querySelector(".go-cover")?.remove(); };
    window.addEventListener("pageshow", onShow);
    // One clock for scroll and picture: once the 3D scene runs, it calls live.tick at the start of each of its frames
    // (before it draws), so the camera always uses this frame's scroll. Two separate loops let some frames draw with
    // the scroll of the frame before, and the camera shook.
    // hold W: the page scrolls on by itself; the speed eases in and out (screens of scroll per second)
    const KEY_SPEED = 0.8;
    const keyScroll = { v: 0, last: 0 };
    const keyStep = (time: number) => {
      const dt = Math.min(0.1, Math.max(0, (time - keyScroll.last) / 1000)); keyScroll.last = time;
      const want = inHero() ? 0 : (Number(held.w) - Number(held.s)) * KEY_SPEED;
      keyScroll.v += (want - keyScroll.v) * (1 - Math.exp(-dt * 4));
      if (!want && Math.abs(keyScroll.v) < 0.002) { keyScroll.v = 0; return; }
      const dy = keyScroll.v * dt * window.innerHeight;
      if (lenis) lenis.scrollTo(lenis.animatedScroll + dy, { immediate: true });   // ignored while the way out runs (lock)
      else window.scrollBy(0, dy);
    };
    // P-02: the drag turns the exploded tank on the spot (a turntable; the camera keeps its own path). Scrolling on
    // turns it back, in step with the scroll, so the view never swings back and forth.
    let lastT = 0;
    const turntable = () => {
      const t = progress.current, d = Math.abs(t - lastT); lastT = t;
      if (d > 0 && orbitExtra.current) orbitExtra.current *= Math.exp(-d * 9);
      live.turntable = orbitExtra.current;
    };
    const tick = (time: number) => { keyStep(time); lenis?.raf(time); read(); fadePanels(); turntable(); };
    live.tick = tick;
    const loop = (time: number) => { if (!live.sceneDrives) tick(time); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);

    // P-02: drag (computer) or sideways swipe (phone) on the 3D view turns the exploded tank (see turntable above)
    let down: { x: number; y: number; o: number; lock: "" | "x" | "y" } | null = null;
    const inP02 = () => progress.current > T.p02Arrive - 0.1 && progress.current < T.wiresIn[1];
    const canvas = () => document.querySelector(".scene canvas");
    const onDown = (e: PointerEvent) => { if (inP02() && e.target === canvas()) down = { x: e.clientX, y: e.clientY, o: orbitExtra.current, lock: "" }; };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.lock && Math.hypot(dx, dy) > 8) down.lock = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (down.lock === "x") orbitExtra.current = Math.max(-0.9, Math.min(0.9, down.o + dx * 0.008));   // at most about 50 degrees each way
    };
    const onUp = () => { down = null; };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    // leaving P-02 resets the visitor's turn and the open part card
    const reset = setInterval(() => {
      if (!inP02()) {
        orbitExtra.current = 0;                                // the camera eases it back to 0 (CameraRig), frame by frame
        if (live.part) setLive("part", "");
      }
    }, 100);
    return () => {
      cancelAnimationFrame(raf); lenis?.destroy(); clearInterval(reset); window.removeEventListener("pageshow", onShow);
      window.removeEventListener("pagehide", onHide); onHide();
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); live.onLeaveHero = null;
      document.body.classList.remove("story-page");
      window.removeEventListener("pointerdown", onDown); window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  return (
    <>
      <Loader />
      <Scene progress={progress} orbitExtra={orbitExtra} refs={refs} />
      <SentinelHud progress={progress} />
      <FlatRun progress={progress} />
      <PartCard tank={refs.tank} />
      <ScrollCue progress={progress} />
      <Header />
      <main style={{ height: `${TOTAL_SCREENS * 100}vh` }}>
        <section className="hero" style={{ top: 0, height: "150vh" }}>
          <h1 className="huge" data-from={-1} data-to={T.cut}>
            <span className="w1">Robotics</span>
            <span className="w2">&amp; AI</span>
            <span className="hero-line">I build robots that see, plan and move.</span>
          </h1>
          <p className="mono hero-foot" data-from={-1} data-to={T.cut}><b>W A S D</b> Drive out of the circle or scroll to start. Hold W to keep going</p>
          <HeroPad from={-1} to={T.cut - 0.15} />
        </section>
        {sections.filter((s) => s.title).map((s) => (
          <section key={s.id} className={`station${s.dark ? " is-dark" : ""}`} style={{ top: `${s.from * 100}vh`, height: `${(s.to - s.from) * 100}vh` }}>
            <div className="panel" data-panel={s.id} data-from={s.from} data-to={s.to}>
              <p className="mono meta">{s.meta}</p>
              <h2><Rich text={s.title ?? ""} /></h2>
              <p className="body"><Rich text={s.text ?? ""} /></p>
              <div className="chips mono">{s.tags?.map((t) => <span key={t}>{t}</span>)}</div>
              {s.id === "p02" && <PartHint />}
              {s.id === "st" && <BandControls />}
              <ProjectLinks id={s.id} />
            </div>
          </section>
        ))}
        <section className="hub">
          {/* the four destinations in the bottom row of the page grid. On a click the tank drives off and curves towards
              that option while its block grows over the whole screen, and the next page fades in from the same paper
              (three/Hub.tsx, Tank.tsx). Hovering only marks the block. */}
          <nav className="hub-opts" data-from={T.hubArrive - 0.05} data-to={99} aria-label="Next">
            {HUB_DEST.map((o, i) => {
              const href = `/${o.toLowerCase()}`;
              return (
                <a key={o} href={href} className="opt"
                  onClick={(e) => {
                    e.preventDefault();
                    if (live.hubGo >= 0) return;
                    setLive("hubGo", i);
                    // a paper copy of the block grows from where it is to the whole screen, while the tank drives in
                    const r = e.currentTarget.getBoundingClientRect();
                    const c = document.createElement("div");
                    c.className = "go-cover";
                    c.innerHTML = e.currentTarget.innerHTML;
                    Object.assign(c.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
                    document.body.appendChild(c);
                    setTimeout(() => c.classList.add("is-open"), 500);
                    setTimeout(() => { window.location.href = href; }, 1350);
                  }}>
                  <span className="mono">0{i + 1}</span><b>{o}</b><i>↓</i></a>
              );
            })}
          </nav>
        </section>
      </main>
    </>
  );
}
