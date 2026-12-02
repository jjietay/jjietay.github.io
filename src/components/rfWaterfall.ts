// ST Engineering: an RF spectrogram (a waterfall display) in matplotlib's inferno colours, drawn flat and head-on on
// its own small WebGL canvas (no three.js). Frequency runs left to right across the band, time runs down (the newest
// line is at the top). What is in it:
//   - the drone's control link, a frequency-hopping spread spectrum (FHSS) signal: small, short boxes that step
//     across the band from left to right, one hop after the other
//   - Wi-Fi: large boxes on the Wi-Fi channels, longer and wider, that come and go and overlap each other
//   - the detector's output: a box with a label on each drone hop it finds. A hop that lies under Wi-Fi is lost in it:
//     no detection (a faint "MISSED" mark shows where it was)
// One set of events (made in JS from the signal clock) drives both the shader and the boxes, so every detection box
// sits exactly on its hop. 5.8 GHz: the drone's video downlink is one wide, steady band instead of hops. Switching
// the band plays the SENTINEL demo's sensor dropout: a stepped glitch, then the picture reboots from a line.
// The canvas covers the whole screen; the picture sits in a column of it. A view (see View) bends the screen like the
// inside of a cylinder and zooms into one point of the picture (the dive at the end of the flat run, FlatRun.tsx). A
// drone hop is one flat colour in its core (the top of the colour map), so the dive can end in that clean colour.

export const SPAN = 7.0;                  // seconds of signal shown top to bottom
const MAX_EV = 64;
export const HOP_LEN = 0.085;             // s
/** Part of the band, at each side of an event, over which its edge fades in (the core of a hop is inside it). */
export const EDGE = 0.006;

const hash = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export type Band = "2.4" | "5.8";
type Ev = { x0: number; x1: number; t0: number; t1: number; kind: 0 | 1 | 2 };   // kind 0 Wi-Fi, 1 drone hop, 2 drone video link

// 2.4 GHz band 2400 - 2483.5 MHz: Wi-Fi channels 1, 6, 11 (20 MHz wide)
const WIFI_24 = [0.144, 0.443, 0.743], WIFI_58 = [0.18, 0.5, 0.82];
const WIFI_W = 0.24;
const HOP = 0.21, HOPS = 12, HOP_W = 0.026;   // s, hops per sweep, part of the band

/** Signal events in the window [now - SPAN, now]. */
function events(now: number, band: Band): Ev[] {
  const out: Ev[] = [];
  const chans = band === "2.4" ? WIFI_24 : WIFI_58;
  // Wi-Fi: per channel, bursts in 0.45 s slots; a burst can run over several slots
  const slot = 0.45;
  for (let c = 0; c < chans.length; c++) {
    for (let k = Math.floor((now - SPAN - 2) / slot); k <= Math.floor(now / slot); k++) {
      if (hash(k, c + 1) < 0.5) continue;
      const t0 = k * slot + hash(k, c + 7) * 0.15, t1 = t0 + 0.25 + hash(k, c + 13) * 1.1;
      if (t1 < now - SPAN || t0 > now) continue;
      const wob = (hash(k, c + 21) - 0.5) * 0.03;
      out.push({ x0: chans[c] - WIFI_W / 2 + wob, x1: chans[c] + WIFI_W / 2 + wob, t0, t1: Math.min(t1, now), kind: 0 });
    }
  }
  if (band === "2.4") {
    // the drone hops left to right across the band, one sweep after the other (a little jitter in each channel)
    for (let k = Math.floor((now - SPAN) / HOP); k <= Math.floor(now / HOP); k++) {
      const t0 = k * HOP, t1 = t0 + HOP_LEN;
      if (t1 < now - SPAN || t0 > now) continue;
      const i = ((k % HOPS) + HOPS) % HOPS;
      const xc = 0.06 + (i / (HOPS - 1)) * 0.88 + (hash(k, 3) - 0.5) * 0.02;
      out.push({ x0: xc - HOP_W / 2, x1: xc + HOP_W / 2, t0, t1: Math.min(t1, now), kind: 1 });
    }
  } else {
    // the video downlink: one wide, steady band, cut in 0.5 s blocks for the detector
    for (let k = Math.floor((now - SPAN) / 0.5); k <= Math.floor(now / 0.5); k++) {
      const t0 = k * 0.5, t1 = t0 + 0.48;
      if (t1 < now - SPAN || t0 > now) continue;
      out.push({ x0: 0.33, x1: 0.47, t0, t1: Math.min(t1, now), kind: 2 });
    }
  }
  return out.slice(0, MAX_EV);
}

/** The detector's boxes at signal time `now`, as parts of the picture (x across 0..1, y down 0..1 from the top). A drone
 *  event is found when it is complete and no Wi-Fi burst covers it. */
export function detections(now: number, band: Band) {
  const ev = events(now, band);
  const wifi = ev.filter((e) => e.kind === 0);
  const out: { x0: number; x1: number; y0: number; y1: number; missed: boolean; age: number }[] = [];
  for (const e of ev) {
    if (e.kind === 0) continue;
    const done = now - e.t1 > 0.02 || e.t1 - e.t0 >= (band === "2.4" ? HOP_LEN : 0.48) - 1e-3;
    if (!done) continue;
    const missed = wifi.some((w) => w.x0 < e.x1 && w.x1 > e.x0 && w.t0 < e.t1 && w.t1 > e.t0);
    out.push({ x0: e.x0, x1: e.x1, y0: (now - e.t1) / SPAN, y1: (now - e.t0) / SPAN, missed, age: now - e.t1 });
  }
  return out;
}

const vert = `attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;
const frag = `
precision highp float; varying vec2 vUv;
uniform float uNow; uniform int uN; uniform float uG;
uniform vec2 uSize;               // the screen (CSS px)
uniform vec2 uCol;                // the picture column: left edge and width (CSS px)
uniform vec4 uView;               // the dive: the point zoomed into (x, y) and where it shows on the screen (x, y), CSS px
uniform vec4 uZoom;               // zoom, bend, fill (1: all the screen is the hop colour), glow (the CRT on)
uniform float uRushIn;            // 0 .. 1: the end of the rush into the burst: the whole screen blends into the burst colour
                                  // (on a wide screen the burst is not tall enough to fill it: no dark bands at the top and the bottom)
uniform float uWash;
uniform float uWarp;              // 0 .. about 0.15: the dive's radial warp blur (part of the way to the centre)              // 0 .. 1: the whole picture turns to the paper colour (the end of the dive, before the cut)
uniform vec4 uEv[${MAX_EV}];      // x0, x1, t0, t1
uniform float uKind[${MAX_EV}];   // 0 Wi-Fi, 1 drone hop, 2 drone video link
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
// matplotlib's "inferno" colour map (polynomial fit by Matt Zucker, CC0): black -> purple -> red -> orange -> yellow
vec3 inferno(float t){
  const vec3 c0 = vec3(0.0002189403691192265, 0.001651004631001012, -0.01948089843709184);
  const vec3 c1 = vec3(0.1065134194856116, 0.5639564367884091, 3.932712388889277);
  const vec3 c2 = vec3(11.60249308247187, -3.972853965665698, -15.9423941062914);
  const vec3 c3 = vec3(-41.70399613139459, 17.43639888205313, 44.35414519872813);
  const vec3 c4 = vec3(77.162935699427, -33.40235894210092, -81.80730925738993);
  const vec3 c5 = vec3(-71.31942824499214, 32.62606426397723, 73.20951985803202);
  const vec3 c6 = vec3(25.13112622477341, -12.24266895238567, -23.07032500287172);
  t = clamp(t, 0.0, 1.0);
  return c0 + t * (c1 + t * (c2 + t * (c3 + t * (c4 + t * (c5 + t * c6)))));
}
float level(vec2 uv){
  float x = uv.x;
  float tt = uNow - (1.0 - uv.y) * ${SPAN.toFixed(1)};   // the signal time of this line (top = now)
  float v = 0.07 + 0.07 * n(vec2(x * 220., tt * 60.)) + 0.04 * n(vec2(x * 30., tt * 8.));   // noise floor
  for (int i = 0; i < ${MAX_EV}; i++) {
    if (i >= uN) break;
    vec4 e = uEv[i];
    if (x < e.x || x > e.y || tt < e.z || tt > e.w) continue;
    float edge = smoothstep(0.0, ${EDGE}, x - e.x) * smoothstep(0.0, ${EDGE}, e.y - x);
    if (uKind[i] < 0.5) v += 0.26 * edge * (0.6 + 0.4 * n(vec2(x * 400., tt * 120.)));   // Wi-Fi: wide, grainy (OFDM)
    else if (uKind[i] < 1.5) v += 1.0 * edge;                                            // drone hops: small, bright (the core is past the top of the map: one flat colour)
    else v += 0.42 * edge * (0.75 + 0.25 * n(vec2(x * 260., tt * 90.)));                // drone video link (5.8 GHz): steady, grainy
  }
  return clamp(v, 0.0, 1.1);
}
// the bend: the screen sees the picture as if it lay on the inside of a cylinder, so its edges come nearer and grow
// (the long side of the screen bends most). Screen point -> the point of the flat picture under it.
vec2 bend(vec2 p){
  float L = 0.5 * max(uSize.x, uSize.y);
  vec2 n = (p - 0.5 * uSize) / L;
  vec2 w = uSize.x >= uSize.y ? vec2(1.0, 0.4) : vec2(0.4, 1.0);
  return 0.5 * uSize + n * (1.0 - uZoom.y * dot(w, n * n)) * L;
}
vec3 pictureAt(vec2 p){
  vec3 fillCol = clamp(inferno(1.0), 0.0, 1.0);         // the colour of a hop's core
  vec3 paper = vec3(0.9647, 0.9647, 0.9529);           // #f6f6f3: the 3D day scene's background, so the cut is paper to paper
  if (uZoom.z >= 1.0) return mix(fillCol, paper, uWash);
  vec2 q = uView.xy + (bend(p) - uView.zw) / uZoom.x;   // the point of the picture under this pixel
  vec2 uv = vec2((q.x - uCol.x) / uCol.y, 1.0 - q.y / uSize.y);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    vec3 bg = 1.0 - (1.0 - vec3(0.043, 0.043, 0.047)) * (1.0 - fillCol * uRushIn);
    return mix(bg, paper, uWash);   // (the night background)
  }
  float boost = 1.0; bool inv = false; bool hide = false;
  // retuning to the other band: the SENTINEL demo's sensor dropout. First a glitch (0 .. 0.5): slices of the picture
  // jump sideways, some inverted, in steps; then a reboot (0.5 .. 1): the picture opens from a bright line.
  if (uG < 0.5) {
    float k = floor(uG * 20.0);                         // 10 steps over the glitch
    float y0 = 0.0, y1 = 1.0, dx = 0.0;
    if (k < 2.0)      { y0 = 0.58; y1 = 0.88; dx = -0.034; }
    else if (k < 4.0) { y0 = 0.08; y1 = 0.38; dx = 0.028; inv = true; }
    else if (k < 6.0) { y0 = 0.36; y1 = 0.70; dx = -0.015; boost = 1.8; }
    else if (k < 7.0) { y0 = 0.72; y1 = 1.00; dx = 0.04; }
    else if (k < 9.0) { y0 = 0.20; y1 = 0.52; dx = -0.025; inv = true; }
    else              { y0 = 0.06; y1 = 0.94; dx = 0.01; boost = 1.5; }
    hide = uv.y < y0 || uv.y > y1;
    uv.x = fract(uv.x - dx);
  } else if (uG < 1.0) {
    float r = (uG - 0.5) / 0.5;                         // 0 .. 1
    float openH = r < 0.45 ? 0.006 : 0.5 * (r - 0.45) / 0.55;   // ("half" is a reserved word in GLSL)
    hide = abs(uv.y - 0.5) > openH;
    boost = mix(3.0, 1.0, clamp(r * 1.4, 0.0, 1.0));
  }
  float v = hide ? 0.0 : level(uv) * boost;
  vec3 col = inferno(clamp((v - 0.06) * 1.12, 0.0, 1.0));   // a real spectrogram's colours; the noise floor near black
  if (inv && !hide) col = vec3(1.0) - col;
  col = min(col * uZoom.w, vec3(1.0));                  // (only the picture glows, not the dark round it)
  // (a screen blend: it only brightens towards the burst colour, so it never passes through a muddy grey)
  col = 1.0 - (1.0 - col) * (1.0 - fillCol * uRushIn);
  return mix(col, paper, uWash);
}
// the dive's warp: while the zoom speeds up, each pixel also takes the picture from points nearer the zoom's centre
// (a radial blur, like a jump to light speed), stronger as the zoom gets faster
void main(){
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uSize;            // CSS px, y down
  if (uWarp < 0.004) { gl_FragColor = vec4(pictureAt(p), 1.0); return; }
  // (4 samples, each moved by a random part of a step per pixel: as smooth as more samples, at half the cost)
  vec3 c = vec3(0.0);
  float j = h(p);
  for (int i = 0; i < 4; i++) c += pictureAt(uView.zw + (p - uView.zw) * (1.0 - uWarp * (float(i) + j) / 4.0));
  gl_FragColor = vec4(c / 4.0, 1.0);
}`;

/** The dive's view (CSS px, y down): the picture point F = (fx, fy) shows at the screen point (gx, gy), zoomed by
 *  zoom; bend 0 is flat; fill 1 paints the whole screen in the hop colour; glow (1 = none) brightens the picture; wash 0 .. 1 turns all of it to
 *  the paper colour. */
export type View = { W: number; H: number; colX: number; colW: number; fx: number; fy: number; gx: number; gy: number; zoom: number; bend: number; fill: number; glow: number; wash: number; rush: number; warp: number };

/** Where a picture point (CSS px) shows on the screen under a view: the inverse of the shader's bend (a few steps of
 *  a fixed-point search; the bend is small, so they converge fast). */
export function toScreen(v: View, x: number, y: number) {
  const L = 0.5 * Math.max(v.W, v.H), wide = v.W >= v.H;
  const mx = (v.gx + (x - v.fx) * v.zoom - 0.5 * v.W) / L, my = (v.gy + (y - v.fy) * v.zoom - 0.5 * v.H) / L;
  let nx = mx, ny = my;
  for (let i = 0; i < 6; i++) {
    const r = (wide ? 1 : 0.4) * nx * nx + (wide ? 0.4 : 1) * ny * ny, k = Math.max(0.2, 1 - v.bend * r);
    nx = mx / k; ny = my / k;
  }
  return [0.5 * v.W + nx * L, 0.5 * v.H + ny * L];
}

/** The waterfall on a canvas: draw(now, band, glitch, view) paints one picture (glitch 0 .. 1 is the band change,
 *  1 = none). */
export function waterfall(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn("rfWaterfall shader:", gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram()!;
  const vs = sh(gl.VERTEX_SHADER, vert), fs = sh(gl.FRAGMENT_SHADER, frag);
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle over the screen
  const aP = gl.getAttribLocation(prog, "aP");
  gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uNow = u("uNow"), uN = u("uN"), uG = u("uG"), uEv = u("uEv"), uKind = u("uKind");
  const uSize = u("uSize"), uCol = u("uCol"), uView = u("uView"), uZoom = u("uZoom"), uWash = u("uWash"), uRushIn = u("uRushIn"), uWarp = u("uWarp");
  const ev4 = new Float32Array(MAX_EV * 4), kinds = new Float32Array(MAX_EV);
  return {
    draw(now: number, band: Band, glitch: number, v: View) {
      // In the dive the screen shows only a small part of the picture: events wholly outside that part are left out
      // (each pixel loops over every event uploaded; on a laptop GPU the dive took longer than a frame). Exact: every
      // pixel's picture point lies in that part (the bend only pulls points towards the middle, never past it; the
      // warp's samples lie between a pixel and the zoom's centre). Not during the band glitch (it wraps x).
      let ev = events(now, band);
      if (v.zoom > 1.0001 && glitch >= 1) {
        const qx0 = v.fx - v.gx / v.zoom, qx1 = v.fx + (v.W - v.gx) / v.zoom;
        const qy0 = v.fy - v.gy / v.zoom, qy1 = v.fy + (v.H - v.gy) / v.zoom;
        const x0 = (qx0 - v.colX) / v.colW - 1e-3, x1 = (qx1 - v.colX) / v.colW + 1e-3;
        const tHi = now - (qy0 / v.H) * SPAN + 1e-3, tLo = now - (qy1 / v.H) * SPAN - 1e-3;
        ev = ev.filter((e) => e.x1 >= x0 && e.x0 <= x1 && e.t1 >= tLo && e.t0 <= tHi);
      }
      ev.forEach((e, i) => { ev4.set([e.x0, e.x1, e.t0, e.t1], i * 4); kinds[i] = e.kind; });
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(uNow, now); gl.uniform1i(uN, ev.length); gl.uniform1f(uG, glitch);
      gl.uniform4fv(uEv, ev4); gl.uniform1fv(uKind, kinds);
      gl.uniform2f(uSize, v.W, v.H); gl.uniform2f(uCol, v.colX, v.colW);
      gl.uniform4f(uView, v.fx, v.fy, v.gx, v.gy); gl.uniform4f(uZoom, v.zoom, v.bend, v.fill, v.glow); gl.uniform1f(uWash, v.wash); gl.uniform1f(uRushIn, v.rush); gl.uniform1f(uWarp, v.warp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() { gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs); },
  };
}
