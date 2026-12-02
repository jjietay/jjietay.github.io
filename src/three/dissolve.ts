// HAND-OVER point-cloud dissolve (start screen -> P-01): the clock of the effect and the patch of the tank materials.
//
// As the camera comes down behind the tank, a scan front runs over the tank from the rear to the front. Behind the
// front the solid tank is cut away (a per-fragment threshold with blocky noise, so the edge breaks up in small cubes)
// and LiDAR-like points take its place (PointDissolve.tsx). The points drift up and out until the cut, then come
// back onto the tank (now in its route pose), and a second front builds the solid tank again from the rear.
// The materials compare each fragment with the fronts in the tank body's own frame, so the cut follows the tank.
import * as THREE from "three";
import { T } from "./motion";

/** Story times of the effect (screens). */
export const DIS = {
  // (late enough that the camera is already coming down behind the tank: the tank is big on screen for the scan)
  outA: T.heroOut + 0.25,   // the first front starts at the rear of the tank
  outB: T.heroOut + 0.38,   // ... and has passed the front: the tank is all points
  spreadA: T.heroOut + 0.3, // the points start to drift up and out a little ...
  spreadB: T.cut + 0.14,    // ... are widest at the cut, and are back on the tank here
  inA: T.cut + 0.1,         // the second front builds the solid tank again ...
  inB: T.cut + 0.25,        // ... and is done
  // the wires are the first to go and the last to come back (JJ): they fade out just before the first front, and
  // drop back in one after the other once the solid tank is whole again (Tank.tsx)
  wireOut: [T.heroOut + 0.19, T.heroOut + 0.25] as const,
  wireIn: [T.cut + 0.27, T.cut + 0.42] as const,
  veil: 0.1,                // the 3D world dips to the paper colour for this long each side of the cut (not the points)
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (u: number) => { u = clamp01(u); return u * u * (3 - 2 * u); };

/** Where the two fronts are at story time t, as a fraction of the tank's length from the rear (-0.15 .. 1.15: both
 *  ends are off the tank, so the start and the end of a sweep show nothing). The solid tank shows where k > f1
 *  (not reached yet by the first front) or k < f2 (rebuilt by the second). */
export function disFronts(t: number) {
  const f1 = -0.15 + 1.3 * clamp01((t - DIS.outA) / (DIS.outB - DIS.outA));
  const f2 = -0.15 + 1.3 * clamp01((t - DIS.inA) / (DIS.inB - DIS.inA));
  return { f1, f2, on: t > DIS.outA - 0.005 && t < DIS.inB + 0.005 };
}
/** How far the points have drifted (0 = on the surface, 1 = widest), smooth through the cut (it stops there). */
export function disSpread(t: number) {
  return t < T.cut ? smooth((t - DIS.spreadA) / (T.cut - DIS.spreadA)) : 1 - smooth((t - T.cut) / (DIS.spreadB - T.cut));
}
/** The paper veil over the 3D world at the cut (1 = all paper): it hides the jump from the hero area to the route. */
export function disVeil(t: number) {
  const d = Math.abs(t - T.cut) / DIS.veil;
  return d >= 1 ? 0 : 1 - d * d * (3 - 2 * d);
}

export const disUniforms = {
  uDisOn: { value: 0 },
  uDisF1: { value: -0.15 },
  uDisF2: { value: -0.15 },
  uDisInv: { value: new THREE.Matrix4() },            // world -> the tank body's frame
  uDisBox: { value: new THREE.Vector2(-0.15, 0.15) }, // the tank's rear and front (body x, metres)
};

const VERT = /* glsl */ `
  { vec4 dw = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
    dw = instanceMatrix * dw;
#endif
    vDisW = (modelMatrix * dw).xyz; }`;
const FRAG_HEAD = /* glsl */ `
uniform float uDisOn, uDisF1, uDisF2;
uniform mat4 uDisInv;
uniform vec2 uDisBox;
varying vec3 vDisW;
float disK() {
  vec3 lp = (uDisInv * vec4(vDisW, 1.0)).xyz;
  float k = (lp.x - uDisBox.x) / (uDisBox.y - uDisBox.x);
  // blocky noise (7 mm cubes): the front breaks the surface up in small cells, as a scan would
  float h = fract(sin(dot(floor(lp * 140.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  return k + (h - 0.5) * 0.14;
}`;
const FRAG_CUT = /* glsl */ `
#ifdef DIS_CUT
  float disE = 1.0;
  if (uDisOn > 0.5) {
    float disk = disK();
    if (disk <= uDisF1 && disk >= uDisF2) discard;
    disE = min(abs(disk - uDisF1), abs(disk - uDisF2));
  }
#endif`;
// a thin ink seam on the solid side of each front
const FRAG_EDGE = /* glsl */ `
#ifdef DIS_CUT
  if (uDisOn > 0.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.055), 0.5 * (1.0 - smoothstep(0.003, 0.01, disE)));
#endif`;

// The cut needs a `discard` in the tank's shaders, and a shader that can discard loses the GPU's early depth test:
// every hidden fragment of the tank (the parts inside it, the far side) was then lit in full (shadows, clearcoat, the
// environment). In close shots that cost a laptop GPU about a third of each frame, all through the story. So the cut
// is a shader variant (DIS_CUT), in the shaders only while the dissolve runs (PointDissolve.tsx: setDisCut). Both
// variants are compiled at load (components/Scene.tsx, WarmUp), so the switch costs no compile.
// (kept on globalThis: when this module reloads while the page stays open, the materials still use the old closures)
const disState: { cut: boolean; mats: Set<THREE.Material> } =
  ((globalThis as unknown as { __disState?: { cut: boolean; mats: Set<THREE.Material> } }).__disState ??= { cut: false, mats: new Set() });
/** Put the cut into the tank's shaders (on) or take it out (off). */
export function setDisCut(on: boolean) {
  if (disState.cut === on) return;
  disState.cut = on;
  disState.mats.forEach((m) => { m.needsUpdate = true; });
}

function patchShader(sh: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(sh.uniforms, disUniforms);
  if (disState.cut) sh.fragmentShader = `#define DIS_CUT\n${sh.fragmentShader}`;
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vDisW;")
    .replace("#include <project_vertex>", `#include <project_vertex>${VERT}`);
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", `#include <common>\n${FRAG_HEAD}`)
    .replace("void main() {", `void main() {${FRAG_CUT}`);
  if (sh.fragmentShader.includes("#include <dithering_fragment>"))
    sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>${FRAG_EDGE}`);
}

/** Make one tank material dissolve-aware. It keeps any patch the material already has and adds this one. */
export function dissolvePatch(mat: THREE.Material) {
  // (the mark is on the material itself, not in a set of this module: when the code reloads while the page stays
  // open, the set would be new and empty, the material would get a second patch, and its shader would not compile;
  // the tank then showed only its wires and the points)
  if (mat.userData.disPatched) return;
  mat.userData.disPatched = true;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); patchShader(sh); };
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|dis${disState.cut ? 1 : 0}`;
  disState.mats.add(mat);
  mat.needsUpdate = true;
}

/** The shadow of the tank goes with the solid tank: one depth material with the same cut, for every tank mesh. */
export const disDepth = (() => {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = patchShader;
  m.customProgramCacheKey = () => `dis-depth${disState.cut ? 1 : 0}`;
  disState.mats.add(m);
  return m;
})();
