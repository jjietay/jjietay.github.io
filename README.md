# Juen Jie Tay — website v2

A scroll story in real-time 3D (the tank drives from project to project), plus Projects, Resume, Creative and Skills
pages. Next.js 15 (static export) + React Three Fiber. Style: off-white `#f6f6f3`, black only, no grid on the main
page, dashed "perception boxes" with mono label chips; one font: Host Grotesk (display 800, text 400/500, labels 600 uppercase).

Scroll drives the story directly through a warp table (`src/three/warp.ts`, `scrollmap.ts`): a part where much moves
on screen gets more scroll, so one wheel step moves the scene by about the same amount everywhere. The hero is a
drive area (W A S D, a pad on phones) inside a dashed circle; after it, holding W moves on through the story (S goes back); driving out of its circle, or scrolling, plays the way out: the
camera comes down behind the tank, and the route starts from that same view. The loader is a boot log in the middle.

Order of the main page: start -> Menlo Research (the Asimov 1 humanoid leaps at the tank, the tank swerves away) -> P-01 (UR5e) -> P-02 (tank) -> P-03 SENTINEL (3D, night) -> **the flat run** (2D: ST
Engineering) -> back to 3D: P-06 (notes) -> hub. At SENTINEL the tank stops and the camera pulls
out and up to a fixed sensor camera, the tank small in a wide frame. The drone (spinning props, a lean into each move)
flies into the frame and hovers between the camera and the tank: DETECTED. From then on the camera only pans, tilts
and zooms, its look point locked on the drone in every frame (`three/droneFlight.ts` gives the drone's pose to the
drone and the camera alike), as the drone hovers and then flies off round and away into the dark, and the tank leaves
the frame. The picture starts to fail (torn slices, blocky noise, interference lines, RGB splits, more and more
often), then the camera turns off: the 3D view goes off like an old monitor (a bright line, a dot, black) to
electrical noise and CAM 0 / NO SIGNAL, while RF and audio hold DETECTED. Then the screen comes back on as the flat ST Engineering waterfall. The scroll is its
signal time, so it flows down. Then the dive: the flow slows to a stop, the picture bends as if it lay on the inside
of a cylinder, and one detected drone burst comes to the middle in its "DRONE / FHSS" box. From there the zoom into
it goes faster with each scroll step (and the bend goes) until the burst's flat yellow fills the screen, edge to edge.
The yellow fades to paper, and the next frame is a hard cut to the 3D day: the camera rides at the tank's side as it
drives off towards P-06, and the notes cloud comes in. During the flat run the 3D scene does not draw (its frame loop
stops) and the tank moves on out of sight; it starts to draw again under the yellow, so the cut has a ready frame. All of
it is driven by the scroll and plays back when the visitor scrolls up (only the camera's CRT off and on run in real
time, as the old camera button did).

## Run

```bash
npm install
npm run dev          # http://localhost:3215
```

Do not run `next build` while the dev server runs (they share `.next`). For a production build, stop the dev server,
then `npx next build` — the static site is written to `out/`.

## Where things are

| Path | What |
|---|---|
| `src/app/page.tsx` | main page: loader, scroll -> story time, hero keys and cut, 3D scene, text panels (fixed, faded by story time), hub row |
| `src/content/story.ts` | text panels and their scroll windows (1 screen = one viewport height) |
| `src/three/motion.ts` | the clock `T` (also SENTINEL's `camDrop` and the flat run: `flat`, `crtOn`, `dive`, `diveRush`, `runCut`), the hero area, the route (stops, pivots, drives by arc length, via points, the arm's carry), the two levels (`STEP`, `groundY`), night / burst |
| `src/three/warp.ts`, `scrollmap.ts` | scroll warp table (built in the scene) and scroll <-> story time |
| `src/three/CameraRig.tsx` | the camera shot list (tank / world / orbit frames; a "drone" look point, locked, at SENTINEL) and the text-column shift |
| `src/three/Tank.tsx` | the tank: hero driving and way out, rolling tracks (sag when lifted), rests on the platform/ramp (upper hull of the ground), hangs from the gripper in the carry, burst + wires, part picking, hub driving |
| `src/three/Ur5eStation.tsx` | UR5e + OnRobot RG2 on level 1: grips the LiDAR base, lifts the tank up the step onto level 2 (IK keys from Blender, `tcpAt(t)`); the step and the level 1 floor; replays |
| `src/three/Asimov.tsx` | Menlo Research: the Asimov 1 humanoid at full size runs up like a giant, leaps and grabs for the tank with one hand. The scroll plays a baked performance (`public/models/asimov1_keys.json`). Model and poses: `tank-render/scripts/export_asimov.py`, `asimov_poses.py` |
| `src/three/Drone.tsx`, `droneFlight.ts` | DJI Mini 3 Pro: the flight in, hover and flight off as one function of story time (`droneAt`, also the camera's look point), the lean, the strobe, the spinning props with their blur (parts merged by material) |
| `src/three/Stations.tsx` | P-06: the notes cloud |
| `src/components/FlatRun.tsx` | the flat run: the CRT on into the flat ST Engineering waterfall (scroll = signal time), the dive (bend, the burst to the middle, then a zoom that speeds up with each scroll step until the burst's yellow fills the screen), and the hard cut to the 3D day (on to P-06) once the scene has drawn new frames |
| `src/components/rfWaterfall.ts` | ST Engineering's RF waterfall: FHSS hops, Wi-Fi bursts and detection boxes from one event list; a small WebGL shader (no three.js) over the whole screen, with the dive's view (cylinder bend, zoom, fill) and `toScreen` for the boxes; the 2.4 / 5.8 GHz switch with its glitch |
| `src/three/Hub.tsx` | hub: floor points above the four bottom-row options; the tank turns to the hovered one and drives off to the clicked one while the block grows over the screen (`.go-cover`) |
| `src/three/rush.ts` | P-06 hyperspace: a fast scroll stretches the notes into streaks along the drive and opens the view a little |
| `src/components/ScrollCue.tsx` | the "Scroll" marker on the start screen, the chapter rail on the right, the "Scroll to go on" flash when a drive key is pressed after the start |
| `src/components/SentinelHud.tsx` | SENTINEL sensor tiles + verdict, the glitches before the camera off (a 2D canvas over the 3D view, drawn just after each 3D frame: `live.afterDraw`), and the camera off: the CRT off of the 3D view (clip-path and filter only: a transform on the canvas made it measure 0 x 0), noise and CAM 0 / NO SIGNAL |
| `src/components/PartCard.tsx`, `src/content/parts.ts` | P-02: the card (small 3D view + text) of a tapped part; facts from `robotic_tank_project` |
| `src/components/HeroPad.tsx` | drive pad on touch screens (hero) |
| `src/three/Perception.tsx` | perception boxes that follow real objects on screen |
| `src/three/beats/` | HeroMap (dashed circle, track lines; the way out), TrackPrints (the prints of the whole trip) |
| `src/three/live.ts` | shared state between the page controls and the scene |
| `src/components/Scene.tsx` | the 3D canvas; `PauseInRun` stops its frame loop during the flat run (the page's own loop then runs the scroll) and counts the frames after it starts again |
| `src/components/StationControls.tsx` | the buttons and readouts in each panel |
| `src/app/{projects,resume,creative,skills}` | the other pages; `src/components/pages/` their parts; `src/app/pages.css` (`/skills`: `src/app/skills.css`) |
| `src/content/site.ts`, `resume.ts`, `photos.json` | text content (ported from the old site) |
| `src/content/data/` | real data: runs, gym, notes graph, SENTINEL replay — see its README; rebuild with `python3 -I scripts/make_data.py` |
| `public/models/` | light web GLBs from `~/Documents/Personal Projects/tank-render` (`build_tank.py --web` + `scripts/export_glb.py --web`, `scripts/export_station_models.py`); `ur5e_keys.json` = IK keys incl. the lift onto the 0.16 m step |

## Credits

Third-party models and their licences: `~/Documents/Personal Projects/tank-render/assets/CREDITS.md` (shown on the
footers of the side pages; not on the main page).

## Deploy (not done yet — needs JJ's approval)

The live site is `jjietay/jjietay.github.io`; a push to `main` deploys it with `.github/workflows/deploy.yml`. To
publish v2: copy this app into that repo (or point the workflow at it), check `npx next build` passes, push to `main`.

## Checks

`scripts/check/` holds headless Chrome checks against the dev server (real GPU): `shot.mjs` (stills at story times),
`rec-run.mjs` (SENTINEL to P-06 through the flat run: a real wheel scroll down and back up, as screencast frames, or
its frame times), `rec-track.mjs` (SENTINEL's drone track with a real wheel scroll: each frame, the drone's place on
the screen against the camera's look point, the frame times, and screencast frames), and
others for the hero lens, the dissolve, P-02 cards, the notes and the hub. Frame rate: `fps-story.mjs` (the whole story
with a real wheel scroll: dropped frames per part, script time, new shaders, and the arm's and tank's pose in each drawn
frame), `fps-toggle.mjs` (frame and GPU time at rest, with parts of the drawing turned off), `trace-at.mjs` (a short
Chrome trace). Measure with no other Chrome tab drawing the site: the laptop GPU is shared. In development the page has `window.__goto(t)`,
`window.__t()` and `window.__snap`.
