// Daily tasks: one person, one site, the same job on set days (e.g. Faig's litter bin service at Willow Park Village).
// No snow event or dispatch needed. Each visit keeps its own FLHA: the site's standing FLHA, which the worker confirms
// with one tap ("nothing changed") or updates with a note. Office: meta/dailytasks (the tasks) and taskvisits (each visit).
import { $, $$, esc, t12, day, toast, errText, twoTap, getGeo, FLHA_DEFAULT, flhaRating } from './common.js';

const pad = n => String(n).padStart(2, '0');
export const dayKey = (ms = Date.now()) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hm = ms => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)} m` : `${m} min`; };

// Starting FLHA for changing public litter bins around a property.
export const DT_FLHA = {
  task: 'Litter bin service',
  rows: [
    { h: '3. Traffic & Pedestrian Hazards', c: 'High Visibility Clothing', s: '2 Serious', l: 'C Remote' },
    { h: '6. Lifting and Repetitive Motion', c: 'Safe Lifting Procedures', s: '1 Minor', l: 'C Remote' },
    { h: 'Sharps, needles or broken glass in the garbage', c: 'Personal Protective Equipment', s: '2 Serious', l: 'C Remote' },
    { h: '1. Slip, Trips, & Falls', c: 'Situational Awareness', s: '1 Minor', l: 'B Possible' },
    { h: '2. Extreme Weather', c: 'Personal Protective Equipment', s: '2 Serious', l: 'C Remote' },
    { h: '9. Working Alone', c: 'Working Alone Procedures', s: '1 Minor', l: 'C Remote' }
  ],
  ppe: ['Hi-vis vest / jacket', 'Safety boots', 'Gloves'],
  alone: 'Yes', erp: 'Yes', muster: 'Truck'
};
export const tasksOf = doc => ((doc && doc.tasks) || []);
export const todaysTasks = (doc, pid, ms = Date.now()) => tasksOf(doc).filter(t => t.on !== false && (t.people || []).includes(pid) && (!(t.days || []).length || t.days.includes(new Date(ms).getDay())));

/* ---------- Crew app ---------- */
let CC = null, DOC = null, MINE = [];
export function startCrewDaily(ctx) {
  CC = ctx;
  const u1 = ctx.backend.watch('meta/dailytasks', d => { DOC = d || null; ctx.changed && ctx.changed(); if ($('#dtDlg')) crewTask($('#dtDlg').dataset.tid); }, () => {});
  const u2 = ctx.backend.watchList('taskvisits', [['personId', '==', ctx.me()]], vs => { MINE = vs; if ($('#dtDlg')) crewTask($('#dtDlg').dataset.tid); }, () => {});
  return () => { try { u1(); u2(); } catch (e) {} };
}
export const myDailyTasks = () => CC ? todaysTasks(DOC, CC.me()) : [];
const siteOf = t => (CC.sites() || {})[t.siteId] || {};
const addrOf = s => (Array.isArray(s.addresses) ? s.addresses[0] : s.addresses) || '';
const driveUrl = s => s.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}&travelmode=driving` : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addrOf(s) + ', Calgary, AB')}&travelmode=driving`;
function flhaList(f) {
  return `<ul class="dtfl">${(f.rows || []).map(r => `<li><b>${esc(String(r.h).replace(/^\d+\.\s*/, ''))}</b> <span>→ ${esc(r.c)}</span></li>`).join('')}</ul>
    <div class="small">PPE: ${esc((f.ppe || []).join(', '))} · Working alone: <b>${esc(f.alone || '')}</b> · Muster: <b>${esc(f.muster || '')}</b></div>`;
}
// The whole job on one screen: Start (the safety check is confirmed with the same tap) → Done.
export function crewTask(tid) {
  const tasks = myDailyTasks(); const t = tasks.find(x => x.id === tid) || tasks[0]; if (!t) return toast('No daily task for you today', 'bad');
  const s = siteOf(t), today = dayKey(), vs = MINE.filter(v => v.taskId === t.id && v.day === today).sort((a, b) => a.startMs - b.startMs);
  const open = vs.find(v => v.status === 'open'), done = vs.filter(v => v.status === 'done'), f = t.flha || DT_FLHA;
  let d = $('#dtDlg'); if (!d) { d = document.createElement('dialog'); d.id = 'dtDlg'; d.className = 'dtdlg'; document.body.appendChild(d); d.addEventListener('close', () => d.remove()); }
  d.dataset.tid = t.id;
  d.innerHTML = `<div class="dh">${esc(t.icon || '🗑️')} ${esc(t.name)}<button type="button" class="dlgx" aria-label="Close" data-x>✕</button></div><div class="db">
    <div class="dtsite"><b>${esc(s.name || 'Site')}</b><div class="small">${esc(addrOf(s))}</div>
      <a class="btn full" target="_blank" rel="noopener" href="${esc(driveUrl(s))}" style="margin-top:8px">🚗 Directions ↗</a></div>
    ${done.length ? `<div class="banner ok" style="margin:10px 0">✓ Done today ${done.map(v => `${t12(v.startMs)}–${t12(v.endMs)}`).join(', ')}</div>` : ''}
    ${open ? `<div class="dton"><div>On site since <b>${t12(open.startMs)}</b> · <span data-since>${hm(Date.now() - open.startMs)}</span></div>
        <div class="small" style="margin-top:4px">🦺 Safety check: ${open.flha && open.flha.ok === 'changed' ? 'updated: “' + esc(open.flha.note || '') + '”' : 'nothing changed ✓'}</div></div>
        ${t.note ? `<p class="small" style="margin:8px 0 0">📝 ${esc(t.note)}</p>` : ''}
        </div><div class="dtfoot"><button type="button" class="btn go full dtbig" data-done>✓ Done</button>
        <button type="button" class="link small" data-cancel style="margin-top:6px">Started by mistake? Cancel</button>`
      : `<div class="dtfla"><div class="dtflh">🦺 Today’s safety check (FLHA)</div>${flhaList(f)}</div>
        ${t.note ? `<p class="small" style="margin:8px 0 0">📝 ${esc(t.note)}</p>` : ''}
        </div><div class="dtfoot"><button type="button" class="btn go full dtbig" data-start>▶ Start · safety check OK</button>
        <button type="button" class="link" data-chg style="margin-top:8px">Something’s different today? Tap here first</button>
        <div data-chgbox hidden style="margin-top:6px"><label class="f" for="dtN">What’s different? (ice, a broken bin, needles, people around…)</label><textarea id="dtN" rows="2"></textarea>
          <button type="button" class="btn primary full" data-start2 style="margin-top:8px">▶ Start with this note</button></div>`}
  </div>`;
  if (!d.open) d.showModal();
  d.querySelector('[data-x]').onclick = () => d.close();
  const start = note => (CC.clockGate || (fn => fn()))(async () => {
    const b = d.querySelector('[data-start]') || d.querySelector('[data-start2]'); if (b) { b.disabled = true; b.textContent = 'Starting… getting your location'; }
    const g = await getGeo().catch(() => null), now = Date.now(), id = CC.backend.newId('taskvisits');
    const rec = { taskId: t.id, taskName: t.name, siteId: t.siteId || '', personId: CC.me(), day: dayKey(now), startMs: now, startSrv: CC.backend.serverTime(), startGeo: g || null, status: 'open',
      flha: { ...f, signed: [CC.me()], ok: note ? 'changed' : 'same', note: note || '', at: now } };
    MINE = [...MINE, { id, ...rec }]; crewTask(t.id);
    try { await CC.backend.set('taskvisits/' + id, rec); toast(note ? 'Started. Your note is saved with today’s FLHA.' : 'Started. Safety check saved.'); }
    catch (e) { MINE = MINE.filter(v => v.id !== id); crewTask(t.id); toast(errText(e), 'bad'); }
  }, { what: 'Starting ' + t.name });
  const st = d.querySelector('[data-start]'); if (st) st.onclick = () => start('');
  const ch = d.querySelector('[data-chg]'); if (ch) ch.onclick = () => { d.querySelector('[data-chgbox]').hidden = false; ch.hidden = true; st.hidden = true; d.querySelector('#dtN').focus(); };
  const s2 = d.querySelector('[data-start2]'); if (s2) s2.onclick = () => { const n = d.querySelector('#dtN').value.trim(); if (!n) return toast('Say what’s different, or go back and tap Start', 'bad'); start(n); };
  const dn = d.querySelector('[data-done]'); if (dn) twoTap(dn, 'Tap again to finish', async () => {
    dn.disabled = true; dn.textContent = 'Saving…';
    const g = await getGeo().catch(() => null), now = Date.now();
    try { await CC.backend.update('taskvisits/' + open.id, { status: 'done', endMs: now, endSrv: CC.backend.serverTime(), endGeo: g || null }); d.close(); toast(`✓ ${t.name} done · ${hm(now - open.startMs)}`); }
    catch (e) { toast(errText(e), 'bad'); dn.disabled = false; dn.textContent = '✓ Done'; }
  });
  const cx = d.querySelector('[data-cancel]'); if (cx) twoTap(cx, 'Tap again to cancel this visit', async () => {
    try { await CC.backend.update('taskvisits/' + open.id, { status: 'cancelled', endMs: Date.now() }); toast('Cancelled'); } catch (e) { toast(errText(e), 'bad'); }
  });
}

/* ---------- HL Office ---------- */
let OX = null, ODOC = null, OV = [];
export function startOfficeDaily(ctx) {
  OX = ctx;
  const u1 = ctx.backend.watch('meta/dailytasks', d => { ODOC = d || null; if (['dash', 'events'].includes(OX.view())) OX.draw(); }, () => {});
  const u2 = ctx.backend.watchList('taskvisits', [['startMs', '>=', Date.now() - 45 * 864e5]], vs => { OV = vs; if (['dash', 'events'].includes(OX.view())) OX.draw(); }, () => {});
  return () => { try { u1(); u2(); } catch (e) {} };
}
const pn = id => ((OX.people() || []).find(p => p.id === id) || {}).name || id;
const osite = id => (OX.sites() || {})[id] || {};
const todayLine = t => {
  const vs = OV.filter(v => v.taskId === t.id && v.day === dayKey() && v.status !== 'cancelled').sort((a, b) => a.startMs - b.startMs), due = todaysTasks(ODOC, (t.people || [])[0]).some(x => x.id === t.id) || !(t.people || []).length;
  const o = vs.find(v => v.status === 'open'), dn = vs.filter(v => v.status === 'done');
  return o ? `<span class="tag amber">● On site since ${t12(o.startMs)}</span>` : dn.length ? `<span class="tag green">✓ Done ${dn.map(v => `${t12(v.startMs)}–${t12(v.endMs)}`).join(', ')}</span>` : due ? '<span class="tag">Not started</span>' : '<span class="muted small">Not today</span>';
};
// Live dashboard: today's daily tasks and where they're at.
export function dailyDashHTML() {
  if (!OX) return ''; const ts = tasksOf(ODOC).filter(t => t.on !== false && todaysTasks(ODOC, (t.people || [])[0]).some(x => x.id === t.id)); if (!ts.length) return '';
  return `<div class="card dtdash"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">🗓️ Daily tasks</h3></div>
    ${ts.map(t => `<div class="dtrow"><div><b>${esc(t.name)}</b> <span class="small muted">· ${esc(osite(t.siteId).name || '')} · 👤 ${esc((t.people || []).map(id => pn(id).split(' ')[0]).join(', '))}</span></div>${todayLine(t)}</div>`).join('')}</div>`;
}
// Dispatch tab: set them up, see the history and each visit's FLHA.
export function dailyCardHTML() {
  if (!OX) return ''; const ts = tasksOf(ODOC);
  return `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">🗓️ Daily tasks</h3><button class="btn sm" type="button" id="dtNew">+ New daily task</button></div>
    <p class="small muted" style="margin:4px 0 8px">The same job at the same site on set days, without a snow event. Each visit has its own FLHA: the worker confirms the standing one with one tap, or adds what’s different.</p>
    ${ts.length ? ts.map((t, i) => `<div class="dtrow"><div><b>${esc(t.name)}</b>${t.on === false ? ' <span class="tag">Off</span>' : ''}<div class="small muted">${esc(osite(t.siteId).name || 'No site')} · 👤 ${esc((t.people || []).map(pn).join(', ') || 'nobody')} · ${(t.days || []).length === 7 || !(t.days || []).length ? 'Every day' : esc(t.days.map(x => WD[x]).join(' '))}</div></div>
      <div class="row" style="gap:6px;align-items:center">${todayLine(t)}<button class="btn sm" type="button" data-dth="${i}">History</button><button class="btn sm" type="button" data-dte="${i}">Edit</button></div></div>`).join('') : '<p class="muted small">None yet.</p>'}</div>`;
}
export function wireDaily(p) {
  const nb = $('#dtNew', p); if (nb) nb.onclick = () => editTask(null);
  $$('[data-dte]', p).forEach(b => b.onclick = () => editTask(+b.dataset.dte));
  $$('[data-dth]', p).forEach(b => b.onclick = () => history(+b.dataset.dth));
}
async function saveTasks(tasks, msg) {
  try { await OX.backend.set('meta/dailytasks', { tasks, updBy: OX.me(), updAt: Date.now() }); toast(msg || 'Saved'); } catch (e) { toast(errText(e), 'bad'); }
}
function editTask(i) {
  const all = tasksOf(ODOC).map(x => JSON.parse(JSON.stringify(x))), t = i == null ? { id: 'dt' + Date.now().toString(36), name: 'Litter bin service', icon: '🗑️', siteId: '', people: [], days: [0, 1, 2, 3, 4, 5, 6], on: true, note: '', flha: JSON.parse(JSON.stringify(DT_FLHA)) } : all[i];
  const sites = Object.values(OX.sites() || {}).filter(s => !s.archived).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const ppl = (OX.people() || []).filter(p => p.active !== false).sort((a, b) => a.name.localeCompare(b.name));
  const cfg = OX.flhaCfg ? OX.flhaCfg() : FLHA_DEFAULT, f = t.flha || DT_FLHA;
  const rowHTML = (r, k) => `<div class="row dtfr" data-fr="${k}" style="gap:6px;flex-wrap:nowrap;margin-top:4px"><input data-h value="${esc(r.h)}" list="dtHz" placeholder="Hazard" style="flex:2"><input data-c value="${esc(r.c)}" list="dtCt" placeholder="Control" style="flex:2">
    <select data-s style="flex:1">${cfg.sev.map(x => `<option ${x === r.s ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><select data-l style="flex:1">${cfg.like.map(x => `<option ${x === r.l ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><button type="button" class="btn sm" data-frx title="Remove">✕</button></div>`;
  const d = OX.dialog(i == null ? 'New daily task' : 'Edit daily task: ' + t.name, `<div class="two"><div><label class="f" for="dtNm">Task name</label><input id="dtNm" value="${esc(t.name)}"></div>
      <div><label class="f" for="dtS">Site</label><select id="dtS"><option value="">Pick a site</option>${sites.map(s => `<option value="${esc(s.id)}" ${s.id === t.siteId ? 'selected' : ''}>${esc(s.name)}${s.owner ? ' · ' + esc(s.owner) : ''}</option>`).join('')}</select></div></div>
    <label class="f">Who does it</label><div class="checks" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:2px 8px">${ppl.map(x => `<label style="margin:0"><input type="checkbox" data-dp value="${esc(x.id)}" ${(t.people || []).includes(x.id) ? 'checked' : ''}> ${esc(x.name)}</label>`).join('')}</div>
    <label class="f">Days</label><div class="row" style="gap:10px;flex-wrap:wrap">${WD.map((w, k) => `<label style="margin:0"><input type="checkbox" data-dd value="${k}" ${!(t.days || []).length || t.days.includes(k) ? 'checked' : ''}> ${w}</label>`).join('')}</div>
    <label class="f" for="dtNo">Note on his screen (optional)</label><input id="dtNo" value="${esc(t.note || '')}" placeholder="e.g. Change every public bin around the property; bags are in the bin room">
    <h4 style="margin:14px 0 2px">🦺 Standing FLHA (shown every visit; he confirms it with one tap)</h4>
    <label class="f" for="dtFt">Task on the FLHA</label><input id="dtFt" value="${esc(f.task || t.name)}">
    <div id="dtRows">${(f.rows || []).map(rowHTML).join('')}</div><button type="button" class="btn sm" id="dtAddR" style="margin-top:6px">+ Hazard</button>
    <datalist id="dtHz">${cfg.hazards.map(x => `<option value="${esc(x)}">`).join('')}</datalist><datalist id="dtCt">${cfg.controls.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <label class="f">PPE</label><div class="row" style="gap:10px;flex-wrap:wrap">${cfg.ppe.map(x => `<label style="margin:0"><input type="checkbox" data-pp value="${esc(x)}" ${(f.ppe || []).includes(x) ? 'checked' : ''}> ${esc(x)}</label>`).join('')}</div>
    <div class="two"><div><label class="f" for="dtAl">Working alone</label><select id="dtAl"><option ${f.alone === 'Yes' ? 'selected' : ''}>Yes</option><option ${f.alone === 'No' ? 'selected' : ''}>No</option></select></div><div><label class="f" for="dtMu">Muster point</label><input id="dtMu" value="${esc(f.muster || 'Truck')}"></div></div>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="dtOn" ${t.on !== false ? 'checked' : ''}> On (shows on his phone on those days)</label>`,
    [...(i != null ? [{ label: 'Delete', cls: 'danger', two: 'Tap again to delete this task (its visit history stays)', run: dd => { all.splice(i, 1); saveTasks(all, 'Deleted'); dd.close(); } }] : []), { label: 'Cancel' }, { label: 'Save', cls: 'primary', run: dd => {
      const rows = $$('#dtRows [data-fr]').map(el => ({ h: el.querySelector('[data-h]').value.trim(), c: el.querySelector('[data-c]').value.trim(), s: el.querySelector('[data-s]').value, l: el.querySelector('[data-l]').value })).filter(r => r.h && r.c);
      const nt = { ...t, name: $('#dtNm').value.trim(), siteId: $('#dtS').value, people: $$('[data-dp]').filter(c => c.checked).map(c => c.value), days: $$('[data-dd]').filter(c => c.checked).map(c => +c.value), note: $('#dtNo').value.trim(), on: $('#dtOn').checked,
        flha: { task: $('#dtFt').value.trim() || $('#dtNm').value.trim(), rows, ppe: $$('[data-pp]').filter(c => c.checked).map(c => c.value), alone: $('#dtAl').value, erp: 'Yes', muster: $('#dtMu').value.trim() || 'Truck' } };
      if (!nt.name) return toast('Give the task a name', 'bad'); if (!nt.siteId) return toast('Pick the site', 'bad'); if (!nt.people.length) return toast('Tick who does it', 'bad'); if (!nt.days.length) return toast('Tick at least one day', 'bad'); if (rows.length < 3) return toast('The FLHA needs at least 3 hazards with controls', 'bad');
      if (i == null) all.push(nt); else all[i] = nt; saveTasks(all, 'Daily task saved'); dd.close();
    } }]);
  d.classList.add('wide'); d.addEventListener('close', () => d.classList.remove('wide'), { once: true });
  const wireRows = () => $$('#dtRows [data-frx]').forEach(b => b.onclick = () => b.closest('[data-fr]').remove());
  $('#dtAddR').onclick = () => { $('#dtRows').insertAdjacentHTML('beforeend', rowHTML({ h: '', c: '', s: cfg.sev[0], l: cfg.like[1] }, Date.now())); wireRows(); };
  wireRows();
}
function history(i) {
  const t = tasksOf(ODOC)[i]; if (!t) return;
  const vs = OV.filter(v => v.taskId === t.id && v.status !== 'cancelled').sort((a, b) => b.startMs - a.startMs);
  const d = OX.dialog('History: ' + t.name, `<p class="small muted">${esc(osite(t.siteId).name || '')} · last 45 days · ${vs.length} visit${vs.length === 1 ? '' : 's'}</p>
    ${vs.length ? `<table class="t small"><thead><tr><th>Day</th><th>Who</th><th>Time</th><th>FLHA</th></tr></thead><tbody>${vs.map(v => `<tr><td>${esc(day(v.startMs))}</td><td>${esc(pn(v.personId))}</td>
      <td>${t12(v.startMs)}${v.endMs && v.status === 'done' ? '–' + t12(v.endMs) + ' · ' + hm(v.endMs - v.startMs) : ' <span class="tag amber">open</span>'}</td>
      <td>${v.flha ? (v.flha.ok === 'changed' ? `⚠ Changed: “${esc(v.flha.note || '')}”` : '✓ No change') + ` · signed ${t12(v.flha.at || v.startMs)} <button class="link small" type="button" data-dtf="${esc(v.id)}">View</button>` : '<span class="tag red">None</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No visits yet.</p>'}`, [{ label: 'Close' }]);
  d.classList.add('wide'); d.addEventListener('close', () => d.classList.remove('wide'), { once: true });
  $$('[data-dtf]', d).forEach(b => b.onclick = () => { const v = vs.find(x => x.id === b.dataset.dtf), f = v.flha;
    OX.dialog(`FLHA: ${t.name} · ${day(v.startMs)}`, `<p><b>${esc(f.task)}</b> at ${esc(osite(v.siteId).name || '')} · ${esc(pn(v.personId))} · signed ${esc(day(f.at || v.startMs))} ${t12(f.at || v.startMs)}${f.ok === 'changed' ? ` · <b>Changed:</b> “${esc(f.note)}”` : ' · nothing changed from the standing FLHA'}</p>
      <table class="t small"><thead><tr><th>Hazard</th><th>Control</th><th>Rating</th></tr></thead><tbody>${(f.rows || []).map(r => `<tr><td>${esc(r.h)}</td><td>${esc(r.c)}</td><td>${esc(flhaRating(r))}</td></tr>`).join('')}</tbody></table>
      <p class="small">PPE: ${esc((f.ppe || []).join(', '))} · Working alone: ${esc(f.alone)} · Emergency plan reviewed: ${esc(f.erp)} · Muster: ${esc(f.muster)}</p>`, [{ label: 'Close', run: dd => { dd.close(); history(i); } }]); });
}
