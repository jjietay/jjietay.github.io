// The magnifier of the /creative wall (PhotoWall): a copy of the liquid glass lens of JJ's Carine
// site (~/carine-site/src/main.js, `lens`), on ONE WebGL2 canvas over the whole wall, so it stays one clean shape over
// picture edges and gaps.
//   Shape: a "droplet metaballs" chain: a head on the pointer and 6 tail points (sizes 1 .. 0.52 of the head), each
//   tail point on a critically damped spring to the one before it (w = 30 - 2.6 i rad/s, no bounce), its distance
//   capped at 0.22 x (its size + the size before) x R; the points melt as a normalised metaball field (sum r^2 / d^2,
//   outline where the sum reaches 1). At rest it is an exact circle of radius R; moving, a short fat bulge trails.
//   The head follows the pointer with 1 - exp(-40 dt); the lens size grows and shrinks on a critically damped spring
//   (14 rad/s). Steps of 1/120 s. Only the mouse moves it: the chain lives in screen px, so pictures moving under a
//   still pointer only change what it shows.
//   Glass: zoom towards the head's centre by depth (2x in the middle, none at the edge: z = h (2 - h) / 2), a small
//   colour split near the edge (3.5 %), a thin bright edge, a soft shade inside it, a soft highlight up and left, and
//   a faint shadow just outside (10 %). Never refracted along the outline's normal (that drew radial streaks).
// Adapted here: paper (#f6f6f3) instead of Carine's white between the pictures; the pictures come as "slots" (a 3 x 3
// map from canvas px to the picture's own 0..1 square: a perspective quad on the wall), laid front
// to back with anti-aliased edges, and the wall's top and bottom fade. A playing video is uploaded again each frame.

export const SLOTS = 6;   // (a gap corner on the wall meets 4 tiles; the tail can reach 2 more)
const CACHE = 12;
const N = 7;                                            // points in the chain (head + tail)
const SIZE = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52];   // tail radius / head radius: short and fat
const INV_S = 1 / SIZE.reduce((t, v) => t + v * v, 0);

/** need: the width (device px) the whole picture is shown at inside the lens (2x zoom at most). */
export type LensSlot = { i: number; inv: Float32Array; fit: [number, number, number, number]; a: number; need?: number };
export type LensSource = { full: string; fullW: number; small: () => HTMLImageElement | HTMLVideoElement | null };

const VS = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D t0, t1, t2, t3, t4, t5;
uniform mat3 hm[${SLOTS}];   // canvas px -> the picture's 0..1 square (homogeneous)
uniform vec4 fit[${SLOTS}];  // cover fit: scale xy, offset xy
uniform float al[${SLOTS}];  // opacity of the picture
uniform int cnt;
uniform vec4 clip;           // pictures show only inside this rect (x0, y0, x1, y1; canvas px) ...
uniform float fade;          // ... and fade to paper over this many px at its top and bottom (the wall's mask)
uniform vec2 size;           // canvas size, CSS px
uniform float dpr;
uniform vec3 D[${N}];        // chain points: x, y, radius (CSS px)
uniform float R;             // head radius: the depth scale of the glass
uniform float invS;          // 1 / (sum of squared chain sizes): keeps a still lens exactly radius R
out vec4 o;
const vec3 PAGE = vec3(0.965, 0.965, 0.953);   // the paper between and around the pictures
#define SLOT(K, T) { vec3 h = hm[K] * vec3(q, 1.0); vec2 uv = h.xy / h.z; vec2 fw = max(fwidth(uv), vec2(1e-6)); vec2 e = clamp(min(uv, 1.0 - uv) / fw + 0.5, 0.0, 1.0); float a = e.x * e.y * step(0.0, h.z) * (cnt > K ? 1.0 : 0.0) * inClip; vec3 pix = mix(PAGE, texture(T, uv * fit[K].xy + fit[K].zw).rgb, al[K] * fk); acc += rem * a * pix; rem *= 1.0 - a; }
vec3 pic(vec2 q) {           // what lies at canvas point q: the pictures (front first), or the paper
  float inClip = step(clip.x, q.x) * step(q.x, clip.z) * step(clip.y, q.y) * step(q.y, clip.w);
  float fk = fade > 0.0 ? smoothstep(clip.y, clip.y + fade, q.y) * (1.0 - smoothstep(clip.w - fade, clip.w, q.y)) : 1.0;
  vec3 acc = vec3(0.0);
  float rem = 1.0;
  SLOT(0, t0) SLOT(1, t1) SLOT(2, t2) SLOT(3, t3) SLOT(4, t4) SLOT(5, t5)
  return acc + rem * PAGE;
}
// metaball field: each chain point gives a smooth falloff (radius^2 / distance^2); the outline is where the sum
// reaches 1. Points close together melt into one smooth drop, with no corners or seams at any offset.
float sdf(vec2 p) {          // distance-like value: < 0 inside (exactly the distance for a still, round lens)
  float f = 0.0;
  for (int i = 0; i < ${N}; i++) { vec2 q = p - D[i].xy; f += D[i].z * D[i].z / max(dot(q, q), 1e-3); }
  return R * (inversesqrt(max(f * invS, 1e-6)) - 1.0);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr;
  float d = sdf(p);
  // zoom towards the head's centre, fading smoothly to none at the edge (2x in the middle); it depends only on
  // position and depth, so it is smooth everywhere (no streaks). (Every sample is taken before any branch, so the
  // edge anti-aliasing of the pictures has its derivatives.)
  vec2 c = D[0].xy, off = p - c;
  float h = clamp(-d / max(R, 1e-3), 0.0, 1.0);
  float z = 0.5 * h * (2.0 - h);
  float ca = 0.035 * (1.0 - h);   // colour split, a little stronger towards the edge
  vec3 col = vec3(pic(c + off * (1.0 - z * (1.0 + ca))).r, pic(c + off * (1.0 - z)).g, pic(c + off * (1.0 - z * (1.0 - ca))).b);
  col = mix(col, vec3(1.0), 0.25 * smoothstep(0.08, 0.0, h));                         // thin bright edge
  col *= 1.0 - 0.06 * smoothstep(0.3, 0.06, h);                                       // soft shade inside it
  col = mix(col, vec3(1.0), 0.07 * smoothstep(0.6, 0.0, length(off / max(R, 1e-3) - vec2(-0.35, -0.4))));  // highlight
  float a = smoothstep(0.0, 1.2, -d);
  if (d > R * 0.14 || R < 0.5) { o = vec4(0.0); return; }
  if (d > 0.0) {             // soft shadow just outside the edge
    float s = 1.0 - d / (R * 0.14);
    o = vec4(0.0, 0.0, 0.0, 0.10 * s * s);
    return;
  }
  o = vec4(col * a, a);
}`;

/** Inverse of a row-major 3 x 3 matrix m, written column-major into out (for a GLSL mat3). False if singular. */
export function invertTo(m: number[], out: Float32Array) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return false;
  const k = 1 / det;
  const r = [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) out[col * 3 + row] = r[row * 3 + col] * k;
  return true;
}

/** Cover fit of a picture (iw x ih) in a box (bw x bh): texture scale and offset. */
export function coverFit(bw: number, bh: number, iw: number, ih: number, out: [number, number, number, number]) {
  const s = Math.max(bw / iw, bh / ih), fx = bw / (iw * s), fy = bh / (ih * s);
  out[0] = fx; out[1] = fy; out[2] = (1 - fx) / 2; out[3] = (1 - fy) / 2;
  return out;
}

export function createLens(cv: HTMLCanvasElement, srcs: LensSource[]) {
  const gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aLoc = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(aLoc); gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
  const U: Record<string, WebGLUniformLocation | null> = {};
  for (const k of ["t0", "t1", "t2", "t3", "t4", "t5", "hm", "fit", "al", "cnt", "clip", "fade", "size", "dpr", "D", "R", "invS"]) U[k] = gl.getUniformLocation(prog, k);
  for (let k = 0; k < SLOTS; k++) gl.uniform1i(U[`t${k}`], k);
  gl.uniform1f(U.invS, INV_S);

  // ---------- textures ----------
  type Tex = { tex: WebGLTexture; w: number; used: number };
  const texs = new Map<number, Tex>();
  const bigs = new Map<number, { w: number; bmp: ImageBitmap | null }>();   // larger pictures: asked / ready
  const UPLOAD = SLOTS;    // uploads use their own unit, never one the shader reads
  let frameNo = 0, drawn = false, newLeft = 2, bigLeft = 1, dead = false;
  const upload = (o: Tex, src: TexImageSource, w: number, mip = true) => {
    gl.activeTexture(gl.TEXTURE0 + UPLOAD); gl.bindTexture(gl.TEXTURE_2D, o.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    o.w = w;
  };
  const ask = (i: number, need: number) => {
    const s = srcs[i], w = Math.min(s.fullW, Math.ceil((need * 1.15) / 64) * 64);
    const b = bigs.get(i);
    if (b && b.w >= w) return;
    const rec = { w, bmp: null as ImageBitmap | null };
    bigs.set(i, rec);
    fetch(s.full).then((r) => r.blob()).then((blob) => createImageBitmap(blob, { resizeWidth: w, resizeQuality: "high" }))
      .then((bmp) => { if (dead || bigs.get(i) !== rec) bmp.close(); else rec.bmp = bmp; }).catch(() => {});
  };
  const texFor = (i: number, need: number): WebGLTexture | null => {
    let o = texs.get(i);
    const small = srcs[i].small();
    const video = small instanceof HTMLVideoElement ? small : null;
    const smallW = video ? (video.readyState >= 2 ? video.videoWidth : 0)
      : small instanceof HTMLImageElement && small.complete && small.naturalWidth > 0 ? small.naturalWidth : 0;
    if (!video && smallW < need * 0.9) ask(i, need);
    const big = video ? null : bigs.get(i)?.bmp ?? null;
    if (!o) {
      if ((!big && !smallW) || newLeft <= 0) return null;
      newLeft--;
      const tex = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + UPLOAD); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      o = { tex, w: 0, used: frameNo };
      if (big && big.width > smallW) upload(o, big, big.width); else upload(o, small!, smallW, !video);
      texs.set(i, o);
      if (texs.size > CACHE) {   // drop the one used longest ago
        let old = -1, t = Infinity;
        texs.forEach((v, k) => { if (v.used < t && k !== i) { t = v.used; old = k; } });
        if (old >= 0) { gl.deleteTexture(texs.get(old)!.tex); texs.delete(old); bigs.get(old)?.bmp?.close(); bigs.delete(old); }
      }
    } else if (video && smallW && o.used !== frameNo) upload(o, video, smallW, false);   // a playing video: each frame
    else if (big && big.width > o.w && bigLeft > 0) { bigLeft--; upload(o, big, big.width); }
    o.used = frameNo;
    return o.tex;
  };

  // ---------- the chain (Carine's numbers) ----------
  const drops = Array.from({ length: N }, () => ({ x: 0, y: 0, vx: 0, vy: 0 }));
  let g = 0, gv = 0, R = 0;
  const box = [0, 0, 0, 0];   // the lens's reach (client px): x0, y0, x1, y1

  const hm = new Float32Array(SLOTS * 9), fit = new Float32Array(SLOTS * 4), al = new Float32Array(SLOTS);
  const dBuf = new Float32Array(N * 3);
  return {
    /** Call once at the start of each frame (the upload budget). */
    begin() { frameNo++; newLeft = 2; bigLeft = 1; },
    /** (drawing may take two more new pictures this frame: a missing one would show as paper) */
    /** Load picture i (shown `need` device px wide) ahead, without drawing. */
    warm(i: number, need: number) { texFor(i, need); },
    /** Move the chain one frame: `on` (the pointer is on the pictures), the pointer (client px), R0 = the lens
     *  radius when fully open. Returns the reach box (client px) or null when there is nothing to draw. */
    step(dt: number, on: boolean, mx: number, my: number, R0: number): number[] | null {
      if (on && g < 0.02) for (const d of drops) Object.assign(d, { x: mx, y: my, vx: 0, vy: 0 });
      const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;   // small steps: stable springs
      const Rg = R0 * Math.max(g, 0.05);
      for (let s = 0; s < n; s++) {
        if (on) { const a = 1 - Math.exp(-h * 40); drops[0].x += (mx - drops[0].x) * a; drops[0].y += (my - drops[0].y) * a; }
        for (let i = 1; i < N; i++) {             // tail: critically damped springs (no bounce), length capped
          const d = drops[i], f = drops[i - 1], w = 30 - i * 2.6;
          d.vx += (w * w * (f.x - d.x) - 2 * w * d.vx) * h; d.vy += (w * w * (f.y - d.y) - 2 * w * d.vy) * h;
          d.x += d.vx * h; d.y += d.vy * h;
          const gx = d.x - f.x, gy = d.y - f.y, gap = Math.hypot(gx, gy), max = Rg * (SIZE[i] + SIZE[i - 1]) * 0.22;
          if (gap > max) {
            const k = max / gap; d.x = f.x + gx * k; d.y = f.y + gy * k;
            const along = (d.vx * gx + d.vy * gy) / gap;
            if (along > 0) { d.vx -= (along * gx) / gap; d.vy -= (along * gy) / gap; }
          }
        }
        const wg = 14;
        gv += (wg * wg * ((on ? 1 : 0) - g) - 2 * wg * gv) * h; g += gv * h;
      }
      if (!on && g < 0.01) { g = 0; gv = 0; return null; }
      R = R0 * g;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const d of drops) { x0 = Math.min(x0, d.x - R); y0 = Math.min(y0, d.y - R); x1 = Math.max(x1, d.x + R); y1 = Math.max(y1, d.y + R); }
      const pad = R * 0.25 + 4;
      box[0] = x0 - pad; box[1] = y0 - pad; box[2] = x1 + pad; box[3] = y1 + pad;
      return box;
    },
    /** Draw the lens (after step); slots in order, top first; clip (canvas px); fadePx: the wall's top/bottom fade. */
    draw(slots: LensSlot[], clip: [number, number, number, number], fadePx = 0) {
      const cr = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5);
      const w = Math.round(cr.width * dpr), h = Math.round(cr.height * dpr);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h);
      gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      drawn = false;
      if (R < 0.5) return;
      newLeft += 2;
      let k = 0;
      for (const s of slots) {
        if (k >= SLOTS) break;
        const tex = texFor(s.i, s.need ?? 0);
        if (!tex) continue;
        hm.set(s.inv, k * 9); fit.set(s.fit, k * 4); al[k] = s.a;
        gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, tex);
        k++;
      }
      drops.forEach((d, i) => { dBuf[i * 3] = d.x - cr.left; dBuf[i * 3 + 1] = d.y - cr.top; dBuf[i * 3 + 2] = R * SIZE[i]; });
      // draw only the lens's own box
      const x0 = box[0] - cr.left, y0 = box[1] - cr.top, x1 = box[2] - cr.left, y1 = box[3] - cr.top;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(Math.max(0, Math.floor(x0 * dpr)), Math.max(0, Math.floor((cr.height - y1) * dpr)), Math.max(0, Math.ceil((x1 - x0) * dpr)), Math.max(0, Math.ceil((y1 - y0) * dpr)));
      gl.uniformMatrix3fv(U.hm, false, hm); gl.uniform4fv(U.fit, fit); gl.uniform1fv(U.al, al); gl.uniform1i(U.cnt, k);
      gl.uniform4f(U.clip, clip[0], clip[1], clip[2], clip[3]); gl.uniform1f(U.fade, fadePx);
      gl.uniform2f(U.size, cr.width, cr.height); gl.uniform1f(U.dpr, dpr);
      gl.uniform3fv(U.D, dBuf); gl.uniform1f(U.R, R);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      drawn = true;
    },
    clear() {
      g = 0; gv = 0; R = 0;
      if (!drawn) return;
      gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      drawn = false;
    },
    dispose() {
      dead = true;
      texs.forEach((v) => gl.deleteTexture(v.tex)); texs.clear();
      bigs.forEach((b) => b.bmp?.close()); bigs.clear();
    },
  };
}

/** A tile's video (the film): made on the first hover (no download before), played while hovered, paused after. */
export function tileVideo(tile: HTMLElement, src: string, play: boolean) {
  let v = tile.querySelector("video");
  if (!v && play) {
    v = document.createElement("video");
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto"; v.src = src;
    v.setAttribute("aria-hidden", "true");
    tile.querySelector("img")?.after(v);
  }
  if (v) { if (play) v.play().catch(() => {}); else v.pause(); }
}
/** The tile's video while it plays (the lens then shows its frames), else null. */
export const playingVideo = (tile: HTMLElement | null | undefined) => {
  const v = tile?.querySelector("video");
  return v && !v.paused && v.readyState >= 2 ? v : null;
};
