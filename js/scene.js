import { pose, mul, ease, strideLength } from './pose.js';
import { raceAt, outPos, outVel, ZONE } from './engine.js';
import { WORLD, BODY, SHADE, MARKS, BATON, V_FULL, V_BODY, V_SHADE, V_MARKS, V_BATON } from './shaders.js';

const X0 = -13.6, X1 = 34.4, LANE = 1.22, sat = (x) => Math.min(1, Math.max(0, x)), mix = (a, b, t) => a + (b - a) * t, hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const SUN = norm([.402, .156, .9025]);

export function createScene(canvas, box, on) {
  const S = { mark: 6, best: 6, runs: [], reps: [], spot: false }, dots = Array.from({ length: 100 }, (_, i) => ({ x: 10, z: (hash(i) - .5) * .86, r: (hash(i + 300) - .5) * .7, k: 0, v: 0 })), still = matchMedia('(prefers-reduced-motion: reduce)');
  const g = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' }); let film = null, raf = 0, last = 0, W = 1, H = 1, dpr = 1, body = null, shown = false;
  // ---- the lane as a control: works with or without WebGL ----
  const lane = () => box.getBoundingClientRect(), toX = (e) => { const r = lane(); return X0 + (e.clientX - r.left) / r.width * (X1 - X0); };
  let grab = null; const spotAt = (e) => Math.min(ZONE, Math.max(0, toX(e)));
  box.addEventListener('pointerdown', (e) => { if (S.spot) { on.onSpot(spotAt(e)); return; } const x = toX(e); if (x > 3) return; box.setPointerCapture(e.pointerId); grab = Math.abs(x + S.mark) < 2.2 ? x + S.mark : 0; on.onTape(-(x - grab), false); });
  box.addEventListener('pointermove', (e) => { if (grab !== null) on.onTape(-(toX(e) - grab), false); }); const up = (e) => { if (grab === null) return; const d = -(toX(e) - grab); grab = null; on.onTape(d, true); }; box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  const flags = [['#z0', 0], ['#z1', ZONE]].map(([s, x]) => [box.querySelector(s), x]), flag = box.querySelector('#tapeflag'), pct = (x) => (x - X0) / (X1 - X0) * 100 + '%'; for (const [el, x] of flags) el.style.left = pct(x);
  const api = { set(s) { Object.assign(S, s); flag.style.left = pct(-S.mark); wake(); }, play() { if (body) start(); }, get film() { return film; }, scrub(t) { if (film) { film.t = t; film.hold = true; cam.e = null; frame(performance.now(), true); } } };
  if (!g) { document.body.classList.add('flat'); return api; }

  // ---- GL set-up ----
  const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, '#version 300 es\nprecision highp float;precision highp int;\n' + s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); return o; };
  const prog = (v, f) => { const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, v)); g.attachShader(p, sh(g.FRAGMENT_SHADER, f)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = g.getUniformLocation(p, n); } return { p, u }; };
  const P = { world: prog(V_FULL, WORLD), body: prog(V_BODY, BODY), shade: prog(V_SHADE, SHADE), marks: prog(V_MARKS, MARKS), baton: prog(V_BATON, BATON) };
  const MW = 1024, MH = 512, mask = g.createTexture(); g.bindTexture(g.TEXTURE_2D, mask); g.texStorage2D(g.TEXTURE_2D, 7, g.RGBA8, MW, MH); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
  const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, mask, 0); g.bindFramebuffer(g.FRAMEBUFFER, null);
  const tex = (unit, src, wrap) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([158, 153, 142, 0])); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); const im = new Image(); im.onload = () => { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, im); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.activeTexture(g.TEXTURE0); api.pan = true; wake(); }; im.src = src; g.activeTexture(g.TEXTURE0); };
  tex(1, 'assets/stadium.webp', g.CLAMP_TO_EDGE);
  const empty = g.createVertexArray(), markVAO = g.createVertexArray(), markBuf = g.createBuffer(), markData = new Float32Array(160 * 5); g.bindVertexArray(markVAO); g.bindBuffer(g.ARRAY_BUFFER, markBuf); g.bufferData(g.ARRAY_BUFFER, markData.byteLength, g.DYNAMIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 4, g.FLOAT, false, 20, 0); g.vertexAttribDivisor(0, 1); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 1, g.FLOAT, false, 20, 16); g.vertexAttribDivisor(1, 1);
  Promise.all([fetch('assets/runner.json').then((r) => r.json()), fetch('assets/runner.bin').then((r) => r.arrayBuffer())]).then(([m, b]) => {
    const vao = g.createVertexArray(); g.bindVertexArray(vao); const vb = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, vb); g.bufferData(g.ARRAY_BUFFER, new Uint8Array(b, 0, m.verts * m.stride), g.STATIC_DRAW); const ib = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint8Array(b, m.verts * m.stride), g.STATIC_DRAW);
    const at = (i, n, t, o, norm_, int) => { g.enableVertexAttribArray(i); int ? g.vertexAttribIPointer(i, n, t, m.stride, o) : g.vertexAttribPointer(i, n, t, norm_, m.stride, o); }; at(0, 3, g.SHORT, 0, false); at(1, 2, g.UNSIGNED_BYTE, 6, false); at(2, 3, g.BYTE, 8, true); at(3, 4, g.UNSIGNED_BYTE, 12, false, true); at(4, 4, g.UNSIGNED_BYTE, 16, true); g.bindVertexArray(null);
    body = { vao, n: m.tris * 3, bones: m.bones }; start(); }).catch(() => wake());

  // ---- one filmed handoff ----
  let take = 0;
  function start() {
    const r = S.runs.length ? S.runs[take ? Math.floor(hash(take * 7.3) * 100) : 45] : null; if (!r) return; take++; const o = raceAt(r, S.mark), ok = !!o && o.x <= ZONE, d = S.mark; let end = 9;
    const full = ok ? o.t - o.touch : 1; if (ok) end = o.touch + Math.min(.13, full * .5); else { while (end > 1 && outPos(end - .02 - r.delay, r.v, r.tau, r.lag) > ZONE + .5) end -= .02; }
    const t0 = -(3.4) / r.vin, dt = 1 / 120, F = []; let a = hash(take) , b = 0;
    for (let t = t0; t < end + dt; t += dt) { const v = outVel(t - r.delay, r.v, r.tau, r.lag); a += r.vin * dt / strideLength(r.vin); b += v * dt / strideLength(v); F.push([-d + r.vin * t, outPos(t - r.delay, r.v, r.tau, r.lag), v, a, b]); }
    // Land the last frame on a good-looking stride: shift both cycles so the pass happens in mid-flight.
    const fix = (k, want) => { const s = want - (F.at(-1)[k] % 1); for (const f of F) f[k] += s * ease((f[4] > 0 || k === 3) ? 1 : 0); }; fix(3, .33); fix(4, .84);
    film = { r, d, ok, full, F, t0, end, touch: ok ? o.touch : end, t: still.matches ? end : t0, hold: still.matches, cam: null }; wake(); }
  const cam = { e: null };
  function actors(t) { const f = film, q = Math.min(f.F.length - 1.001, Math.max(0, (t - f.t0) * 120)), i = Math.floor(q), u = q - i, A = f.F[i], B = f.F[i + 1] || A, L = A.map((x, k) => mix(x, B[k], u)), rel = t - f.touch, off = t - f.r.delay;
    const inn = { x: L[0], z: -.20, phase: L[3], speed: f.r.vin, run: 1, lean: 9, look: 0, give: ease((rel + .30) / .26), take: 0, giveSide: 1, takeSide: 0, team: 0, tall: 1 };
    const acc = Math.min(6, Math.max(0, f.r.v / f.r.tau * (Math.exp(-Math.max(0, off) / f.r.tau) - f.r.lag))), go = ease(off / .35), out = { x: L[1], z: .20, phase: L[4], speed: L[2], run: go, lean: mix(30, 7 + acc * 2.6, go), look: 1 - ease((off + .05) / .4), give: 0, take: ease((rel + .42) / .30), giveSide: 0, takeSide: -1, team: 1, tall: .975 };
    return [inn, out]; }

  function camera(as, t, dt) { // follows a step behind and to the infield side, like a trackside camera on a rail
    const tall = H > W * 1.05, [a, b] = as, gap = b.x - a.x, near = sat(1 - (gap - 1.3) / 9), want = tall ? { e: [a.x - mix(3.4, 1.5, near), 1.5, mix(-2.5, -3.6, near)], l: [mix(a.x + 5, (a.x + b.x) / 2, near), 1.5, .05] } : { e: [a.x - mix(3.7, 1.35, near), mix(1.75, 1.32, near), mix(-3.3, -3.35, near)], l: [mix(a.x + 6, (a.x + b.x) / 2 + .1, near), mix(1.75, 1.32, near), .0] };
    if (!cam.e || !dt) { cam.e = want.e; cam.l = want.l; } else { const k = 1 - Math.exp(-dt * 7); cam.e = cam.e.map((x, i) => mix(x, want.e[i], i ? k : Math.max(k, .5))); cam.l = cam.l.map((x, i) => mix(x, want.l[i], k)); }
    const fov = tall ? 1.08 : .50, asp = W / H, f = norm(sub(cam.l, cam.e)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), sx = tall ? 0 : .34, sy = tall ? .17 : .42, n = .1, z = 400;
    const pr = Float32Array.of(1 / (fov * asp), 0, 0, 0, 0, 1 / fov, 0, 0, -sx, -sy, -(z + n) / (z - n), -1, 0, 0, -2 * z * n / (z - n), 0), vw = Float32Array.of(r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, cam.e), -dot(u, cam.e), dot(f, cam.e), 1);
    return { vp: mul(pr, vw), e: cam.e, r, u, f, fov, asp, sx, sy }; }

  function resize() { const r = canvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 1.6, 2300 / Math.max(1, r.width)); const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } W = w; H = h; }
  function frame(now, once) {
    raf = 0; if (document.hidden) return; const dt = Math.min(.05, (now - last) / 1000); last = now; resize(); let busy = false;
    if (film && !film.hold) { const left = film.end - film.t, rate = mix(.16, 1, ease((left - .02) / .55)); film.t = Math.min(film.end, film.t + dt * rate); if (film.t >= film.end - 1e-4) film.hold = true; busy = true; }
    for (let i = 0; i < 100; i++) { const r = S.runs[i], q = dots[i]; if (!r) continue; const o = raceAt(r, S.mark), ok = o && o.x <= ZONE, tx = ok ? o.x : 31 + hash(i + 50) * 2.6; if (still.matches || !shown) q.x = tx; const dx = tx - q.x; q.x += dx * (1 - Math.exp(-dt * 14)); q.k = ok ? 0 : 1; if (Math.abs(dx) > .01) busy = true; }
    shown = shown || S.runs.length > 0; paint(dt); if (busy && !once) raf = requestAnimationFrame(frame); }
  function wake() { if (!raf && g) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function paint(dt) {
    const strip = lane(), sx0 = strip.left * dpr, sy1 = H - strip.top * dpr, sh_ = strip.height * dpr, as = film && body ? actors(film.t) : null, C = as ? camera(as, film.t, dt) : camera([{ x: -4 }, { x: 0 }], 0, 0), P3 = as?.map((a) => { const q = pose(body.bones, a), T = Float32Array.of(a.tall, 0, 0, 0, 0, a.tall, 0, 0, 0, 0, a.tall, 0, a.x, q.y * a.tall, a.z, 1), M = q.M.map((m) => mul(T, m)), all = new Float32Array(16 * M.length); M.forEach((m, i) => all.set(m, i * 16)); return { ...a, q, T, M, all }; });
    const cx = as ? (as[0].x + as[1].x) / 2 : 0, bx = [cx - 9, -4.5, 18, 9]; // ground patch covered by the shadow picture
    if (P3) { g.bindFramebuffer(g.FRAMEBUFFER, fb); g.viewport(0, 0, MW, MH); g.disable(g.DEPTH_TEST); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.useProgram(P.shade.p); g.uniform3fv(P.shade.u.uSun, SUN); g.uniform4fv(P.shade.u.uBox, bx); g.bindVertexArray(body.vao); for (const a of P3) { g.uniformMatrix4fv(P.shade.u.uB, false, a.all); g.drawElements(g.TRIANGLES, body.n, g.UNSIGNED_SHORT, 0); } g.bindFramebuffer(g.FRAMEBUFFER, null); g.bindTexture(g.TEXTURE_2D, mask); g.generateMipmap(g.TEXTURE_2D); }
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, mask); g.viewport(0, 0, W, H); g.disable(g.SCISSOR_TEST); g.clearDepth(1); g.clear(g.DEPTH_BUFFER_BIT); g.disable(g.DEPTH_TEST); g.disable(g.BLEND);
    const bake = P3 && baton(P3), world = (top) => { const u = P.world.u; g.useProgram(P.world.p); g.bindVertexArray(empty); g.uniform1i(u.uMask, 0); g.uniform1i(u.uPan, 1); g.uniform3fv(u.uSun, SUN); g.uniform1f(u.uTape, -S.mark); g.uniform4fv(u.uBox, P3 ? bx : [0, 0, 1, 1]); g.uniform1f(u.uHas, P3 && !top ? 1 : 0); g.uniform1i(u.uTop, top ? 1 : 0); g.uniform1f(u.uSpot, S.spot ? 1 : 0); g.uniform2f(u.uRes, W, H); g.uniform2f(u.uFeet, as ? as[0].x : 0, as ? as[1].x : 0);
      if (top) { g.uniform4f(u.uView, sx0, sy1 - sh_ / 2, strip.width * dpr / (X1 - X0), X0); } else { g.uniform3fv(u.uEye, C.e); g.uniform3fv(u.uR, C.r); g.uniform3fv(u.uU, C.u); g.uniform3fv(u.uF, C.f); g.uniform4f(u.uLens, C.fov * C.asp, C.fov, C.sx, C.sy); } g.drawArrays(g.TRIANGLES, 0, 3); };
    world(false);
    if (P3) { g.enable(g.DEPTH_TEST); g.enable(g.CULL_FACE); g.cullFace(g.BACK); const u = P.body.u; g.useProgram(P.body.p); g.uniformMatrix4fv(u.uVP, false, C.vp); g.uniform3fv(u.uSun, SUN); g.uniform3fv(u.uEye, C.e); g.uniform2f(u.uRes, W, H); g.bindVertexArray(body.vao); for (const a of P3) { g.uniformMatrix4fv(u.uB, false, a.all); g.uniform1f(u.uTeam, a.team); g.drawElements(g.TRIANGLES, body.n, g.UNSIGNED_SHORT, 0); }
      const v = P.baton.u; g.useProgram(P.baton.p); g.uniformMatrix4fv(v.uVP, false, C.vp); g.uniform3fv(v.uSun, SUN); g.uniform3fv(v.uEye, C.e); g.uniform3fv(v.uA, bake.a); g.uniform3fv(v.uB, bake.b); g.uniform1f(v.uRad, .019); g.uniform2f(v.uRes, W, H); g.bindVertexArray(empty); g.disable(g.CULL_FACE); g.drawArrays(g.TRIANGLES, 0, 24 * 6 * 6); g.disable(g.DEPTH_TEST); }
    // The strip along the bottom: the same track from straight above, 100 runs marked on it.
    g.enable(g.SCISSOR_TEST); g.scissor(0, 0, W, Math.ceil(sy1)); world(true); g.enable(g.BLEND); g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE); let n = 0; const put = (x, z, r, k, s) => { markData.set([x, z, r, k, s], n++ * 5); }, px = (X1 - X0) / strip.width, big = Math.max(1, px * (strip.width < 700 ? 15 : 26));
    if (!S.spot) dots.forEach((q, i) => put(q.x, q.z, q.r + (q.k ? hash(i) * 5 : 0), q.k, big)); S.reps.forEach((r, i) => put(r.miss ? 32 : r.x, .92 + (i % 2) * .16, 0, 2, big));
    g.bindBuffer(g.ARRAY_BUFFER, markBuf); g.bufferSubData(g.ARRAY_BUFFER, 0, markData); const m = P.marks.u; g.useProgram(P.marks.p); g.uniform4f(m.uView, sx0, sy1 - sh_ / 2, strip.width * dpr / (X1 - X0), X0); g.uniform2f(m.uRes, W, H); g.bindVertexArray(markVAO); g.drawArraysInstanced(g.TRIANGLES, 0, 6, n); g.disable(g.BLEND); g.disable(g.SCISSOR_TEST); }

  function baton([a, b]) { // carried in the giver's right fist, then pulled away by the taker's left hand
    const t = film.t, w = film.ok ? ease((t - film.touch) / Math.max(.05, film.full)) : 0, hand = (p, n) => { const s = n === 'R' ? 1 : -1, m = p.M[p.q.idx['hand' + n]], f = (v) => [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]); return { c: f([.022, .838, .440 * s]), k: f([.022, .738, .478 * s]) }; };
    const A = hand(a, 'R'), B = hand(b, 'L'), g_ = a.give, along = norm(sub(A.k, A.c)), cross_ = norm([.95, .30, 0]), dir = norm(along.map((x, i) => mix(cross_[i], x, g_))), lo = A.c.map((x, i) => x - dir[i] * .07), hi = A.c.map((x, i) => x + dir[i] * .22), db = norm(sub(B.c, B.k)), pull = w * w;
    return { a: lo.map((x, i) => mix(x, B.c[i] - dir[i] * .20, pull)), b: hi.map((x, i) => mix(x, B.c[i] + dir[i] * .09, pull)) }; }

  addEventListener('resize', wake); document.addEventListener('visibilitychange', wake); new ResizeObserver(wake).observe(canvas); return api;
}
