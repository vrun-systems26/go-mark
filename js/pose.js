// Sprint kinematics. Joint angles through one stride (0 = right foot lands), in degrees, from typical maximum-speed sprint curves.
// Bones rotate about their own rest position, so a skinning matrix is parent * T(joint) * R * T(-joint).
const KEY = [0, .11, .22, .30, .45, .60, .72, .85, .95], THIGH = [27, 3, -23, -21, 14, 56, 71, 50, 32], KNEE = [20, 36, 17, 52, 118, 116, 82, 38, 17], ANK = [2, -16, 24, 22, 8, 2, -4, -4, 0];
function curve(Y, p) { // periodic Catmull-Rom through uneven keys
  p -= Math.floor(p); const n = KEY.length; let i = n - 1; while (KEY[i] > p) i--; const k = (j) => KEY[(j % n + n) % n] + Math.floor(j / n), y = (j) => Y[(j % n + n) % n], h = k(i + 1) - k(i), u = (p - k(i)) / h;
  const m0 = (y(i + 1) - y(i - 1)) / (k(i + 1) - k(i - 1)) * h, m1 = (y(i + 2) - y(i)) / (k(i + 2) - k(i)) * h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y(i) + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * y(i + 1) + (u3 - u2) * m1; }
export const strideLength = (v) => 0.9 + 0.37 * v; // metres for two steps
const D = Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, sat = (x) => Math.min(1, Math.max(0, x)); export const ease = (x) => { x = sat(x); return x * x * (3 - 2 * x); };

// ---- small matrix kit, column-major ----
export const mul = (a, b, o = new Float32Array(16)) => { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
export const xf = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
function rot(x, y, z) { // Rz * Ry * Rx
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return Float32Array.of(cz * cy, sz * cy, -sy, 0, cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx, 0, cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx, 0, 0, 0, 0, 1); }
const about = (R, j) => { const m = Float32Array.from(R), q = xf(R, j); m[12] = j[0] - q[0]; m[13] = j[1] - q[1]; m[14] = j[2] - q[2]; return m; };

// a: {phase, run 0..1 (0 = waiting crouch), lean, look, give: arm reaching forward, take: arm reaching back, giveSide, takeSide, bob}
export function pose(bones, a) {
  const A = {}, w = a.run, set = (n, x, y, z) => { A[n] = [x * D, y * D, z * D]; }, idx = Object.fromEntries(bones.map((b, i) => [b.name, i])), wob = Math.sin(a.phase * 2 * Math.PI + .7);
  set('hips', 0, 9 * wob * w, -(a.lean * .55)); set('spine', 1.5 * wob * w, -8 * wob * w, -(a.lean * .30)); set('chest', 0, -11 * wob * w + a.look * 26, -(a.lean * .15)); set('neck', 0, a.look * 34 + 5 * wob * w, a.lean * .34); set('head', 0, a.look * 42 + 5 * wob * w, a.lean * .38);
  for (const [n, s, ph] of [['R', 1, 0], ['L', -1, .5]]) {
    const p = a.phase + ph, amp = mix(.72, 1, sat(a.speed / 9)), wait = s > 0 ? [-6, 34, 6] : [40, 46, 2]; // waiting: left foot forward, right foot back
    const th = mix(wait[0], curve(THIGH, p) * amp + a.lean * .25, w), kn = mix(wait[1], curve(KNEE, p) * mix(.8, 1, amp), w), an = mix(wait[2] - 6, curve(ANK, p), w);
    set('thigh' + n, 0, 0, th + a.lean * .55); set('shin' + n, 0, 0, -kn); set('foot' + n, 0, 0, -an); set('toe' + n, 0, 0, curve(ANK, p) > 10 ? curve(ANK, p) * w : 0);
    const sw = Math.cos((p + .5) * 2 * Math.PI + .25), back = sw < 0; let sh = mix(s > 0 ? 34 : -26, 4 + sw * (back ? 58 : 46), w), el = mix(62, 88 - sw * -12 + (back ? -8 : 16), w), ab = mix(10, 14, w), yaw = -10 * s;
    const g = a.giveSide === s ? a.give : 0, t = a.takeSide === s ? a.take : 0;
    sh = mix(mix(sh, 74 + a.lean, g), -76 + a.lean * .6, t); el = mix(mix(el, 10, g), 4, t); ab = mix(mix(ab, 15, g), 6, t); yaw = mix(yaw, 0, Math.max(g, t));
    set('arm' + n, ab * s, 0, sh); set('fore' + n, 8 * s, yaw, el); set('hand' + n, 0, t * 60 * s, mix(6, -14, t));
  }
  const M = []; for (const [i, b] of bones.entries()) { const L = about(rot(...(A[b.name] || [0, 0, 0])), b.at); M[i] = b.parent < 0 ? L : mul(M[b.parent], L); }
  // Stand on the ground: the lowest shoe point touches while a foot is down, and the body floats a little between steps.
  const low = (n) => { const c = bones[idx['foot' + n]].at, q = bones[idx['toe' + n]].at; return Math.min(xf(M[idx['foot' + n]], [c[0] - .045, .004, c[2]])[1], xf(M[idx['foot' + n]], [q[0], .002, q[2]])[1], xf(M[idx['toe' + n]], [q[0] + .075, .004, q[2]])[1]); };
  const f = (a.phase * 2) % 1, air = f > .44 ? Math.sin((f - .44) / .56 * Math.PI) * .045 * w * sat(a.speed / 7) : 0;
  return { M, y: -Math.min(low('L'), low('R')) + air, at: (n, p) => xf(M[idx[n]], p), idx };
}
