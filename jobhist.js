// Job history imported from LMN (before the HL app): one record per job, read-only, kept apart from app field tickets.
//   jobhist/{YYYY-MM} = { rows: [{ i, s, e, c, j, a, t, f, v, o, si, fl, fb, fa, b }], at }
//     i = LMN job id (TimesheetTaskID) or a key from site + start + task + foreman; s / e = start / end ms; c customer; j jobsite; a address;
//     t task; f foreman; v services; o = filed under an older contract; si = matched Address Book site; b = import batch;
//     fl = FLHA status the office sets after checking the paper binder: 'p' paper FLHA on file, 'n' no FLHA found, '' not checked; fb / fa = by / at.
// Nothing here is a field ticket made in the app: no photos, signatures or app FLHA, and it never counts as an app FLHA.
import { $, $$, esc, toast, errText } from './common.js';
import { header as pkHeader, printDoc as pkPrint } from './printkit.js';
import { archSets, loadRows, setCols } from './lmnarchive.js';

let X = null;
const H = { docs: {}, f: { m: '', q: '', fm: '', tk: '', st: '', old: false }, sel: new Set(), lim: 300 };
const FL = { p: ['📄 Paper FLHA on file', 'green'], n: ['❌ No FLHA found', 'red'], '': ['Not checked', 'grey'] };
export function initJobHist(ctx) {
  X = ctx;
  X.sub(X.backend.watchList('jobhist', [], ds => { H.docs = Object.fromEntries(ds.map(d => [d.id, d])); if (X.tab() === 'jhist') X.draw(); }, () => {}));
}
const allRows = () => Object.values(H.docs).flatMap(d => d.rows || []);
const pad = n => String(n).padStart(2, '0');
const mOf = ms => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const mLabel = m => new Date(m + '-15T12:00').toLocaleDateString('en-CA', { month: 'short', year: 'numeric' });
const dShort = ms => new Date(ms).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const t12 = ms => new Date(ms).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });
const tkNo = r => 'LMN-' + (/^\d+$/.test(r.i) ? r.i : r.i.slice(-8).toUpperCase());
const siteName = r => (r.si && X.sites()[r.si] && X.sites()[r.si].name) || String(r.j || r.a).replace(/\s*\((snow|landscaping)\)\s*/i, ' ').replace(/\s*\[[^\]]*\]\s*$/, '').trim();

/* ---------- reading LMN exports (.xlsx or .csv) in the browser, no add-ons ---------- */
async function unzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf); let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('That isn’t an Excel (.xlsx) file');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = {};
  for (let k = 0; k < n; k++) {
    const meth = v.getUint16(p + 10, true), csz = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    out[name] = async () => { const ds = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), raw = u8.subarray(ds, ds + csz);
      const b = meth === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      return new TextDecoder().decode(b); };
  }
  return out;
}
const colIx = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export async function readXlsx(file) {
  const z = await unzip(await file.arrayBuffer()), dp = new DOMParser();
  const ss = z['xl/sharedStrings.xml'] ? [...dp.parseFromString(await z['xl/sharedStrings.xml'](), 'application/xml').getElementsByTagNameNS('*', 'si')].map(si => [...si.getElementsByTagNameNS('*', 't')].map(t => t.textContent).join('')) : [];
  const sheet = Object.keys(z).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0]; if (!sheet) throw new Error('No sheet in ' + file.name);
  const doc = dp.parseFromString(await z[sheet](), 'application/xml');
  return [...doc.getElementsByTagNameNS('*', 'row')].map(r => { const row = [];
    for (const c of r.getElementsByTagNameNS('*', 'c')) { const t = c.getAttribute('t'), vv = c.getElementsByTagNameNS('*', 'v')[0], val = vv ? vv.textContent : '';
      row[colIx(c.getAttribute('r'))] = t === 's' ? ss[+val] : t === 'inlineStr' ? [...c.getElementsByTagNameNS('*', 't')].map(x => x.textContent).join('') : t === 'str' || t === 'b' ? val : val === '' ? '' : +val; }
    return row; });
}
export function readCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += ch; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
// Excel keeps dates as day numbers; LMN's are Calgary wall-clock times.
const toMs = x => { if (x === '' || x == null) return 0;
  if (typeof x === 'number') { const u = new Date(Math.round((x - 25569) * 864e5)); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes()).getTime(); }
  const s = String(x).trim(), m = s.match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d?):(\d\d)/); if (m) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime();
  const t = Date.parse(s); return isNaN(t) ? 0 : t; };
// Grouping: LMN has one line per service. One job = one LMN job id (or site + start + task + foreman when the export has no id).
function toJobs(tables) {
  const jobs = new Map(); let lines = 0;
  for (const rows of tables) {
    const hi = rows.findIndex(r => r && r.some(c => c === 'StartDate') && r.some(c => c === 'Address')); if (hi < 0) continue;
    const H0 = rows[hi], ix = k => H0.indexOf(k), g = (r, k) => { const i = ix(k); return i < 0 || r[i] == null ? '' : r[i]; };
    for (const r of rows.slice(hi + 1)) {
      if (!r || !g(r, 'StartDate')) continue; lines++;
      const s = toMs(g(r, 'StartDate')), a = String(g(r, 'Address')).trim(), t = String(g(r, 'TaskName')).trim(), f = String(g(r, 'Foreman')).trim();
      const id = String(g(r, 'TimesheetTaskID') || '').trim() || ('k' + hash([a.toLowerCase(), s, t, f].join('|')));
      const sv = String(g(r, 'Service_Activity') || '').split(/,\s*/).map(x => x.trim()).filter(Boolean), e = toMs(g(r, 'EndDate'));
      const j = jobs.get(id) || { i: id, s, e: 0, c: String(g(r, 'CustomerName')).trim(), j: String(g(r, 'Jobsite') || '').trim(), a, t, f, v: [] };
      j.e = Math.max(j.e, e); sv.forEach(x => { if (!j.v.includes(x)) j.v.push(x); }); jobs.set(id, j);
    }
  }
  const out = [...jobs.values()].map(j => ({ ...j, v: j.v.join(', '), o: older(j) ? 1 : 0 }));
  return { jobs: out, lines };
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
// Filed under an older contract: a [2024-25] snow season before the job's season (July to June), or a [2024] year before the job's year.
function older(j) { const m = String(j.j || '').match(/\[(\d{4})(?:-(\d{2}))?\]/); if (!m) return false; const y = +m[1], d = new Date(j.s);
  return m[2] ? y < (d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1) : y < d.getFullYear(); }
// Address Book match: same street address (unit numbers, city and province left out), or the same site name.
const normA = s => String(s || '').toLowerCase().replace(/\b(calgary|alberta|ab|canada|t\d[a-z]\s?\d[a-z]\d)\b/g, ' ').replace(/(unit|suite|bay|#)\s*[\w-]+/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(southeast)\b/g, 'se').replace(/\b(southwest)\b/g, 'sw').replace(/\b(northeast)\b/g, 'ne').replace(/\b(northwest)\b/g, 'nw').replace(/\b(street)\b/g, 'st').replace(/\b(avenue)\b/g, 'ave').replace(/\b(trail)\b/g, 'tr').replace(/\s+/g, ' ').trim();
const normN = s => String(s || '').toLowerCase().replace(/\((snow|landscaping)\)|\[[^\]]*\]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
function matchSites(jobs) {
  const sites = Object.values(X.sites()), byA = {}, byN = {};
  sites.forEach(s => { const a = normA(s.address); if (a) (byA[a] = byA[a] || []).push(s); const n = normN(s.name); if (n) byN[n] = s; });
  const loose = a => { const m = a.match(/^(\d+)\s+(.*)$/); return m ? sites.find(s => { const x = normA(s.address); return x.startsWith(m[1] + ' ') && x.includes(m[2].split(' ')[0]); }) : null; };
  for (const j of jobs) { const a = normA(j.a), hit = (byA[a] || [])[0] || byN[normN(j.j)] || (a && loose(a)); j.si = hit ? hit.id : ''; }
}

/* ---------- import ---------- */
function pickFiles() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.xlsx,.csv';
  inp.onchange = async () => { const fs = [...inp.files]; if (!fs.length) return; toast(`Reading ${fs.length} file${fs.length > 1 ? 's' : ''}…`);
    try { const tables = []; for (const f of fs) tables.push(/\.csv$/i.test(f.name) ? readCsv(await f.text()) : await readXlsx(f)); preview(fs.map(f => f.name), toJobs(tables)); }
    catch (e) { toast(errText(e), 'bad'); } };
  inp.click();
}
// Bring in jobs from a Job history file already in the LMN archive (Admin), instead of picking the file again.
function fromArchive() {
  const L = archSets('jobs');
  if (!L.length) return X.dialog('From LMN archive', '<p>No job history files in the LMN archive yet. Add them in <b>Admin → LMN archive (all records)</b>, then come back here.</p>', [{ label: 'OK', cls: 'primary' }]);
  X.dialog('From LMN archive', `<p class="small muted" style="margin-top:0">Pick a job history file. You choose the dates next, so only the jobs that matter for safety come into this list.</p>
    <table class="tbl"><tbody>${L.map(s => `<tr><td><b>${esc(s.name)}</b><div class="small muted">${s.n.toLocaleString()} rows${s.d0 ? ' · ' + esc(new Date(s.d0).toLocaleDateString('en-CA') + ' to ' + new Date(s.d1).toLocaleDateString('en-CA')) : ''}</div></td><td><button class="btn sm primary" type="button" data-jhar="${s.id}">Use</button></td></tr>`).join('')}</tbody></table>`, [{ label: 'Cancel' }]);
  $$('#dlgB [data-jhar]').forEach(b => b.onclick = async () => { const s = L.find(x => x.id === b.dataset.jhar); toast('Opening ' + s.name + '…');
    try { const rows = await loadRows(s.id); preview([s.name + ' (from the LMN archive)'], toJobs([[setCols(s.id), ...rows]])); } catch (e) { toast(errText(e), 'bad'); } });
}
const ymd = ms => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
function preview(names, { jobs, lines }) {
  if (!jobs.length) return toast('No LMN job lines found in those files (looking for StartDate and Address columns)', 'bad');
  matchSites(jobs);
  const have = new Set(allRows().map(r => r.i)), all = jobs.filter(j => !have.has(j.i));
  const lo = Math.min(...jobs.map(j => j.s)), hi = Math.max(...jobs.map(j => j.s)), yr = new Date().getFullYear();
  // Safety list = the COR audit year by default (Jan 1 to Dec 31 of this year), narrowed to the dates in the file.
  const f0 = ymd(Math.max(lo, new Date(yr, 0, 1).getTime())), f1 = ymd(Math.min(hi, new Date(yr, 11, 31).getTime()));
  const within = (v0, v1) => { const t0 = v0 ? new Date(v0 + 'T00:00').getTime() : 0, t1 = v1 ? new Date(v1 + 'T23:59:59').getTime() : Infinity; return all.filter(j => j.s >= t0 && j.s <= t1); };
  const pick = () => within($('#jhD0').value, $('#jhD1').value);
  const body = fresh => { const byM = {}; fresh.forEach(j => { const m = mOf(j.s); byM[m] = (byM[m] || 0) + 1; });
    const unm = {}; fresh.filter(j => !j.si).forEach(j => { const k = siteName(j) + ' · ' + j.a; unm[k] = (unm[k] || 0) + 1; });
    const unmL = Object.entries(unm).sort((a, b) => b[1] - a[1]);
    return `<p><b>${fresh.length.toLocaleString()} jobs to bring in</b> for those dates.</p>
    <table class="tbl"><thead><tr><th>Month</th><th>New jobs</th></tr></thead><tbody>${Object.keys(byM).sort().map(m => `<tr><td>${esc(mLabel(m))}</td><td>${byM[m]}</td></tr>`).join('')}</tbody></table>
    <p class="small">✅ ${fresh.length - fresh.filter(j => !j.si).length} matched to a site in the Address Book · ${unmL.length ? `⚠️ ${fresh.filter(j => !j.si).length} jobs at ${unmL.length} site${unmL.length > 1 ? 's' : ''} not matched (kept with LMN’s name and address)` : 'every job matched'}</p>
    ${unmL.length ? `<details><summary class="small">Sites not matched</summary><ul class="small">${unmL.map(([k, n]) => `<li>${esc(k)} (${n})</li>`).join('')}</ul></details>` : ''}
    <p class="small">${fresh.filter(j => j.o).length} filed under an older contract (marked, and left out of the counts unless you tick “Show older contracts”).</p>`; };
  const d = X.dialog('Add to LMN jobs (safety)', `<p class="small muted" style="margin-top:0">${names.map(esc).join(', ')}</p>
    <p class="small">${lines.toLocaleString()} LMN lines → ${jobs.length.toLocaleString()} jobs from ${esc(new Date(lo).toLocaleDateString('en-CA'))} to ${esc(new Date(hi).toLocaleDateString('en-CA'))}.${jobs.length - all.length ? ` ${jobs.length - all.length} already in this list: they’ll be skipped.` : ''}</p>
    <div class="row" style="gap:8px;flex-wrap:wrap"><label>Jobs from<input type="date" id="jhD0" value="${f0}"></label><label>to<input type="date" id="jhD1" value="${f1}"></label></div>
    <p class="small muted" style="margin:2px 0 8px">Starts at the COR audit year. Only these dates come into the safety list; the full file stays in the LMN archive.</p>
    <div id="jhPv">${body(within(f0, f1))}</div>
    <p class="small muted">Every job comes in as <b>Not checked</b> for FLHA. Mark it <b>Paper FLHA on file</b> only after you find its FLHA in the binder.</p>`,
    [{ label: 'Cancel' }, { label: 'Import these jobs', cls: 'primary', run: async d => { const fresh = pick(); if (!fresh.length) return toast('No new jobs for those dates', 'bad'); d.close(); await save(fresh); } }]);
  const re = () => { $('#jhPv').innerHTML = body(pick()); };
  $('#jhD0', d).onchange = re; $('#jhD1', d).onchange = re;
}
async function save(fresh) {
  const b = 'imp' + Date.now().toString(36), byM = {};
  fresh.forEach(j => (byM[mOf(j.s)] = byM[mOf(j.s)] || []).push({ ...j, b, fl: '' }));
  try { for (const [m, rs] of Object.entries(byM)) { const cur = (H.docs[m] && H.docs[m].rows) || []; await X.backend.set('jobhist/' + m, { rows: [...cur, ...rs].sort((a, c) => a.s - c.s), at: Date.now() }); }
    const bl = (H.docs._batches && H.docs._batches.list) || []; await X.backend.set('jobhist/_batches', { rows: [], list: [...bl, { b, n: fresh.length, at: Date.now(), by: X.me() }] });
    toast(`Imported ${fresh.length.toLocaleString()} jobs from LMN`); }
  catch (e) { toast(errText(e), 'bad'); }
}
async function undoBatch(b) {
  try { for (const [m, d] of Object.entries(H.docs)) { if (m === '_batches') continue; const keep = (d.rows || []).filter(r => r.b !== b); if (keep.length !== (d.rows || []).length) await (keep.length ? X.backend.set('jobhist/' + m, { rows: keep, at: Date.now() }) : X.backend.del('jobhist/' + m)); }
    await X.backend.set('jobhist/_batches', { rows: [], list: ((H.docs._batches || {}).list || []).filter(x => x.b !== b) }); toast('That import was removed'); }
  catch (e) { toast(errText(e), 'bad'); }
}
// FLHA status for picked jobs (after checking the binder).
async function setFl(ids, fl) {
  const set = new Set(ids), now = Date.now(); let n = 0;
  try { for (const [m, d] of Object.entries(H.docs)) { if (m === '_batches' || !(d.rows || []).some(r => set.has(r.i))) continue;
      await X.backend.set('jobhist/' + m, { rows: d.rows.map(r => set.has(r.i) ? (n++, { ...r, fl, fb: fl ? X.me() : '', fa: fl ? now : 0 }) : r), at: now }); }
    H.sel.clear(); toast(`${n} job${n === 1 ? '' : 's'}: ${FL[fl][0]}`); }
  catch (e) { toast(errText(e), 'bad'); }
}

/* ---------- the page ---------- */
function filtered() {
  const f = H.f, q = f.q.trim().toLowerCase();
  return allRows().filter(r => (f.old || !r.o) && (!f.m || mOf(r.s) === f.m) && (!f.fm || r.f === f.fm) && (!f.tk || r.t === f.tk) && (f.st === '' || f.st == null || (r.fl || '') === f.st.replace('x', ''))
    && (!q || [r.c, r.j, r.a, siteName(r), r.f, r.t, dShort(r.s), new Date(r.s).toLocaleDateString('en-CA', { month: 'long', day: 'numeric' }), new Date(r.s).toLocaleDateString('en-CA'), tkNo(r)].join(' | ').toLowerCase().includes(q))).sort((a, b) => a.s - b.s);
}
export function jobHistTab(p) {
  const rows = allRows(), cur = rows.filter(r => !r.o), owner = X.isOwner();
  const months = [...new Set(rows.map(r => mOf(r.s)))].sort(), fms = [...new Set(rows.map(r => r.f))].sort(), tks = [...new Set(rows.map(r => r.t))].sort();
  const sum = months.map(m => { const x = cur.filter(r => mOf(r.s) === m), pp = x.filter(r => r.fl === 'p').length, nn = x.filter(r => r.fl === 'n').length;
    return `<tr><td>${esc(mLabel(m))}</td><td class="n">${x.length}</td><td class="n">${pp}</td><td class="n">${nn}</td><td class="n">${x.length - pp - nn}</td><td class="n"><b>${x.length ? Math.round(pp / x.length * 100) : 0}%</b></td></tr>`; }).join('');
  const L = filtered(), show = L.slice(0, H.lim), bl = (H.docs._batches || {}).list || [];
  p.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><div><h2 style="margin:0">LMN jobs (safety)</h2>
      <p class="small muted" style="margin:2px 0 0">Safety list only: LMN jobs (usually the COR audit year), one line per job, to match against the FLHAs. The full LMN history is kept separately in Admin → LMN archive (all records). Read-only: no photos, signatures or app FLHA, and they aren’t used in dispatch, billing or crew reports.</p></div>
      ${owner ? '<div class="row" style="gap:6px"><button class="btn" type="button" id="jhArc">📚 From LMN archive</button><button class="btn primary" type="button" id="jhImp">⬆ Import LMN export</button></div>' : ''}</div>
    ${rows.length ? `<table class="tbl" style="margin-top:10px"><thead><tr><th>Month</th><th class="n">Jobs</th><th class="n">📄 Paper FLHA on file</th><th class="n">❌ No FLHA found</th><th class="n">Not checked</th><th class="n">Paper FLHA %</th></tr></thead><tbody>${sum}</tbody>
      <tfoot><tr><th>Total</th><th class="n">${cur.length}</th><th class="n">${cur.filter(r => r.fl === 'p').length}</th><th class="n">${cur.filter(r => r.fl === 'n').length}</th><th class="n">${cur.filter(r => !r.fl).length}</th><th class="n">${cur.length ? Math.round(cur.filter(r => r.fl === 'p').length / cur.length * 100) : 0}%</th></tr></tfoot></table>
      <p class="small muted">${rows.length - cur.length ? `Not counted: ${rows.length - cur.length} jobs filed under an older contract. ` : ''}${owner && bl.length ? `Imports: ${bl.map(x => `${x.n} jobs on ${esc(new Date(x.at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }))} <button class="link small" type="button" data-jhundo="${x.b}">remove</button>`).join(' · ')}` : ''}</p>`
      : `<p class="muted" style="margin-top:10px">Nothing imported yet.${owner ? ' Tap <b>Import LMN export</b> and pick the Job History Service Data files (.xlsx or .csv). You’ll see a preview before anything is saved.' : ''}</p>`}</div>
  ${rows.length ? `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end">
      <label>Month<select id="jhM"><option value="">All months</option>${months.map(m => `<option value="${m}" ${H.f.m === m ? 'selected' : ''}>${esc(mLabel(m))}</option>`).join('')}</select></label>
      <label class="grow">Search<input id="jhQ" type="search" value="${esc(H.f.q)}" placeholder="Site, client, date (e.g. May 5), foreman"></label>
      <label>Foreman<select id="jhF"><option value="">Everyone</option>${fms.map(x => `<option ${H.f.fm === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label>Task<select id="jhT"><option value="">All tasks</option>${tks.map(x => `<option ${H.f.tk === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label>FLHA<select id="jhS"><option value="">Any</option><option value="x" ${H.f.st === 'x' ? 'selected' : ''}>Not checked</option><option value="p" ${H.f.st === 'p' ? 'selected' : ''}>Paper FLHA on file</option><option value="n" ${H.f.st === 'n' ? 'selected' : ''}>No FLHA found</option></select></label>
      <label class="chk" style="padding-bottom:10px"><input type="checkbox" id="jhO" ${H.f.old ? 'checked' : ''} style="width:auto"> Show older contracts</label></div>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0 4px;align-items:center"><b>${L.length.toLocaleString()} job${L.length === 1 ? '' : 's'}</b>
      <button class="btn sm" type="button" id="jhPrint">🖨 Print this list</button>
      <span class="small muted" style="margin-left:auto">${H.sel.size ? `${H.sel.size} picked: ` : 'Tick jobs you’ve matched to the binder, then: '}</span>
      <button class="btn sm" type="button" data-jhset="p" ${H.sel.size ? '' : 'disabled'}>📄 Paper FLHA on file</button><button class="btn sm" type="button" data-jhset="n" ${H.sel.size ? '' : 'disabled'}>❌ No FLHA found</button><button class="btn sm" type="button" data-jhset="" ${H.sel.size ? '' : 'disabled'}>Not checked</button></div>
    <div style="overflow-x:auto"><table class="tbl jhl"><thead><tr><th><input type="checkbox" id="jhAll" style="width:auto" title="Pick all shown"></th><th>Date</th><th>Time</th><th>Site</th><th>Task</th><th>Foreman</th><th>FLHA</th><th></th></tr></thead><tbody>
      ${show.map(r => `<tr><td><input type="checkbox" data-jhs="${esc(r.i)}" ${H.sel.has(r.i) ? 'checked' : ''} style="width:auto"></td><td>${esc(dShort(r.s))}</td><td>${esc(t12(r.s))}${r.e ? '–' + esc(t12(r.e)) : ''}</td>
        <td><b>${esc(siteName(r))}</b>${r.o ? ' <span class="tag amber">older contract</span>' : ''}${r.si ? '' : ' <span class="tag" title="Not matched to the Address Book">no match</span>'}<div class="small muted">${esc(r.c)}</div></td><td>${esc(r.t)}</td><td>${esc(r.f)}</td>
        <td><span class="tag ${FL[r.fl || ''][1]}">${FL[r.fl || ''][0]}</span></td><td><button class="link" type="button" data-jht="${esc(r.i)}">${esc(tkNo(r))}</button></td></tr>`).join('')}</tbody></table></div>
    ${L.length > show.length ? `<p class="small"><button class="link" type="button" id="jhMore">Show more (${(L.length - show.length).toLocaleString()} left)</button> or narrow the filters.</p>` : ''}</div>` : ''}`;
  const on = (id, ev, fn) => { const el = $(id, p); if (el) el[ev] = fn; };
  on('#jhImp', 'onclick', pickFiles); on('#jhArc', 'onclick', fromArchive);
  // Redraw this page right away: the office app's normal redraw waits while a box or list is still selected, so filters would look stuck.
  const redo = keep => { jobHistTab(p); if (keep) { const el = $(keep, p); if (el) { el.focus(); if (el.setSelectionRange && el.value != null) try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } } };
  const fset = (k, v) => { H.f[k] = v; H.lim = 300; H.sel.clear(); redo(); };
  on('#jhM', 'onchange', e => fset('m', e.target.value)); on('#jhF', 'onchange', e => fset('fm', e.target.value)); on('#jhT', 'onchange', e => fset('tk', e.target.value));
  on('#jhS', 'onchange', e => fset('st', e.target.value)); on('#jhO', 'onchange', e => fset('old', e.target.checked));
  let tq; on('#jhQ', 'oninput', e => { clearTimeout(tq); tq = setTimeout(() => { H.f.q = e.target.value; H.lim = 300; H.sel.clear(); redo('#jhQ'); }, 350); });
  on('#jhMore', 'onclick', () => { H.lim += 500; redo(); });
  on('#jhAll', 'onchange', e => { show.forEach(r => e.target.checked ? H.sel.add(r.i) : H.sel.delete(r.i)); redo(); });
  on('#jhPrint', 'onclick', () => printList(L));
  $$('[data-jhs]', p).forEach(c => c.onchange = () => { c.checked ? H.sel.add(c.dataset.jhs) : H.sel.delete(c.dataset.jhs); const y = window.scrollY; redo(); window.scrollTo(0, y); });
  $$('[data-jhset]', p).forEach(b => b.onclick = () => { const ids = [...H.sel], fl = b.dataset.jhset;
    X.dialog('Set FLHA status', `<p>Mark <b>${ids.length} job${ids.length === 1 ? '' : 's'}</b> as <b>${FL[fl][0]}</b>?</p>${fl === 'p' ? '<p class="small">Only for jobs whose paper FLHA you’ve found in the binder (same date, site and crew). An auditor can ask to see any of them.</p>' : ''}`,
      [{ label: 'Cancel' }, { label: 'Yes, mark them', cls: 'primary', run: d => { d.close(); setFl(ids, fl); } }]); });
  $$('[data-jht]', p).forEach(b => b.onclick = () => ticket(allRows().find(r => r.i === b.dataset.jht)));
  $$('[data-jhundo]', p).forEach(b => b.onclick = () => X.dialog('Remove this import?', '<p>Every job from that import comes out of Job history, including any FLHA status set on them. You can import the files again after.</p>',
    [{ label: 'Cancel' }, { label: 'Remove', cls: 'danger', two: 'Tap again to remove', run: d => { d.close(); undoBatch(b.dataset.jhundo); } }]));
}
const tkBody = r => `<div class="banner warn small" style="margin:0 0 10px">Imported from LMN: no photos, signatures or app FLHA. LMN job ${esc(r.i)}.</div>
  <div class="kv">${[['Ticket', tkNo(r)], ['Date', dShort(r.s)], ['Start', t12(r.s)], ['End', r.e ? t12(r.e) : '–'], ['Time on site', r.e ? Math.round((r.e - r.s) / 6e4) + ' min' : '–'], ['Client', r.c], ['Site', siteName(r)], ['Address', r.a], ['LMN jobsite', r.j || '–'], ['Task', r.t], ['Foreman', r.f], ['Services', r.v || '–'], ['FLHA', FL[r.fl || ''][0] + (r.fl && r.fb ? ` (${X.pname(r.fb)}, ${new Date(r.fa).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })})` : '')]]
    .map(([k, v]) => `<div><span>${esc(k)}</span>${esc(v)}</div>`).join('')}</div>`;
function ticket(r) {
  if (!r) return;
  X.dialog(`${tkNo(r)} · ${siteName(r)}`, `<style>#dlgB .kv{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px}#dlgB .kv div{border-bottom:1px solid var(--line);padding:4px 0}#dlgB .kv span{display:block;font-size:12px;color:var(--muted)}</style>${tkBody(r)}`,
    [{ label: '🖨 Print', run: () => pkPrint(tkNo(r), `<section class="pg">${pkHeader('Field ticket (LMN history)', esc(tkNo(r) + ' · ' + dShort(r.s)))}${tkBody(r)}</section>`) }, { label: 'Close', cls: 'primary' }]);
}
function printList(L) {
  const f = H.f, sub = [f.m ? mLabel(f.m) : 'All months', f.q && `“${f.q}”`, f.fm, f.tk, f.st && FL[f.st.replace('x', '')][0]].filter(Boolean).join(' · ');
  pkPrint('Job history (LMN)', `<section class="pg">${pkHeader('Job history (LMN)', esc(sub + ' · ' + L.length + ' jobs'))}
    <table><thead><tr><th>#</th><th>Date</th><th>Time</th><th>Site</th><th>Task</th><th>Foreman</th><th>Services</th><th>FLHA</th></tr></thead><tbody>
    ${L.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(new Date(r.s).toLocaleDateString('en-CA'))}</td><td>${esc(t12(r.s))}</td><td>${esc(siteName(r))}${r.o ? ' (older contract)' : ''}</td><td>${esc(r.t)}</td><td>${esc(r.f)}</td><td>${esc(r.v)}</td><td>${esc(FL[r.fl || ''][0])}</td></tr>`).join('')}</tbody></table>
    <p style="font-size:10px;color:#4a5a68">Imported from LMN: no photos, signatures or app FLHA. FLHA status is set by the office after checking the paper binder.</p></section>`, { landscape: true });
}
