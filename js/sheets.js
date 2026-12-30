import { S, view, solve, save, open, close, aim, keep, blank, length, shoes, legName, nameOf, mark, valid, RISKS, esc } from './app.js';
import { ZONE, FT } from './engine.js';
import { why } from './why.js';

const FIELD = { start: 'first 26 m', fly: 'last 25 m' };

const times = {
  title: 'Runner times',
  html: () => `<p>${S.sample ? 'These are sample runners. Type over them with your own.' : 'Saved on this device only.'} Each runner needs two times from a full-speed run.</p>
  <table><thead><tr><th>Runner</th><th>First 26 m<small>from standing</small></th><th>Last 25 m<small>at full speed</small></th><th>Shoe<small>inches long</small></th></tr></thead><tbody>${S.runners.map((r, k) => `<tr>
    <td><input data-k="${k}" data-f="name" value="${esc(r.name)}" aria-label="Name of runner ${k + 1}" maxlength="16"></td>
    <td>${k ? num(k, 'start', r.start) : '<span class="none">not needed</span>'}</td><td>${num(k, 'fly', r.fly)}</td><td>${k ? `<input data-k="${k}" data-f="shoe" inputmode="decimal" value="${r.shoe}" aria-label="Shoe length of runner ${k + 1}, inches">` : '<span class="none">not needed</span>'}</td></tr>`).join('')}</tbody></table>
  <p id="oops" role="alert"></p>
  <fieldset><legend>How did you time them?</legend><label><input type="radio" name="timing" value="video" ${S.timing === 'video' ? 'checked' : ''}><span>Phone video</span></label><label><input type="radio" name="timing" value="watch" ${S.timing === 'watch' ? 'checked' : ''}><span>Stopwatch</span></label></fieldset>
  <fieldset><legend>Show distances in</legend><label><input type="radio" name="unit" value="ft" ${S.unit === 'ft' ? 'checked' : ''}><span>Feet</span></label><label><input type="radio" name="unit" value="m" ${S.unit === 'm' ? 'checked' : ''}><span>Meters</span></label></fieldset>
  <details><summary>How to get these times with one phone</summary><ol><li>Put a cone 26 m (85 ft 4 in) from the start line. Film from the side as the runner goes from a standing start. Time from their first move until their chest reaches the cone.</li><li>Put two cones 25 m (82 ft) apart at the end of an 80 to 100 m run. Time chest to chest between them.</li><li>Tap the camera button beside a box to time it from the video, frame by frame.</li></ol></details>
  <div id="timer" hidden></div><button class="text" id="clear">Start over with the sample team</button>`,
  wire(b) {
    const check = () => { const w = [0, 1, 2].map(valid).find(Boolean); b.querySelector('#oops').textContent = w || ''; return !w; };
    b.oninput = (e) => { const { k, f } = e.target.dataset; if (!f) return; const v = e.target.value.trim(); if (f !== 'name' && !(parseFloat(v.replace(',', '.')) > 0)) { e.target.setAttribute('aria-invalid', 'true'); return; }
      e.target.removeAttribute('aria-invalid'); if (S.sample && f !== 'name') { S.sample = false; S.reps = [[], [], []]; } S.runners[k][f] = f === 'name' ? v : f === 'shoe' ? Math.min(16, Math.max(6, parseFloat(v))) : parseFloat(v.replace(',', '.')); view.custom = [null, null, null]; check(); solve(); };
    b.onchange = (e) => { if (e.target.name === 'timing') S.timing = e.target.value; else if (e.target.name === 'unit') S.unit = e.target.value; else return; view.custom = [null, null, null]; solve(); };
    b.onclick = (e) => { const t = e.target.closest('[data-cam]'); if (t) timer(b, +t.dataset.k, t.dataset.cam); if (e.target.id === 'clear') { blank(); solve(); open('times'); } };
    check();
  },
};
const num = (k, f, v) => `<span class="cell"><input data-k="${k}" data-f="${f}" inputmode="decimal" value="${v}" aria-label="${esc(nameOf(k))}, ${FIELD[f]}, seconds"><button data-k="${k}" data-cam="${f}" aria-label="Time ${esc(nameOf(k))}'s ${FIELD[f]} from a video"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M3 7h11v10H3zM14 11l6-3.5v9L14 13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button></span>`;

// Frame-by-frame timing from a phone video. The file is opened in the page and never uploaded.
function timer(b, k, f) {
  const box = b.querySelector('#timer'); box.hidden = false;
  box.innerHTML = `<h3>${esc(nameOf(k))}, ${FIELD[f]}</h3><label class="file">Choose a video<input type="file" accept="video/*"></label><div class="vid" hidden><video playsinline muted preload="auto"></video><input type="range" min="0" step="0.001" value="0" aria-label="Position in the video"><div class="row"><button data-s="-1">Back one frame</button><button data-s="1">Forward one frame</button></div><div class="row"><button data-m="0">${f === 'start' ? 'First move is here' : 'First cone is here'}</button><button data-m="1">${f === 'start' ? 'Chest at the cone' : 'Second cone is here'}</button></div><p class="got" role="status"></p><button class="main" hidden>Use this time</button></div>`;
  const v = box.querySelector('video'), r = box.querySelector('input[type=range]'), got = box.querySelector('.got'), use = box.querySelector('.main'), m = [null, null]; let frame = 1 / 30, last = null;
  box.querySelector('input[type=file]').onchange = (e) => { const file = e.target.files[0]; if (!file) return; if (v.src) URL.revokeObjectURL(v.src); v.src = URL.createObjectURL(file); box.querySelector('.vid').hidden = false; };
  v.onerror = () => { got.textContent = "This browser can't open that video. Try an MP4."; };
  v.onloadedmetadata = () => { r.max = v.duration; if (v.requestVideoFrameCallback) { const see = (_, q) => { if (last !== null) { const g = q.mediaTime - last; if (g > 0.003 && g < 0.06) frame = Math.min(frame, g); } last = q.mediaTime; if (v.isConnected) v.requestVideoFrameCallback(see); }; v.requestVideoFrameCallback(see); } };
  r.oninput = () => { v.currentTime = +r.value; }; v.onseeked = () => { r.value = v.currentTime; };
  box.onclick = (e) => { const s = e.target.dataset?.s, i = e.target.dataset?.m; if (s) v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + s * frame));
    if (i) { m[i] = v.currentTime; const t = m[1] - m[0]; got.textContent = m[0] === null ? 'Now find the start.' : m[1] === null ? 'Now find the finish.' : t > 0 ? `${t.toFixed(2)} seconds` : 'The finish has to come after the start.'; use.hidden = !(m[0] !== null && m[1] !== null && t > 0); }
    if (e.target === use) { const inp = b.querySelector(`input[data-k="${k}"][data-f="${f}"]`); inp.value = (m[1] - m[0]).toFixed(2); inp.dispatchEvent(new Event('input', { bubbles: true })); box.hidden = true; box.innerHTML = ''; inp.focus(); } };
  box.scrollIntoView({ block: 'nearest' });
}

const log = {
  title: 'Practice runs',
  html() { const i = view.leg, R = S.reps[i], p = view.pairs[i];
    return `<p>Run the ${legName(i).toLowerCase()} at full speed with the tape at <b>${length(mark(i))}</b>, then say what happened. The mark moves to fit these two runners.</p>
    <div class="row"><button class="main" id="there">The baton got there</button><button class="main" id="never">It never got there</button></div>
    ${R.length ? `<h3>${R.length} run${R.length > 1 ? 's' : ''} so far</h3><ol class="runs">${R.map((r, k) => `<li><span>Tape at ${length(r.d)}: ${r.miss ? 'never got there' : `handed off ${length(r.x)} into the zone`}</span><button data-del="${k}" aria-label="Remove run ${k + 1}">Remove</button></li>`).join('')}</ol><p>Best mark now: <b>${length(view.plans[S.risk].marks[i])}</b></p>` : ''}
    ${p.strain > 1.5 ? `<p class="warn">These runs don't match the times you entered. Time ${esc(nameOf(i))} and ${esc(nameOf(i + 1))} again when you can.</p>` : ''}`; },
  wire(b) { b.onclick = (e) => { const i = view.leg; if (e.target.id === 'there') aim(); if (e.target.id === 'never') { S.reps[i].push({ d: +mark(i).toFixed(3), miss: true }); keep(); open('log'); }
    if (e.target.dataset?.del) { S.reps[i].splice(+e.target.dataset.del, 1); keep(); open('log'); } }; },
};

const card = {
  title: 'Take it to the track',
  html: () => `<div id="print"><h3>4×100 marks${S.sample ? ' (sample team)' : ''}</h3><table><thead><tr><th>Handoff</th><th>Tape</th><th>Shoes</th></tr></thead><tbody>${[0, 1, 2].map((i) => `<tr><td>${esc(nameOf(i))} to ${esc(nameOf(i + 1))}</td><td><b>${length(mark(i))}</b></td><td>${shoes(mark(i), i + 1)}</td></tr>`).join('')}</tbody></table>
  <ol><li>Stand on the line where the zone starts, facing back toward the incoming runner.</li><li>Measure back, or walk heel to toe in the outgoing runner's own spikes.</li><li>Put the tape across your lane.</li><li>Go when your teammate's chest reaches the tape. Go hard, every time.</li></ol></div><button class="main" id="doprint">Print</button>`,
  wire(b) { b.querySelector('#doprint').onclick = () => window.print(); },
};
export const sheets = { times, log, why, card };
