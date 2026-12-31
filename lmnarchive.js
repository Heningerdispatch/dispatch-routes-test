// LMN archive: every LMN export kept as-is (all rows and columns, plus the original file), so LMN can be turned off without losing history.
// Separate from Safety → LMN jobs (safety), which holds only the jobs being matched to FLHAs for COR.
//   lmnsets/{sid} = { name, kind, cols, n, parts, d0, d1, file: { fileId, parts, size }, at, by, note, voidAt, voidBy, voidWhy }
//   lmnrows/{sid}_{k} = { sid, k, d }   d = JSON text of up to ~750 KB of rows (arrays of cell values, same order as cols)
// Nothing here feeds dispatch, billing, payroll or COR stats. Hiding keeps the records (with who, when and why); only Jody can erase for good.
import { $, $$, esc, toast, errText } from './common.js';
import { putFile, getFileBlob, delFile } from './filestore.js';
import { readXlsx, readCsv } from './jobhist.js';

let X = null;
const A = { sets: {}, rows: {}, open: '', q: '', kind: '', hidden: false, lim: 200, gq: '', ghits: null };
export const KINDS = { jobs: 'Job history (services / timesheets)', estimates: 'Estimates', invoices: 'Invoices', timesheets: 'Timesheets & hours', customers: 'Customers & contacts', other: 'Other' };
const PART = 750 * 1024;
export function initLmnArc(ctx) {
  X = ctx;
  X.sub(X.backend.watchList('lmnsets', [], ds => { A.sets = Object.fromEntries(ds.map(d => [d.id, d])); if (X.tab() === 'lmnarc' || X.tab() === 'jhist') X.draw(); }, () => {}));
}
export const archSets = kind => Object.values(A.sets).filter(s => !s.voidAt && (!kind || s.kind === kind)).sort((a, b) => b.at - a.at);
const dShort = ms => ms ? new Date(ms).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '';

/* ---------- reading the files ---------- */
const headerAt = rows => rows.findIndex(r => r && r.filter(c => typeof c === 'string' && c.trim()).length >= 3);
function guessKind(cols) {
  const h = cols.join(' | ').toLowerCase();
  if (/timesheettaskid/.test(h) || (/startdate/.test(h) && /address/.test(h) && /taskname/.test(h))) return 'jobs';
  if (/estimate/.test(h)) return 'estimates';
  if (/invoice/.test(h)) return 'invoices';
  if (/timesheet|clock ?in|punch|regular hours|overtime/.test(h)) return 'timesheets';
  if (/(customer|client|contact)/.test(h) && /(phone|email)/.test(h)) return 'customers';
  return 'other';
}
// Excel date numbers (and LMN's text dates) → ms, only for working out the date range a file covers.
const asMs = x => { if (typeof x === 'number' && x > 30000 && x < 60000) return Math.round((x - 25569) * 864e5); if (typeof x === 'string') { const v = x.trim(), m = v.match(/^(\d{4})-(\d\d)-(\d\d)/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]).getTime(); if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(v)) { const t = Date.parse(v); return isNaN(t) ? 0 : t; } } return 0; };
function dateRange(cols, rows) {
  const dc = cols.map((c, i) => /date|start|day/i.test(c) ? i : -1).filter(i => i >= 0); let d0 = 0, d1 = 0;
  for (const r of rows) for (const i of dc) { const t = asMs(r[i]); if (t) { d0 = d0 ? Math.min(d0, t) : t; d1 = Math.max(d1, t); } }
  return { d0, d1 };
}
const clean = v => v == null ? '' : v;
async function readFile(f) {
  const raw = /\.csv$/i.test(f.name) ? readCsv(await f.text()) : await readXlsx(f), hi = headerAt(raw);
  if (hi < 0) throw new Error(`No header row found in ${f.name}`);
  const cols = raw[hi].map((c, i) => String(c == null || c === '' ? 'Column ' + (i + 1) : c).trim());
  const rows = raw.slice(hi + 1).filter(r => r && r.some(c => c !== '' && c != null)).map(r => cols.map((_, i) => clean(r[i])));
  return { f, cols, rows, kind: guessKind(cols), ...dateRange(cols, rows) };
}

/* ---------- import ---------- */
function pickFiles() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.xlsx,.csv';
  inp.onchange = async () => { const fs = [...inp.files]; if (!fs.length) return; toast(`Reading ${fs.length} file${fs.length > 1 ? 's' : ''}…`);
    try { const got = []; for (const f of fs) got.push(await readFile(f)); preview(got); } catch (e) { toast(errText(e), 'bad'); } };
  inp.click();
}
function preview(got) {
  const dupe = g => Object.values(A.sets).some(s => !s.voidAt && s.name === g.f.name && s.n === g.rows.length);
  X.dialog('Add to LMN archive', `<p class="small muted" style="margin-top:0">Each file is kept whole: every row and column as LMN exported it, plus the original file to download later. Pick what each file is.</p>
    <table class="tbl"><thead><tr><th></th><th>File</th><th class="n">Rows</th><th>Dates</th><th>What it is</th></tr></thead><tbody>
    ${got.map((g, i) => `<tr><td><input type="checkbox" data-lak="${i}" ${dupe(g) ? '' : 'checked'} style="width:auto"></td><td><b>${esc(g.f.name)}</b><div class="small muted">${g.cols.length} columns${dupe(g) ? ' · <span class="tag amber">looks already archived</span>' : ''}</div></td>
      <td class="n">${g.rows.length.toLocaleString()}</td><td class="small">${g.d0 ? esc(dShort(g.d0) + ' – ' + dShort(g.d1)) : '–'}</td>
      <td><select data-lakk="${i}">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${g.kind === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>
    <label>Note (optional)<input id="laNote" placeholder="e.g. LMN export Dec 2026, all of 2019–2026"></label>`,
    [{ label: 'Cancel' }, { label: 'Archive', cls: 'primary', run: async d => {
      const pick = got.map((g, i) => ({ ...g, kind: $(`[data-lakk="${i}"]`, d).value, on: $(`[data-lak="${i}"]`, d).checked })).filter(g => g.on), note = $('#laNote', d).value.trim();
      if (!pick.length) return d.close(); d.close(); await save(pick, note); } }]);
}
async function save(pick, note) {
  for (const g of pick) {
    const sid = X.backend.newId('lmnsets'); toast(`Saving ${g.f.name}…`);
    try {
      const parts = []; let cur = [], size = 2;
      for (const r of g.rows) { const s = JSON.stringify(r).length + 1; if (cur.length && size + s > PART) { parts.push(cur); cur = []; size = 2; } cur.push(r); size += s; }
      if (cur.length) parts.push(cur);
      for (let k = 0; k < parts.length; k++) await X.backend.set(`lmnrows/${sid}_${k}`, { sid, k, d: JSON.stringify(parts[k]) });
      const fid = X.backend.newId('sfiles'), fr = await putFile(X.backend, fid, g.f);
      await X.backend.set('lmnsets/' + sid, { name: g.f.name, kind: g.kind, cols: g.cols, n: g.rows.length, parts: parts.length, d0: g.d0, d1: g.d1, file: { fileId: fid, parts: fr.parts, size: fr.size }, note, at: Date.now(), by: X.me() });
      A.rows[sid] = g.rows; toast(`Archived ${g.f.name}: ${g.rows.length.toLocaleString()} rows`);
    } catch (e) { toast(`${g.f.name}: ${errText(e)}`, 'bad'); }
  }
}
// The rows of one archived file (loaded once, then kept for this visit).
export async function loadRows(sid) {
  if (A.rows[sid]) return A.rows[sid];
  const s = A.sets[sid]; if (!s) throw new Error('That archive file is gone');
  const ps = await Promise.all(Array.from({ length: s.parts }, (_, k) => X.backend.get(`lmnrows/${sid}_${k}`)));
  if (ps.some(p => !p)) throw new Error('Part of that archive file is missing');
  return (A.rows[sid] = ps.flatMap(p => JSON.parse(p.d)));
}
export const setCols = sid => (A.sets[sid] || {}).cols || [];

/* ---------- hide / restore / erase ---------- */
const hide = s => X.dialog('Hide this archive file?', `<p><b>${esc(s.name)}</b> (${s.n.toLocaleString()} rows) moves to Hidden files. Nothing is deleted; you can restore it any time.</p><label>Why<input id="laWhy" placeholder="e.g. duplicate of the Dec 30 export"></label>`,
  [{ label: 'Cancel' }, { label: 'Hide', cls: 'primary', run: async d => { const why = $('#laWhy', d).value.trim(); if (!why) return toast('Say why it’s being hidden', 'bad');
    d.close(); try { await X.backend.update('lmnsets/' + s.id, { voidAt: Date.now(), voidBy: X.me(), voidWhy: why }); if (A.open === s.id) A.open = ''; toast('Hidden'); } catch (e) { toast(errText(e), 'bad'); } } }]);
const restore = async s => { try { await X.backend.update('lmnsets/' + s.id, { voidAt: 0, voidBy: '', voidWhy: '' }); toast('Restored'); } catch (e) { toast(errText(e), 'bad'); } };
const erase = s => X.dialog('Erase for good?', `<p><b>${esc(s.name)}</b>: all ${s.n.toLocaleString()} rows and the original file are deleted. This can’t be undone.</p>`,
  [{ label: 'Cancel' }, { label: 'Erase for good', cls: 'danger', two: 'Tap again to erase', run: async d => { d.close();
    try { for (let k = 0; k < s.parts; k++) await X.backend.del(`lmnrows/${s.id}_${k}`); if (s.file) await delFile(X.backend, s.file.fileId, s.file.parts).catch(() => {}); await X.backend.del('lmnsets/' + s.id); delete A.rows[s.id]; toast('Erased'); }
    catch (e) { toast(errText(e), 'bad'); } } }]);

/* ---------- downloads ---------- */
const dl = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
const csvCell = v => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
async function dlCsv(s, rows) { rows = rows || await loadRows(s.id); dl(new Blob(['\ufeff' + [s.cols, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv' }), s.name.replace(/\.\w+$/, '') + '.csv'); }
async function dlOrig(s) { try { toast('Getting the file…'); dl(await getFileBlob(X.backend, s.file.fileId), s.name); } catch (e) { toast(errText(e), 'bad'); } }

/* ---------- the page ---------- */
const hit = (r, q) => r.some(c => String(c).toLowerCase().includes(q));
export function lmnArcTab(p) {
  const owner = X.isOwner(), all = Object.values(A.sets).sort((a, b) => b.at - a.at), live = all.filter(s => !s.voidAt), hid = all.filter(s => s.voidAt);
  const L = live.filter(s => !A.kind || s.kind === A.kind), tot = live.reduce((t, s) => t + (s.n || 0), 0);
  const row = s => `<tr class="${A.open === s.id ? 'sel' : ''}"><td><b>${esc(s.name)}</b>${s.note ? `<div class="small muted">${esc(s.note)}</div>` : ''}${s.voidAt ? `<div class="small muted">Hidden by ${esc(X.pname(s.voidBy))}, ${esc(dShort(s.voidAt))}: ${esc(s.voidWhy || '')}</div>` : ''}</td>
    <td>${esc(KINDS[s.kind] || s.kind)}</td><td class="n">${(s.n || 0).toLocaleString()}</td><td class="small">${s.d0 ? esc(dShort(s.d0) + ' – ' + dShort(s.d1)) : '–'}</td><td class="small">${esc(dShort(s.at))}<div class="muted">${esc(X.pname(s.by))}</div></td>
    <td style="white-space:nowrap">${s.voidAt ? `${owner ? `<button class="btn sm" type="button" data-lares="${s.id}">↺ Restore</button>` : ''}${X.isJody() ? ` <button class="btn sm danger" type="button" data-laer="${s.id}">Erase for good</button>` : ''}`
      : `<button class="btn sm" type="button" data-laop="${s.id}">${A.open === s.id ? 'Close' : 'Open'}</button> <button class="btn sm" type="button" data-laor="${s.id}" title="Download the original file">⬇ File</button> <button class="btn sm" type="button" data-lacsv="${s.id}">⬇ CSV</button>${owner ? ` <button class="link small" type="button" data-lahd="${s.id}">hide</button>` : ''}`}</td></tr>`;
  p.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><div><h2 style="margin:0">LMN archive (all records)</h2>
      <p class="small muted" style="margin:2px 0 0">Every LMN export kept whole, for history and so LMN can be turned off. Nothing here is used in dispatch, billing, payroll or COR stats. The jobs being matched to FLHAs are a separate list in Safety → LMN jobs (safety).</p></div>
      ${owner ? '<button class="btn primary" type="button" id="laImp">⬆ Add LMN export</button>' : ''}</div>
    ${live.length ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin:10px 0"><button class="btn sm ${A.kind ? "" : "primary"}" type="button" data-lakd="">All (${live.length})</button>${Object.entries(KINDS).filter(([k]) => live.some(s => s.kind === k)).map(([k, v]) => `<button class="btn sm ${A.kind === k ? "primary" : ""}" type="button" data-lakd="${k}">${esc(v)} (${live.filter(s => s.kind === k).length})</button>`).join('')}
        <span class="small muted" style="margin-left:auto">${tot.toLocaleString()} rows in ${live.length} file${live.length === 1 ? '' : 's'}</span></div>
      <div style="overflow-x:auto"><table class="tbl"><thead><tr><th>File</th><th>What it is</th><th class="n">Rows</th><th>Dates</th><th>Added</th><th></th></tr></thead><tbody>${L.map(row).join('')}</tbody></table></div>
      <div class="row" style="gap:8px;margin-top:10px;align-items:flex-end"><label class="grow">Search every file<input id="laG" type="search" value="${esc(A.gq)}" placeholder="Client, site, address, estimate or invoice number"></label><button class="btn" type="button" id="laGo">Search</button></div>
      <div id="laGH">${ghitsHTML()}</div>`
      : `<p class="muted" style="margin-top:10px">Nothing archived yet.${owner ? ' Tap <b>Add LMN export</b> and pick the Excel or CSV files exported from LMN (job history, estimates, invoices, timesheets, customers). You’ll see what each file is before anything is saved.' : ''}</p>`}
    ${hid.length ? `<details style="margin-top:10px" ${A.hidden ? 'open' : ''} id="laHid"><summary class="small">Hidden files (${hid.length})</summary><div style="overflow-x:auto"><table class="tbl"><tbody>${hid.map(row).join('')}</tbody></table></div></details>` : ''}</div>
  <div id="laView"></div>`;
  const on = (sel, fn) => { const el = $(sel, p); if (el) el.onclick = fn; };
  on('#laImp', pickFiles);
  $$('[data-lakd]', p).forEach(b => b.onclick = () => { A.kind = b.dataset.lakd; lmnArcTab(p); });
  $$('[data-laop]', p).forEach(b => b.onclick = () => { A.open = A.open === b.dataset.laop ? '' : b.dataset.laop; A.q = ''; A.lim = 200; lmnArcTab(p); });
  $$('[data-laor]', p).forEach(b => b.onclick = () => dlOrig(A.sets[b.dataset.laor]));
  $$('[data-lacsv]', p).forEach(b => b.onclick = () => dlCsv(A.sets[b.dataset.lacsv]).catch(e => toast(errText(e), 'bad')));
  $$('[data-lahd]', p).forEach(b => b.onclick = () => hide(A.sets[b.dataset.lahd]));
  $$('[data-lares]', p).forEach(b => b.onclick = () => restore(A.sets[b.dataset.lares]));
  $$('[data-laer]', p).forEach(b => b.onclick = () => erase(A.sets[b.dataset.laer]));
  const hd = $('#laHid', p); if (hd) hd.ontoggle = () => { A.hidden = hd.open; };
  const go = async () => { A.gq = $('#laG', p).value.trim(); const q = A.gq.toLowerCase(); if (!q) { A.ghits = null; $('#laGH', p).innerHTML = ''; return; }
    $('#laGH', p).innerHTML = '<p class="small muted">Searching…</p>';
    try { const out = []; for (const s of live) { const rs = (await loadRows(s.id)).filter(r => hit(r, q)); if (rs.length) out.push({ s, rs }); } A.ghits = out; $('#laGH', p).innerHTML = ghitsHTML(); wireG(p); }
    catch (e) { toast(errText(e), 'bad'); } };
  on('#laGo', go); const g = $('#laG', p); if (g) g.onkeydown = e => { if (e.key === 'Enter') go(); };
  wireG(p);
  if (A.open && A.sets[A.open]) drawView($('#laView', p));
}
function ghitsHTML() {
  if (!A.ghits) return ''; if (!A.ghits.length) return `<p class="small muted">No rows with “${esc(A.gq)}”.</p>`;
  return `<p class="small"><b>${A.ghits.reduce((t, x) => t + x.rs.length, 0).toLocaleString()} rows</b> with “${esc(A.gq)}” in ${A.ghits.length} file${A.ghits.length === 1 ? '' : 's'}:</p><ul class="small">${A.ghits.map(x => `<li>${esc(x.s.name)} (${esc(KINDS[x.s.kind] || '')}): ${x.rs.length.toLocaleString()} <button class="link small" type="button" data-lagop="${x.s.id}">show</button></li>`).join('')}</ul>`;
}
function wireG(p) { $$('[data-lagop]', p).forEach(b => b.onclick = () => { A.open = b.dataset.lagop; A.q = A.gq; A.lim = 200; lmnArcTab(p); }); }
async function drawView(v) {
  const s = A.sets[A.open]; v.innerHTML = `<div class="card"><p class="muted">Opening ${esc(s.name)}…</p></div>`;
  let rows; try { rows = await loadRows(s.id); } catch (e) { v.innerHTML = `<div class="card"><p class="bad">${esc(errText(e))}</p></div>`; return; }
  if (A.open !== s.id) return;
  const paint = () => { const q = A.q.trim().toLowerCase(), F = q ? rows.filter(r => hit(r, q)) : rows, show = F.slice(0, A.lim);
    v.innerHTML = `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end"><div class="grow"><h3 style="margin:0">${esc(s.name)}</h3><div class="small muted">${esc(KINDS[s.kind] || '')} · ${s.cols.length} columns · read-only</div></div>
      <label class="grow">Search this file<input id="laQ" type="search" value="${esc(A.q)}" placeholder="Anything in any column"></label>${q ? '<button class="btn sm" type="button" id="laQcsv">⬇ CSV of these rows</button>' : ''}</div>
      <p class="small"><b>${F.length.toLocaleString()}</b> of ${rows.length.toLocaleString()} rows</p>
      <div style="overflow:auto;max-height:70vh"><table class="tbl small" style="white-space:nowrap"><thead><tr>${s.cols.map(c => `<th style="position:sticky;top:0;background:var(--card,#fff)">${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${show.map(r => `<tr>${r.map(c => `<td>${esc(String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      ${F.length > show.length ? `<p class="small"><button class="link" type="button" id="laMore">Show more (${(F.length - show.length).toLocaleString()} left)</button> or search to narrow it.</p>` : ''}</div>`;
    let t; const qi = $('#laQ', v); qi.oninput = e => { clearTimeout(t); t = setTimeout(() => { A.q = e.target.value; A.lim = 200; paint(); const n = $('#laQ', v); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 350); };
    const m = $('#laMore', v); if (m) m.onclick = () => { A.lim += 500; paint(); };
    const c = $('#laQcsv', v); if (c) c.onclick = () => dlCsv({ ...s, name: s.name.replace(/\.\w+$/, '') + ' - ' + A.q.trim() }, F); };
  paint();
}
