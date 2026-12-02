// SENTINEL replay data (small): kept apart from Stations.tsx so the page's panel controls do not pull the 3D
// stations (and the notes graph) into the first load.
import sentinel from "@/content/data/sentinel.json";
import { T } from "./motion";

// the first window in which SENTINEL (all sensors on) says "drone": the replay is lined up so that this window comes
// exactly when the drone brakes into its hover (T.droneClose). The windows before it play while it listens.
const W = sentinel.windows as number[][];
const P111 = sentinel.columns.indexOf("sentinel_111");
const FIRST = Math.max(1, W.findIndex((r) => r[P111] >= sentinel.threshold));

/** SENTINEL's probability that a drone is present, for the scroll time and the sensors that are on ("camera rf audio"
 *  bits: "111" all; "011" after the camera drops out at T.camDrop). */
export function sensorsAt(t: number) { return t < T.camDrop ? "111" : "011"; }
export function sentinelAt(t: number, mask = sensorsAt(t)) {
  const w = W;
  const [a, b] = T.sentinelSensors, c = T.droneClose;
  const f = t < c ? ((t - a) / (c - a)) * FIRST : FIRST + ((t - c) / (b - c)) * (w.length - FIRST);
  const i = Math.min(w.length - 1, Math.max(0, Math.floor(f)));
  const col = (name: string) => sentinel.columns.indexOf(name);
  const p = w[i][col(`sentinel_${mask}`)];
  const fu = w[i][col(`fusion_${mask}`)];
  return { i, start: w[i][0], p, fusion: fu, badge: (sentinel.badge as string[])[i], drone: p >= sentinel.threshold };
}

