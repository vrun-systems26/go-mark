import { makePair, planRelay, raceAt, ecker, ZONE, FT, MAX_MARK } from './engine.js';
import { createScene } from './scene.js';
import { sheets } from './sheets.js';

const $ = (s) => document.querySelector(s), KEY = 'go-mark-1';
// A made-up team, so the page does something before you type. Replaced as soon as you enter your own.
const SAMPLE = { sample: true, unit: 'ft', timing: 'video', risk: 1, runners: [
  { name: 'Runner 1', start: 3.70, fly: 2.70, shoe: 11.5 }, { name: 'Runner 2', start: 3.66, fly: 2.66, shoe: 11.5 },
  { name: 'Runner 3', start: 3.70, fly: 2.72, shoe: 11 }, { name: 'Runner 4', start: 3.58, fly: 2.60, shoe: 12 } ], reps: [[], [], []] };
export const RISKS = [{ name: 'Just get it round', goal: 0.99 }, { name: 'Race day', goal: 0.96 }, { name: 'Nothing to lose', goal: 0.88 }];
export const S = Object.assign(structuredClone(SAMPLE), load());
export const view = { leg: 0, custom: [null, null, null], pairs: [], plans: [], spot: false };
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window: works, just isn't remembered */ } }
export const blank = () => { Object.assign(S, structuredClone(SAMPLE)); view.custom = [null, null, null]; try { localStorage.removeItem(KEY); } catch {} };

// ---------- words for distances ----------
export function length(m) { if (S.unit === 'm') return `${m.toFixed(2)} m`; const inch = Math.round(m / 0.0254), f = Math.floor(inch / 12), i = inch % 12; return i ? `${f} ft ${i} in` : `${f} ft`; }
export const shoes = (m, k) => { const n = Math.round(m / (S.runners[k].shoe * 0.0254) * 2) / 2, w = Math.floor(n); return `${n % 1 ? (w ? w + '½' : '½') : w} shoe${n > 1 ? 's' : ''}`; };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const legName = (i) => ['First', 'Second', 'Third'][i] + ' handoff';
export const nameOf = (i) => S.runners[i].name || `Runner ${i + 1}`;
export const mark = (i) => view.custom[i] ?? view.plans[S.risk].marks[i];

export function valid(i) { // null when a pair can be worked out, otherwise what is wrong
  const a = S.runners[i], b = S.runners[i + 1], ok = (x, lo, hi) => x >= lo && x <= hi;
  if (!ok(a.fly, 2, 4.5) || !ok(b.fly, 2, 4.5)) return 'The last 25 m should take between 2 and 4.5 seconds.';
  if (!ok(b.start, 2.8, 6)) return 'The first 26 m should take between 2.8 and 6 seconds.';
  if (b.start < b.fly * 26 / 25 + 0.31) return `${nameOf(i + 1)}'s first 26 m looks too fast next to their last 25 m. Check both times.`;
  return null;
}
const cache = [];
export function solve() {
  for (let i = 0; i < 3; i++) {
    const k = JSON.stringify([S.runners[i].fly, S.runners[i + 1].fly, S.runners[i + 1].start, S.timing, S.reps[i]]);
    if (cache[i]?.k !== k && !valid(i)) cache[i] = { k, p: makePair(S.runners[i], S.runners[i + 1], { timing: S.timing, reps: S.reps[i] }) };
    if (cache[i]) view.pairs[i] = cache[i].p;
  }
  view.plans = RISKS.map((r) => planRelay(view.pairs, r.goal)); save(); draw();
}

// ---------- screen ----------
const scene = createScene($('#scene'), $('#lanebox'), {
  onTape: (d, done) => { view.custom[view.leg] = Math.min(12, Math.max(0, d)); draw(!done); if (done) scene.play(); },
  onSpot: (x) => { S.reps[view.leg].push({ d: +mark(view.leg).toFixed(3), x: +x.toFixed(2) }); view.spot = false; keep(); open('log'); },
});
// After practice the best mark moves, so drop any hand-placed tape and show the new answer.
export function keep() { view.custom[view.leg] = null; solve(); }
$('#legs').innerHTML = [0, 1, 2].map((i) => `<button data-leg="${i}"></button>`).join('');
$('#risk').insertAdjacentHTML('beforeend', RISKS.map((r, i) => `<label><input type="radio" name="risk" value="${i}"><span>${r.name}</span></label>`).join('') + '<p id="cost"></p>');

export function draw(dragging) {
  const i = view.leg, d = mark(i), p = view.pairs[i], best = view.plans[S.risk].marks[i], off = d - best, moved = view.custom[i] != null && Math.abs(off) > 0.02, made = p.hundred.filter((r) => { const o = raceAt(r, d); return o && o.x <= ZONE; }).length;
  $('#who').textContent = `${legName(i)}: ${nameOf(i)} to ${nameOf(i + 1)}`;
  $('#dist').textContent = length(d);
  $('#how').textContent = `Put the tape this far back from the start of the zone. That's ${shoes(d, i + 1)} of ${nameOf(i + 1)}'s, heel to toe.`;
  if (view.spot) $('#how').textContent = 'Tap the lane where the baton changed hands.';
  const gain = Math.abs(off * p.perMetre).toFixed(2);
  $('#odds').innerHTML = `The baton gets there <b>${made} times in 100</b>` + (moved ? `. That's ${length(Math.abs(off))} ${off > 0 ? `too far back: ${gain} s faster, but riskier` : `closer than it needs to be: ${gain} s slower`}.` : '.');
  $('#odds').className = made < 90 ? 'bad' : ''; $('#reset').hidden = !moved; $('#enter').hidden = !S.sample || moved || view.spot; $('#odds').hidden = view.spot; $('#dist').hidden = view.spot;
  document.querySelectorAll('#legs button').forEach((b, k) => { b.setAttribute('aria-pressed', k === i); b.innerHTML = `<span class="wide">${esc(nameOf(k))} to ${esc(nameOf(k + 1))}</span><span class="slim">${legName(k)}</span><b>${length(mark(k))}</b>`; });
  const chance = [0, 1, 2].reduce((a, k) => a * (1 - view.pairs[k].miss(mark(k))), 1), time = (m) => view.pairs.reduce((a, q, k) => a + q.time(m(k)), 0), slow = time(mark) - view.plans[2].time;
  $('#cost').innerHTML = `All three work <b>${Math.round(chance * 100)} times in 100</b>` + (slow > 0.005 ? `, ${slow.toFixed(2)} s slower than all out.` : '.');
  document.querySelectorAll('#risk input').forEach((e, k) => { e.checked = k === S.risk; });
  const s = $('#slide'); s.value = d; s.setAttribute('aria-valuetext', `${length(d)} back, ${made} in 100 get there`);
  document.body.classList.toggle('spot', view.spot);
  scene.set({ mark: d, best, spot: view.spot, runs: p.hundred, reps: S.reps[i], dragging: !!dragging });
}

export function open(name) { const c = sheets[name]; view.sheet = name; $('#sheettitle').textContent = c.title; $('#sheet').className = name; $('#body').innerHTML = c.html(); c.wire?.($('#body')); if ($('#sheet').hidden) { $('#sheet').hidden = $('#veil').hidden = false; view.back = document.activeElement; $('#close').focus({ preventScroll: true }); } }
export function close() { if ($('#sheet').hidden) return; $('#sheet').hidden = $('#veil').hidden = true; view.sheet = null; view.back?.focus?.({ preventScroll: true }); }
export function aim() { view.spot = true; close(); draw(); }

$('#legs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; view.leg = +b.dataset.leg; view.spot = false; draw(); scene.play(); };
$('#risk').onchange = (e) => { S.risk = +e.target.value; view.custom = [null, null, null]; save(); draw(); scene.play(); };
$('#tools').onclick = (e) => { const b = e.target.closest('button'); if (b) open(b.dataset.sheet); };
$('#enter').onclick = () => open('times');
$('#reset').onclick = () => { view.custom[view.leg] = null; draw(); scene.play(); $('#slide').focus(); };
$('#slide').oninput = (e) => { view.custom[view.leg] = +e.target.value; draw(true); }; $('#slide').onchange = () => { draw(); scene.play(); };
$('#close').onclick = close; $('#veil').onclick = close;
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (view.spot) { view.spot = false; draw(); } else close(); }
  if (e.key === 'Tab' && view.sheet) { const f = [...$('#sheet').querySelectorAll('button,input,select,a[href],summary')].filter((x) => x.offsetParent && !x.disabled), a = document.activeElement; if (e.shiftKey ? a === f[0] : a === f.at(-1)) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0]).focus(); } } });
solve(); scene.play();
if (/[?&]test\b/.test(location.search)) window.gm = { S, view, scene, solve, draw, mark };
