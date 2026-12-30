// Go Mark engine. No DOM, no dependencies: runs the same in the browser and in Node.
//
// Coordinates: x = 0 is the start of the 30 m takeover zone, x = 30 is its end.
// The tape sits at x = -d. Time starts when the incoming runner crosses the tape.
//   incoming  x_in(t)  = -d + v_in * t
//   outgoing  speeds up as v * (1 - exp(-s / tau)), s = t - delay, then levels off at v * (1 - lag)
// Lag is the calibrated part: in the exchange zone the outgoing runner is still about 13% short of a teammate arriving at full speed.
// The baton starts to change hands when the gap closes to the runners' combined reach,
// and the pass is legal only if it is finished before x = 30.

export const ZONE = 30;
export const FT = 0.3048;

// Every assumption in one place. Sources are in docs/method.md.
export const DEFAULTS = {
  lag: 0.13, lagSd: 0.03, // how far short of top speed the outgoing runner is in the zone. Fits 121 measured exchanges.
  speedSd: 0.010,     // run-to-run variation in each runner's speed (fraction)
  startSd: 0.07,      // run-to-run error in leaving on the tape (s)
  startBiasSd: 0.07,  // a pair's habit of leaving early or late (s). Together: 0.10 s, as measured over 220 starts.
  reach: 1.3,         // gap covered by two outstretched arms (m)
  reachSd: 0.2,
  passTime: 0.30,     // from first reach to a secure baton (s)
  passSd: 0.05,
  scaleSd: 0.35,      // how much steadier or wilder one pair is than another (log scale)
  timing: { video: 0.03, watch: 0.10 }, // error in each entered time (s)
  seeSd: 1.0,         // error in the coach's eye for where the baton changed (m)
};

// ---------- deterministic randomness, so the same inputs always give the same answer ----------
function invNorm(p) { // Acklam's approximation, |error| < 1.2e-9 relative
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239],
    b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
    c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
    d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 0.97575) return -invNorm(1 - p);
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
// Latin hypercube sample mapped to normals: every column is spread evenly, so small samples have no lucky streaks.
export function normals(N, D, seed = 1) {
  let s = seed * 2654435761 >>> 0; const rnd = () => { s = s + 0x6D2B79F5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  return Array.from({ length: D }, () => {
    const z = Float64Array.from({ length: N }, (_, i) => invNorm((i + 0.02 + 0.96 * rnd()) / N));
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = z[i]; z[i] = z[j]; z[j] = t; }
    return z;
  });
}

// ---------- the physics of one handoff ----------
const knee = (tau, lag) => -tau * Math.log(lag); // when the runner levels off
export const outPos = (s, v, tau, lag) => { if (s <= 0) return 0; const k = knee(tau, lag), u = s < k ? s : k, x = v * (u - tau * (1 - Math.exp(-u / tau))); return s < k ? x : x + v * (1 - lag) * (s - k); };
export const outVel = (s, v, tau, lag) => (s <= 0 ? 0 : v * (1 - Math.max(lag, Math.exp(-s / tau))));

// The acceleration that makes a runner cover the first 26 m in the entered time b. A very quick start means less lag, never a superhuman push.
const QUICKEST = 0.30;
export function solveRun(b, v, lag, dist = 26) {
  if (outPos(b, v, QUICKEST, lag) < dist) { let lo = 0.004, hi = lag; if (outPos(b, v, QUICKEST, lo) < dist) return { tau: QUICKEST, lag: lo }; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (outPos(b, v, QUICKEST, m) > dist) lo = m; else hi = m; } return { tau: QUICKEST, lag: lo }; }
  let lo = QUICKEST, hi = 6; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (outPos(b, v, m, lag) > dist) lo = m; else hi = m; }
  return { tau: (lo + hi) / 2, lag };
}

// Returns {t, x}: when and where the pass is finished, or null if the baton never arrives.
// The gap function is concave, so Newton from the left walks up to the first root and never jumps it.
export function handoff(d, vin, v, tau, lag, delay, reach, pass) {
  let t = delay > 0 ? delay : 0;
  const gap = (u) => -d + vin * u + reach - outPos(u - delay, v, tau, lag);
  if (gap(t) >= 0) t = Math.max(0, (d - reach) / vin); // ran up on a teammate who has barely moved
  else {
    let ok = false;
    for (let i = 0; i < 40; i++) {
      const g = gap(t); if (g > -1e-6) { ok = true; break; }
      const slope = vin - outVel(t - delay, v, tau, lag);
      if (slope <= 1e-4) return null;
      t -= g / slope;
      if (t > 30) return null;
    }
    if (!ok) return null;
  }
  const tc = t + pass;
  return { t: tc, x: outPos(tc - delay, v, tau, lag), touch: t };
}

// Time for the baton to travel from 25 m before the zone to 45 m after its start.
const BEFORE = 25, AFTER = 45;
function batonTime(d, vin, v, tau, lag, delay) {
  let s = AFTER / v + tau + 1; // outPos inverts quickly by Newton
  for (let i = 0; i < 6; i++) s -= (outPos(s, v, tau, lag) - AFTER) / outVel(s, v, tau, lag);
  return (BEFORE - d) / vin + delay + s;
}

const eye = (n) => Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => +(i === j)));
function chol(A) { const n = A.length, L = Array.from({ length: n }, () => new Float64Array(n)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(1e-9, s)) : s / L[j][j]; } return L; }

// ---------- one pair of runners ----------
// incoming: {fly}  outgoing: {fly, start}   fly = last 25 m of a full run, start = first 26 m from standing
export function makePair(incoming, outgoing, { timing = 'watch', reps = [], N = 3000, cfg = DEFAULTS } = {}) {
  const h = cfg.timing[timing] ?? timing, K = 6; // unknowns: two top speeds, the start, the pair's habit, the pair's steadiness, the lag
  const unpack = (z) => { const v = 25 / Math.max(1.5, outgoing.fly + h * z[1]);
    return { vin: 25 / Math.max(1.5, incoming.fly + h * z[0]), v, ...solveRun(outgoing.start + h * z[2], v, Math.min(0.3, Math.max(0.03, cfg.lag + cfg.lagSd * z[5]))), bias: cfg.startBiasSd * z[3], sc: Math.exp(cfg.scaleSd * z[4]) }; };
  const once = (p, d, a, b, c, e, f) => handoff(d, p.vin * (1 + cfg.speedSd * p.sc * a), p.v * (1 + cfg.speedSd * p.sc * b), p.tau, p.lag,
    p.bias + cfg.startSd * p.sc * c, cfg.reach + cfg.reachSd * e, Math.max(0.05, cfg.passTime + cfg.passSd * f));
  // How well does one possible pair explain what the coach saw in practice?
  const J = 16, Q = normals(J, 5, 9);
  const logLike = (p) => { let L = 0;
    for (const r of reps) { let s = 0;
      for (let j = 0; j < J; j++) { const o = once(p, r.d, Q[0][j], Q[1][j], Q[2][j], Q[3][j], Q[4][j]);
        if (r.miss) s += !o || o.x > ZONE ? 1 : 0; else if (o) { const z = (r.x - o.x) / cfg.seeSd; s += Math.exp(-0.5 * z * z) / (cfg.seeSd * 2.5066); } }
      L += Math.log(s / J + 1e-6); } // small floor: one odd rep can't rule everything out
    return L; };
  // Start from what the stopwatch says, then let practice in a bit at a time, moving the sample toward the pairs that fit.
  let mu = new Float64Array(K), C = eye(K), beta = reps.length ? 0 : 1, pairs, w, ess = N, strain = 0;
  for (let stage = 0; stage < 12; stage++) {
    const last = beta === 1, n = last ? N : 500, X = normals(n, K, 3 + stage), z = Array.from({ length: n }, (_, i) => { const o = new Float64Array(K); for (let a = 0; a < K; a++) { o[a] = mu[a]; for (let b = 0; b <= a; b++) o[a] += C[a][b] * X[b][i]; } return o; });
    pairs = z.map(unpack); if (!reps.length) { w = new Float64Array(n).fill(1 / n); break; }
    const LL = pairs.map(logLike), base = z.map((q, i) => { let s = 0; for (let a = 0; a < K; a++) s += 0.5 * (X[a][i] ** 2 - q[a] ** 2); return s; });
    const weigh = (b) => { const l = LL.map((x, i) => b * x + base[i]), m = Math.max(...l), e = Float64Array.from(l, (x) => Math.exp(x - m)), S = e.reduce((a, x) => a + x, 0); let sq = 0; for (let i = 0; i < n; i++) { e[i] /= S; sq += e[i] ** 2; } return { e, ess: 1 / sq }; };
    if (last) { ({ e: w, ess } = weigh(1)); for (let a = 0; a < 3; a++) strain = Math.max(strain, Math.abs(z.reduce((s, q, i) => s + w[i] * q[a], 0))); break; }
    let lo = beta, hi = 1; if (weigh(1).ess >= n * 0.25) lo = 1; else for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (weigh(m).ess >= n * 0.25) lo = m; else hi = m; }
    beta = stage > 9 ? 1 : lo; const e = weigh(beta).e;
    mu = new Float64Array(K); z.forEach((q, i) => { for (let a = 0; a < K; a++) mu[a] += e[i] * q[a]; });
    const S = eye(K); for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) { let c = 0; for (let i = 0; i < n; i++) c += e[i] * (z[i][a] - mu[a]) * (z[i][b] - mu[b]); S[a][b] = 1.6 * c + (a === b ? 0.004 : 0); }
    C = chol(S);
  }
  const Z = normals(N, 5, 77);

  // For each simulated race there is one farthest tape that still works: past it, the outgoing runner is gone.
  // Finding that tape by bisection gives the whole miss curve exactly, with no grid of marks to test.
  const run = Array.from({ length: N }, (_, i) => ({
    vin: pairs[i].vin * (1 + cfg.speedSd * pairs[i].sc * Z[0][i]), v: pairs[i].v * (1 + cfg.speedSd * pairs[i].sc * Z[1][i]), tau: pairs[i].tau, lag: pairs[i].lag,
    delay: pairs[i].bias + cfg.startSd * pairs[i].sc * Z[2][i], reach: cfg.reach + cfg.reachSd * Z[3][i], pass: Math.max(0.05, cfg.passTime + cfg.passSd * Z[4][i]), w: w[i], far: 0,
  }));
  let slope = 0, base = 0;
  for (const r of run) {
    let lo = 0, hi = MAX_MARK;
    if (!good(r, 0)) r.far = -1; else if (good(r, hi)) r.far = hi;
    else { for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (good(r, m)) lo = m; else hi = m; } r.far = lo; }
    slope += r.w / r.vin; base += r.w * batonTime(0, r.vin, r.v, r.tau, r.lag, r.delay);
  }
  run.sort((p, q) => p.far - q.far);
  const far = new Float64Array(N), cum = new Float64Array(N + 1);
  run.forEach((r, i) => { far[i] = r.far; cum[i + 1] = cum[i] + r.w; });
  const miss = (d) => { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (far[m] < d) lo = m + 1; else hi = m; } return Math.min(1, cum[lo]); };
  // 100 races spread evenly through that ranking, so the number of misses on screen is the stated chance.
  const hundred = []; for (let k = 0, i = 0; k < 100; k++) { while (i < N - 1 && cum[i + 1] < (k + 0.5) / 100) i++; hundred.push(run[i]); }
  const mean = (k) => pairs.reduce((s, p, i) => s + p[k] * w[i], 0);
  return { miss, time: (d) => base - d * slope, perMetre: slope, hundred, ess, strain, // strain > 1.5: practice disagrees with the entered times, so re-time them
   
    typical: { vin: mean('vin'), v: mean('v'), tau: mean('tau'), lag: mean('lag'), bias: mean('bias'), scale: mean('sc') } };
}
export const MAX_MARK = 16;
export const raceAt = (r, d) => handoff(d, r.vin, r.v, r.tau, r.lag, r.delay, r.reach, r.pass);
const good = (r, d) => { const o = raceAt(r, d); return !!o && o.x <= ZONE; };

// ---------- the whole relay ----------
// Fastest set of marks whose chance of getting every baton through is at least `goal`.
// Risk is spent where it buys the most time: at the optimum every handoff pays the same price in seconds per unit of risk.
const STEP = 0.0254; // one inch
export function planRelay(pairs, goal) {
  const n = Math.floor(MAX_MARK / STEP), M = pairs.map((p) => Float64Array.from({ length: n + 1 }, (_, k) => p.miss(k * STEP)));
  const pick = (price) => pairs.map((p, i) => {
    let best = 0, bv = Infinity;
    for (let k = 0; k <= n; k++) { const c = -k * STEP * p.perMetre - price * Math.log(Math.max(1e-12, 1 - M[i][k])); if (c < bv - 1e-12) { bv = c; best = k; } }
    return best;
  });
  const chance = (ks) => ks.reduce((a, k, i) => a * (1 - M[i][k]), 1);
  let lo = 1e-5, hi = 1e5;
  for (let i = 0; i < 50; i++) { const m = Math.sqrt(lo * hi); if (chance(pick(m)) >= goal) hi = m; else lo = m; }
  const ks = pick(hi), marks = ks.map((k) => k * STEP);
  return { marks, miss: ks.map((k, i) => M[i][k]), chance: chance(ks), time: pairs.reduce((a, p, i) => a + p.time(marks[i]), 0), reachable: chance(ks) >= goal - 1e-9 };
}

// The coaches' formula (Tom Ecker): mark in feet = 75 (B - A) / A, B = outgoing 26 m, A = incoming 25 m.
export const ecker = (incoming, outgoing) => 75 * (outgoing.start - incoming.fly) / incoming.fly * FT;
