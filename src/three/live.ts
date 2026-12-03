// Live state shared by the page's buttons and the 3D scene. The scene reads it every frame; the UI writes it.
export const live = {
  /** P-02: null = the scroll drives the burst; true / false = the visitor's Explode / Assemble button. */
  /** P-02: the part the visitor tapped (label shown), or "" */
  part: "",
  /** P-02: true when the card was opened by the mouse over a part (it follows the pointer, closes when the pointer
   *  leaves the part); false when it was opened by a tap (phones: in the middle, with a close button) */
  partHover: false,
  /** ST Engineering: RF band */
  band: "2.4" as "2.4" | "5.8",
  /** P-06: hovered note index, or -1 */
  note: -1,
  /** Hub: the chosen option (0-3), or -1; it starts the drive off */
  hubGo: -1,
  hubGoAt: 0,
  /** the page's per-frame step (scroll, story time, panels); the 3D scene calls it before it draws each frame */
  tick: null as null | ((time: number) => void),
  /** called by the 3D scene just after it draws each frame, while its picture can still be copied (SENTINEL's camera
   *  glitches, SentinelHud.tsx) */
  afterDraw: null as null | (() => void),
  /** where the camera's look point is on the screen (CSS px; CameraRig writes it each frame): at SENTINEL, the drone */
  focus: { x: 0, y: 0 },
  /** true while the 3D scene's loop calls tick (the page's own loop then does nothing) */
  sceneDrives: false,
  /** the scroll warp table (three/warp.ts), set by the 3D scene when it loads */
  warp: null as null | import("./scrollmap").Warp,
  /** hero: the drive keys held now (forward, back, left, right) */
  drive: { f: false, b: false, l: false, r: false },
  /** hero on a phone: the joystick (HeroPad.tsx), -1..1 each: x = right, y = forward */
  stick: { x: 0, y: 0 },
  /** hero: set by the page; the tank calls it when it leaves the circle */
  onLeaveHero: null as null | (() => void),
  /** time (performance.now) a drive key was pressed where driving does nothing: the scroll cue flashes */
  scrollNudge: -1e9,
  /** hero: where the tank is now (Tank.tsx writes it; the camera follows it on the way out) */
  heroPose: { x: -3.2, z: 0, th: Math.PI / 2 },
  /** the tank's pose as drawn (Tank.tsx); the camera rides on it at the hub, where the visitor drives */
  hubPose: { x: 13.35, z: 0, th: 0 },
  /** P-02: the visitor's turn of the exploded tank (radians; the page eases it back to 0 as they scroll on) */
  turntable: 0,
  /** the flat run (components/FlatRun.tsx): frames the 3D scene has drawn (the cut to the 3D view waits until it
   *  has drawn new frames), and a request to put the camera on its shot at once (CameraRig) */
  sceneFrames: 0,
  camSnap: false,
  /** hub: the path of the drive off now (x, z, heading); the page saves it so the tracks stay for the next visit */
  hubTrail: [] as { x: number; z: number; th: number }[],
  /** hub: floor points (world x, z) just above the four options on screen, set by three/Hub.tsx */
  hubTargets: [] as { x: number; z: number }[],
  /** load: the scene has compiled every shader (Scene.tsx, WarmUp), and the part cards' own renderer has compiled the
   *  tank (PartCard.tsx). The loader stays until both are done, so no compile stops a frame after it */
  sceneWarm: false,
  cardsWarm: false,
};

type Listener = () => void;
const listeners = new Set<Listener>();
export function setLive<K extends keyof typeof live>(k: K, v: (typeof live)[K]) {
  live[k] = v;
  listeners.forEach((l) => l());
}
export function subscribe(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}
