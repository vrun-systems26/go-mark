// Does Go Mark help? Made-up pairs with known true abilities; the tool only sees imperfect times and what a coach would see in practice.
//   node pipeline/study.mjs            runs every world in parallel and writes data/study.json
import { fork } from 'node:child_process'; import { writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { makePair, handoff, solveRun, outPos, ecker, ZONE, MAX_MARK } from '../js/engine.js';
const PAIRS = 160, WORLDS = { matched: {}, 'sloppier starts': { startSd: .10 }, 'slower receivers': { lag: .18 }, 'faster receivers': { lag: .08 } }, TIMINGS = ['video', 'watch'], GOAL = 0.0135, STEPS = [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5]; // one handoff's share of a 96% relay
function run([world, timing, part, parts]) {
  const W = { lag: .13, lagSd: .03, startSd: .07, startBiasSd: .07, speedSd: .01, ...WORLDS[world] }; let s = 1000 + part * 77 + 13 * Object.keys(WORLDS).indexOf(world); const u = () => ((s = (s * 48271) % 2147483647) / 2147483647), n = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()), out = [];
  for (let i = part; i < PAIRS; i += parts) {
    const fast = 7.8 + 2 * u(), vin = fast * (1 + .02 * n()), v = fast * (1 + .02 * n()), lag = Math.max(.03, W.lag + W.lagSd * n()), tau = .35 + .35 * u(), bias = W.startBiasSd * n(), sc = Math.exp(.35 * n()); let b = 2; while (outPos(b, v, tau, lag) < 26) b += .002;
    const go = (d) => handoff(d, vin * (1 + W.speedSd * sc * n()), v * (1 + W.speedSd * sc * n()), tau, lag, bias + W.startSd * sc * n(), 1.3 + .2 * n(), Math.max(.05, .3 + .05 * n())), err = { video: .03, watch: .10 }[timing];
    const a = { fly: 25 / vin + err * n() }, o = { fly: 25 / v + err * n(), start: b + err * n() }, truth = (d) => { let m = 0; for (let k = 0; k < 4000; k++) { const h = go(d); if (!h || h.x > ZONE) m++; } return m / 4000; };
    const best = (p) => { let lo = 0, hi = MAX_MARK; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (p.miss(m) <= GOAL) lo = m; else hi = m; } return lo; }, reps = [], r = { vin, formula: ecker(a, o) }; r.formulaMiss = truth(r.formula); r.go = {}; r.back = STEPS.map((k) => { const d = Math.max(0, r.formula - k); return { d, miss: truth(d) }; });
    for (let k = 0; k <= 8; k++) { if ([0, 2, 4, 8].includes(k)) { const p = makePair(a, o, { timing, reps, N: 1500 }), d = best(p); r.go[k] = { d, miss: truth(d), said: p.miss(d) }; r.now = d; } if (k < 8) { const h = go(r.now); reps.push(!h || h.x > ZONE ? { d: r.now, miss: true } : { d: r.now, x: Math.min(ZONE, Math.max(0, h.x + 1.0 * n())) }); } }
    let lo = 0, hi = MAX_MARK; for (let k = 0; k < 11; k++) { const m = (lo + hi) / 2; if (truth(m) <= GOAL) lo = m; else hi = m; } r.ideal = lo; out.push(r);
  } return out;
}
if (process.send) process.on('message', (m) => { process.send(run(m)); process.exit(); });
else {
  const jobs = []; for (const w of Object.keys(WORLDS)) for (const t of TIMINGS) for (let p = 0; p < 2; p++) jobs.push([w, t, p, 2]); const got = {}; let next = 0; const me = fileURLToPath(import.meta.url);
  await Promise.all(Array.from({ length: 6 }, async () => { while (next < jobs.length) { const j = jobs[next++]; const r = await new Promise((ok, no) => { const c = fork(me); c.once('message', ok); c.once('error', no); c.send(j); }); (got[j[0] + '|' + j[1]] ??= []).push(...r); } }));
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], sum = {};
  for (const [k, R] of Object.entries(got).sort()) { const f = { pairs: R.length, formula: { miss: mean(R.map((r) => r.formulaMiss)), lost: mean(R.map((r) => (r.ideal - r.formula) / r.vin)) }, go: {} };
    for (const n of [0, 2, 4, 8]) f.go[n] = { miss: mean(R.map((r) => r.go[n].miss)), said: mean(R.map((r) => r.go[n].said)), lost: mean(R.map((r) => (r.ideal - r.go[n].d) / r.vin)), off: med(R.map((r) => Math.abs(r.go[n].d - r.ideal))) }; sum[k] = f;
    // The fair rival: the formula with one fixed safety margin for everybody, chosen with hindsight so it misses exactly as often as Go Mark.
    f.margin = {}; for (const n of [0, 4, 8]) { const want = f.go[n].miss, ms = STEPS.map((_, j) => mean(R.map((r) => r.back[j].miss))), ls = STEPS.map((_, j) => mean(R.map((r) => (r.ideal - r.back[j].d) / r.vin))); let j = ms.findIndex((m) => m <= want); if (j < 1) { f.margin[n] = null; continue; } const u = (ms[j - 1] - want) / (ms[j - 1] - ms[j]), lost = ls[j - 1] + u * (ls[j] - ls[j - 1]); f.margin[n] = { metres: STEPS[j - 1] + u * (STEPS[j] - STEPS[j - 1]), lost, saved: lost - f.go[n].lost }; }
    console.log(k.padEnd(26), `formula miss ${(100 * f.formula.miss).toFixed(1)}%`, ...[0, 2, 4, 8].map((n) => `| ${n} runs: miss ${(100 * f.go[n].miss).toFixed(1)}% (said ${(100 * f.go[n].said).toFixed(1)}), ${f.go[n].lost.toFixed(2)} s from ideal, off ${f.go[n].off.toFixed(1)} m`), '|| fixed margin, same safety:', ...[0, 4, 8].map((n) => f.margin[n] ? `${n} runs: -${f.margin[n].metres.toFixed(1)} m, Go Mark ${f.margin[n].saved.toFixed(3)} s faster per handoff;` : `${n}: none`)); }
  writeFileSync('data/study.json', JSON.stringify(sum, null, 1));
}
