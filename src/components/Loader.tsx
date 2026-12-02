"use client";
// Boot loader: plays on every visit and every refresh (JJ's choice). A ROS-style start-up log runs in the middle of
// the screen. It ends when the 3D assets have loaded, their shaders are compiled and the log is done (20 s at most).
// Click or tap skips it.
import { useEffect, useState } from "react";
import { useProgress } from "@react-three/drei";
import { live, subscribe } from "@/three/live";

const LINES = [
  "[ OK ] power: 4S 18650 / 15.8 V",
  "[ OK ] pico_w: micro-ROS agent connected",
  "[ OK ] /scan  YDLIDAR X3 Pro / 7 Hz",
  "[ OK ] /imu   BNO085 / 100 Hz",
  "[ OK ] ekf_filter_node / 30 Hz",
  "[ OK ] nav2 lifecycle / active",
];

export default function Loader() {
  const { progress, active } = useProgress();
  const [shown, setShown] = useState(0);
  const [fade, setFade] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (shown >= LINES.length) return;
    const id = setTimeout(() => setShown((n) => n + 1), 300);
    return () => clearTimeout(id);
  }, [shown]);

  // done when the log is shown and the 3D world has loaded; after 20 s it lets the visitor in anyway (a slow
  // network, or a loader that never reports)
  const [late, setLate] = useState(false);
  useEffect(() => { const id = setTimeout(() => setLate(true), 20000); return () => clearTimeout(id); }, []);
  // (and the GPU is ready: every shader compiled, in the scene and in the part cards' renderer, so the first seconds
  // after the loader run at full frame rate)
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const check = () => setWarm(live.sceneWarm && live.cardsWarm);
    check();
    return subscribe(check) as unknown as () => void;
  }, []);
  const done = shown >= LINES.length && ((!active && progress >= 100 && warm) || late);
  useEffect(() => {
    if (!done) return;
    const a = setTimeout(() => setFade(true), 250);
    const b = setTimeout(() => setGone(true), 1000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [done]);

  if (gone) return null;
  return (
    <div className={`loader${fade ? " loader-out" : ""}`} onClick={() => { setFade(true); setTimeout(() => setGone(true), 500); }} role="status" aria-label="Loading">
      <div className="loader-log mono">
        {LINES.slice(0, shown).map((l, i) => <p key={i}>{l}</p>)}
        <p>{progress >= 100 ? "[ OK ] world loaded" : `[ .. ] loading world ${Math.round(progress)}%`}</p>
      </div>
      <div className="loader-foot mono"><span>Juen Jie Tay / Robotics &amp; AI</span><span>{Math.round(progress)}%</span></div>
    </div>
  );
}
