import test from 'node:test'; import assert from 'node:assert/strict';
import { handoff, solveRun, outPos, makePair, planRelay, raceAt, normals, ecker, ZONE, MAX_MARK, FT } from '../js/engine.js';
let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), U = (a, b) => a + (b - a) * rnd();
const team = () => ({ fly: U(2.3, 3.4), start: 0 }), withStart = (r, tau, lag = .13) => { const v = 25 / r.fly; let t = 1; while (outPos(t, v, tau, lag) < 26) t += 1e-3; return { ...r, start: t }; };
// Independent check: walk both runners forward 0.2 ms at a time, straight from the equations of motion.
function walk(d, vin, v, tau, lag, delay, reach, pass) {
  let t = Math.min(0, delay), a = -d + vin * t, x = 0, u = 0, touch = null; const h = 2e-4;
  while (t < 14) { if (touch === null && a + reach >= x) touch = t; if (touch !== null && t >= touch + pass) return { t, x };
    a += vin * h; if (t >= delay) { u = Math.min(v * (1 - lag), u + (v - u) / tau * h); x += u * h; } t += h; } return null; }
test('solver agrees with a step-by-step simulation on 300 random handoffs', () => {
  let never = 0;
  for (let i = 0; i < 300; i++) { const p = [U(1.3, 14), U(7, 11.5), U(7, 11.5), U(.3, 1.3), U(.05, .25), U(-.1, .25), U(.6, 1.3), U(.1, .5)], a = handoff(...p), b = walk(...p);
    if (!a) { never++; assert.ok(!b || b.t > 9, `solver said never, walk said ${b?.t} for ${p}`); continue; }
    if (!b) { assert.ok(a.t > 12, `walk never, solver ${a.t}`); continue; }
    if (a.t < 8) assert.ok(Math.abs(a.x - b.x) < .12, `${a.x} vs ${b.x} for ${p}`); }
  assert.ok(never > 5 && never < 250, `mix of outcomes: ${never}`);
});
test('acceleration fit reproduces the entered 26 m time', () => { for (let i = 0; i < 200; i++) { const v = U(7, 11.5), b = 26 / v + U(.32, 1.4), r = solveRun(b, v, U(.05, .2)); assert.ok(Math.abs(outPos(b, v, r.tau, r.lag) - 26) < 1e-6 && r.tau >= .3); } });
test('moving the tape back always hands off later, and is never safer', () => {
  for (let i = 0; i < 12; i++) { const p = makePair(team(), withStart(team(), U(.35, .9)), { N: 600 }); let m = -1, f = 1;
    for (let d = 0; d <= MAX_MARK; d += .2) { const q = p.miss(d); assert.ok(q >= m - 1e-12); m = q; assert.ok(p.time(d) < f + 1e9); f = p.time(d); } assert.ok(p.time(3) > p.time(4)); }
});
test('the 100 runs on screen miss as often as the stated chance', () => {
  for (let i = 0; i < 20; i++) { const p = makePair(team(), withStart(team(), U(.35, .9)), { N: 1000 });
    for (const d of [2, 4, 5, 6, 8]) { const n = p.hundred.filter((r) => { const o = raceAt(r, d); return !o || o.x > ZONE; }).length; assert.ok(Math.abs(n - 100 * p.miss(d)) <= 1.01, `${n} vs ${100 * p.miss(d)}`); } }
});
test('the relay plan meets its goal and no simple swap of inches is faster', () => {
  for (let i = 0; i < 8; i++) { const R = [team(), team(), team(), team()].map((r) => withStart(r, U(.4, .8))), P = [0, 1, 2].map((k) => makePair(R[k], R[k + 1], { N: 800 }));
    for (const g of [.99, .96, .88]) { const r = planRelay(P, g); if (!r.reachable) continue; assert.ok(r.chance >= g - 1e-9);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) for (const [x, y] of [[4, 2], [6, 3], [12, 6], [3, 0]]) {
        const m = [...r.marks]; m[a] += x * .0254; m[b] = Math.max(0, m[b] - y * .0254); const c = P.reduce((s, p, k) => s * (1 - p.miss(m[k])), 1), t = P.reduce((s, p, k) => s + p.time(m[k]), 0);
        assert.ok(!(c >= r.chance + 1e-9 && t < r.time - 1e-9), 'found a mark set both safer and faster'); } } }
});
test('practice pulls the estimate the right way and narrows it', () => {
  const a = { fly: 2.7 }, b = withStart({ fly: 2.65 }, .55), p0 = makePair(a, b), d = 6;
  const early = makePair(a, b, { reps: Array(4).fill({ d, x: 2.2 }) }), late = makePair(a, b, { reps: Array(4).fill({ d, miss: true }) });
  assert.ok(early.miss(7) < p0.miss(7)); assert.ok(late.miss(5) > p0.miss(5));
  for (const [x, need] of [[1, 300], [3, 300], [6, 300], [14, 8]]) { const q = makePair(a, b, { reps: Array(4).fill({ d: x === 14 ? 2 : 4, x: x === 14 ? 27 : x }) }); assert.ok(q.ess > need, `seen at ${x}: effective sample ${q.ess}`); if (x === 14) assert.ok(q.strain > 1.5, `strain ${q.strain}`); if (x === 1) assert.ok(q.strain < 1.5); }
});
test('same inputs, same answer', () => { const a = { fly: 2.7 }, b = { fly: 2.6, start: 3.6 }; assert.equal(makePair(a, b).miss(5), makePair(a, b).miss(5)); });
test('low-discrepancy normals are normal', () => { for (const z of normals(4000, 11)) { const m = z.reduce((a, b) => a + b) / 4000, s = Math.sqrt(z.reduce((a, b) => a + b * b, 0) / 4000); assert.ok(Math.abs(m) < .02 && Math.abs(s - 1) < .02); } });
test("Ecker's formula, worked by hand", () => assert.ok(Math.abs(ecker({ fly: 2.5 }, { start: 3.0 }) / FT - 15) < 1e-9));
test('nonsense inputs never crash or return NaN', () => { for (const [f, g, s] of [[1, 1, 1], [9, 2, 2], [2.5, 2.5, 2.4], [2.2, 4, 9]]) { const p = makePair({ fly: f }, { fly: g, start: s }, { N: 200 }), r = planRelay([p, p, p], .96); assert.ok(Number.isFinite(r.time) && r.marks.every(Number.isFinite)); } });
