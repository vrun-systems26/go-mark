// Does the handoff model behave like real handoffs?  node pipeline/calibrate.mjs
// Compares it with 121 measured exchange positions and 220 takeoff errors (Sohet 2026, CC BY 4.0, read off the published charts).
import { readFileSync, writeFileSync } from 'node:fs'; import { handoff, normals, DEFAULTS as D, ZONE } from '../js/engine.js';
const J = JSON.parse(readFileSync('data/belgian_u20_digitised.json')), N = 6000, Z = normals(N, 6, 5), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); }, out = {};
const starts = J.offsets.map((o) => o[0]); out.startError = { measured: sd(starts), model: Math.hypot(D.startSd, D.startBiasSd), n: starts.length };
for (const [k, name, v, tau] of [['M', 'men', 10.0, 1.08], ['W', 'women', 8.9, 1.04]]) {
  const P = J.positions[k], xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), mx = mean(xs), my = mean(ys), slope = -mean(P.map(([x, y]) => (x - mx) * (y - my))) / sd(xs) ** 2;
  const run = (d, i) => handoff(d, v * (1 + D.speedSd * Z[0][i]), v * (1 + D.speedSd * Z[1][i]), tau, D.lag, Math.hypot(D.startSd, D.startBiasSd) * Z[2][i], D.reach + D.reachSd * Z[3][i], D.passTime + D.passSd * Z[4][i]);
  let best; for (let d = 4; d < 16; d += .1) { const g = []; for (let i = 0; i < N; i += 6) { const h = run(d, i); if (h && h.x <= ZONE) g.push(h.x); } if (g.length > 50 && (!best || Math.abs(mean(g) - mx) < Math.abs(best.m - mx))) best = { d, m: mean(g) }; }
  const g = []; for (let i = 0; i < N; i++) { const h = run(best.d, i); if (h && h.x <= ZONE) g.push(h.x); } const at = (d) => handoff(d, v, v, tau, D.lag, 0, D.reach, D.passTime), a = at(best.d), b = at(best.d + .1);
  out[name] = { n: P.length, where: { measured: mx, model: mean(g) }, spread: { measured: sd(xs), model: sd(g) }, secondsPerMetreLater: { measured: slope, model: (.1 / v) / (b.x - a.x) } };
}
console.log(JSON.stringify(out, (k, x) => (typeof x === 'number' ? +x.toFixed(4) : x), 1)); writeFileSync('data/calibration.json', JSON.stringify(out, null, 1));
