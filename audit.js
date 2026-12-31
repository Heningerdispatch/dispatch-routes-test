// Audit trail for the office app: who created or changed what, and when.
// installAudit() wraps the office app's backend once. Every save to a watched collection then:
//   - stamps createdAt / createdBy on new records and updatedAt / updatedBy on every change
//   - adds one entry to auditlog/{id} = { at, by, kind, rid, name, act: 'created' | 'changed' | 'deleted', ch: [{ f, a, b }] }
//     (f = field, a = before, b = after, as readable text). Entries are never edited or deleted (database rules).
// The save itself never waits on or fails because of the log. The crew app isn't wrapped: its punches and forms are their own record.
import { $, $$, esc, toast, errText } from './common.js';

let X = null;
export const KIND = { people: 'Employee', punches: 'Time clock punch', sites: 'Site', routes: 'Route', contracts: 'Contract' };
const KINDS_P = { people: 'Employees', punches: 'Time clock punches', sites: 'Sites', routes: 'Routes', contracts: 'Contracts' };
const STAMP = new Set(['createdAt', 'createdBy', 'updatedAt', 'updatedBy']);
// Fields that change on their own or are internal (not worth a log line).
const SKIP = { people: ['lastSeen', 'seenAt', 'appV', 'welcome', 'actLog', 'onBy', 'onAt', 'offBy', 'offAt', 'pinV', 'gen', 'pinLen'], sites: ['mapAt', 'mapN', 'mapNames', 'q', 'pinOkAt', 'dupOkWith'],
  routes: [], punches: ['edits', 'selfie', 'inGeo', 'outGeo', 'inM', 'outM'], contracts: ['log', 'inv', 'docs'] };
// Readable names for fields people will look for. Anything else shows its own name.
const LABEL = { name: 'Name', group: 'Group', role: 'Office or crew', active: 'Active', position: 'Position', phone: 'Work phone', contactEmail: 'Email', email: 'Office login email', pinUid: 'Crew app PIN', pinSetMs: 'PIN set', emailUid: 'Office login',
  'extra.shop': 'Work orders & shop time', 'extra.qc': 'Quality checks', 'time.hired': 'Hire date', 'time.pay': 'Hourly / salary', 'time.clock': 'Uses the time clock', 'time.sickHrs': 'Paid sick hours a year', 'time.orient': 'Safety orientation', 'time.ot': 'Overtime paid as', 'time.sched': 'Work schedule', 'time.bankStart': 'Banked hours to start', 'time.bankAsOf': 'Banked hours as of', 'time.vacHrs': 'Vacation hours', 'time.statOk': 'Stat holiday pay', 'time.qbName': 'QuickBooks name', 'time.noGate': 'Clock in without the shop check', onWhy: 'Reason (made active)', offWhy: 'Reason (made inactive)',
  inMs: 'Clock-in', outMs: 'Clock-out', payIn: 'Paid from', status: 'Status', personId: 'Employee', src: 'Made by',
  address: 'Address', jobCode: 'Job code', billTo: 'Bill to', notes: 'Notes', lat: 'Pin', lon: 'Pin', priority: 'Priority site', archived: 'Archived', onCall: 'On call', startsOn: 'Starts on',
  label: 'Route name', plan: 'Route type', members: 'Crew', crewLabel: 'Crew', machine: 'Machine', hidden: 'Hidden from crews', color: 'Colour', order: 'Order', stops: 'Stops',
  monthly: 'Monthly', type: 'Contract type', start: 'Start', end: 'End', trigger: 'Trigger', drawDown: 'Draw-down retainer', voided: 'Voided', voidWhy: 'Void reason', siteIds: 'Sites', customer: 'Customer' };
const MS_F = /(Ms|At|On)$/;
const plain = v => v && typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype);
const dt = ms => new Date(ms).toLocaleString('en-CA', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
function show(kind, f, v) {
  if (v == null || v === '') return '–';
  if (v && typeof v === 'object' && !plain(v)) return '(time saved)';
  if (/Uid$/.test(f)) return v ? 'set' : '–';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (f === 'personId' || f === 'members') return (Array.isArray(v) ? v : [v]).map(id => X.pname(id)).join(', ');
  if (f === 'group' && X.groupName) return X.groupName(v);
  if (typeof v === 'number' && MS_F.test(f) && v > 1e12) return dt(v);
  if (f === 'siteIds' || f === 'stops') return (Array.isArray(v) ? v : []).map(x => siteN(typeof x === 'string' ? x : x.siteId)).join(', ');
  if (Array.isArray(v)) return v.map(x => plain(x) ? JSON.stringify(x) : String(x)).join(', ');
  if (plain(v)) return JSON.stringify(v);
  const s = String(v); return s.length > 140 ? s.slice(0, 137) + '…' : s;
}
const siteN = id => ((X.sites()[id] || {}).name) || id;
// Flatten one level (time.hired, extra.shop) so a change inside a map shows as its own line.
const flat = o => { const out = {}; for (const [k, v] of Object.entries(o || {})) { if (STAMP.has(k)) continue; if (plain(v) && !Array.isArray(v) && ['time', 'extra', 'svc'].includes(k)) for (const [k2, v2] of Object.entries(v)) out[k + '.' + k2] = v2; else out[k] = v; } return out; };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
function diff(kind, before, after) {
  const A = flat(before), B = flat(after), skip = new Set(SKIP[kind] || []), ch = [];
  for (const f of new Set([...Object.keys(A), ...Object.keys(B)])) {
    if (skip.has(f) || skip.has(f.split('.')[0]) || same(A[f], B[f])) continue;
    if (A[f] == null && (B[f] == null || B[f] === '' || B[f] === 0 || B[f] === false)) continue;   // a blank default filled in, not a real change
    if (f === 'stops') { // say which sites came on or off, not the whole list
      const ia = (A[f] || []).map(x => x.siteId), ib = (B[f] || []).map(x => x.siteId), add = ib.filter(x => !ia.includes(x)), rem = ia.filter(x => !ib.includes(x));
      if (add.length) ch.push({ f: 'Stop added', a: '', b: add.map(siteN).join(', ') }); if (rem.length) ch.push({ f: 'Stop taken off', a: '', b: rem.map(siteN).join(', ') });
      if (!add.length && !rem.length) ch.push({ f: 'Stops', a: '', b: ia.join() === ib.join() ? 'hours changed' : 'order changed' }); continue; }
    if (f === 'lon' && ch.some(c => c.f === 'Pin')) continue;
    ch.push({ f: LABEL[f] || f, a: f === 'lat' ? (A.lat != null ? `${A.lat}, ${A.lon}` : '–') : show(kind, f, A[f]), b: f === 'lat' ? (B.lat != null ? `${B.lat}, ${B.lon}` : '–') : show(kind, f, B[f]) });
  }
  return ch;
}
const nameOf = (kind, id, d) => { d = d || {}; if (kind === 'routes') return d.label || id; if (kind === 'punches') return `${X.pname(d.personId)} · ${d.inMs ? dt(d.payIn || d.inMs) : ''}`; return d.name || id; };
// What a write does to a record (dotted update keys like 'time.hired' too).
function applied(before, op, data, merge) {
  if (op === 'delete') return null;
  if (op === 'set' && !merge) return { ...data };
  const out = JSON.parse(JSON.stringify(before || {}));
  for (const [k, v] of Object.entries(data || {})) { if (k.includes('.')) { const [a, b] = k.split('.'); out[a] = { ...(out[a] || {}), [b]: v }; }
    else if (op === 'set' && plain(v) && !Array.isArray(v) && plain(out[k]) && !Array.isArray(out[k])) out[k] = { ...out[k], ...v }; else out[k] = v; }
  return out;
}
async function before(path) {
  const [kind, id] = path.split('/'), c = X.cache(kind, id); if (c !== undefined) return c;
  try { return await X.orig.get(path); } catch (e) { return null; }
}
const watched = path => { const p = String(path || '').split('/'); return p.length === 2 && KIND[p[0]] ? p[0] : ''; };

export function installAudit(be, ctx) {
  if (be._audit) return; be._audit = true;
  X = { ...ctx, orig_list: be.list.bind(be), orig: { get: be.get.bind(be), set: be.set.bind(be), update: be.update.bind(be), del: be.del.bind(be), batch: be.batch.bind(be) }, be };
  const prep = async ops => {   // stamps + before copies, in the same shape as batch ops
    const now = Date.now(), me = X.me(), out = [];
    for (const o of ops) { const kind = watched(o.path); if (!kind) { out.push({ o }); continue; }
      const b = await before(o.path), d = { ...(o.data || {}) };
      if (o.op !== 'delete') { if (!b) Object.assign(d, { createdAt: now, createdBy: me }); else if (o.op === 'set' && !o.merge) Object.assign(d, { createdAt: b.createdAt || null, createdBy: b.createdBy || null }); Object.assign(d, { updatedAt: now, updatedBy: me }); }
      out.push({ o: o.op === 'delete' ? o : { ...o, data: d }, kind, b }); }
    return out;
  };
  const log = list => { for (const x of list) { if (!x.kind) continue;
      const id = x.o.path.split('/')[1], aft = applied(x.b, x.o.op, x.o.data, x.o.merge), act = !aft ? 'deleted' : !x.b ? 'created' : 'changed';
      const ch = act === 'changed' ? diff(x.kind, x.b, aft) : act === 'created' ? diff(x.kind, {}, aft).filter(c => c.b !== '–').slice(0, 12) : [];
      if (act === 'changed' && !ch.length) continue;
      X.orig.set('auditlog/' + be.newId('auditlog'), { at: Date.now(), by: X.me(), kind: x.kind, rid: id, name: nameOf(x.kind, id, aft || x.b), act, ch }).catch(() => {}); } };
  be.set = async (path, data, opts) => { if (!watched(path)) return X.orig.set(path, data, opts); const [x] = await prep([{ op: 'set', path, data, merge: !!(opts && opts.merge) }]); const r = await X.orig.set(path, x.o.data, opts); log([x]); return r; };
  be.update = async (path, data) => { if (!watched(path)) return X.orig.update(path, data); const [x] = await prep([{ op: 'update', path, data }]); const r = await X.orig.update(path, x.o.data); log([x]); return r; };
  be.del = async path => { if (!watched(path)) return X.orig.del(path); const [x] = await prep([{ op: 'delete', path }]); const r = await X.orig.del(path); log([x]); return r; };
  be.batch = async ops => { if (!ops.some(o => watched(o.path))) return X.orig.batch(ops); const xs = await prep(ops); const r = await X.orig.batch(xs.map(x => x.o)); log(xs); return r; };
}

/* ---------- reading the log ---------- */
const ACT = { created: ['Created', 'green'], changed: ['Changed', 'blue'], deleted: ['Deleted', 'red'] };
const entryHTML = (e, withRec) => `<tr><td class="small" style="white-space:nowrap">${esc(dt(e.at))}</td><td class="small">${esc(X.pname(e.by))}</td>
  ${withRec ? `<td class="small"><span class="muted">${esc(KIND[e.kind] || e.kind)}</span><div><b>${esc(e.name || e.rid)}</b></div></td>` : ''}<td><span class="tag ${ACT[e.act][1]}">${ACT[e.act][0]}</span></td>
  <td class="small">${(e.ch || []).map(c => `<div><b>${esc(c.f)}</b>: ${c.a && c.a !== '–' ? `<s class="muted">${esc(c.a)}</s> → ` : ''}${esc(c.b || '–')}</div>`).join('')}${e.note ? `<div class="muted">${esc(e.note)}</div>` : ''}</td></tr>`;
// History of one record (newest first). Older records only have history from when this started.
export async function openHistory(kind, id, title, extraHTML = '') {
  if (!X) return;
  let L = []; try { L = (await X.orig_list('auditlog', [['rid', '==', id]])).filter(e => e.kind === kind).sort((a, b) => b.at - a.at); } catch (e) { return toast(errText(e), 'bad'); }
  const box = $('#ahBox') || document.createElement('dialog'); box.id = 'ahBox'; box.style.width = 'min(860px, 96vw)';
  box.innerHTML = `<div class="dh" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>🕘 History: ${esc(title)}</span><button class="btn sm" type="button" data-ahx>Close</button></div>
    <div class="db">${extraHTML}${L.length ? `<table class="tbl"><tbody>${L.map(e => entryHTML(e, false)).join('')}</tbody></table>` : '<p class="muted">No changes recorded yet. Changes are recorded from Dec 31, 2026 on.</p>'}</div>`;
  if (!box.parentNode) document.body.appendChild(box); $('[data-ahx]', box).onclick = () => box.close(); box.showModal();
}
export const histBtn = (kind, id) => `<button class="btn sm" type="button" data-ahist="${esc(kind)}|${esc(id)}">🕘 History</button>`;
// Created line for a record, e.g. "Added Dec 31, 2026 by Jody". Older records: best guess from what they carry, labelled as such.
export function createdText(d, guess) {
  if (d && d.createdAt) return `Added ${dt(d.createdAt)}${d.createdBy ? ' by ' + X.pname(d.createdBy) : ''}`;
  return guess ? `First seen ${new Date(guess).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })} (before the app recorded this; best guess)` : 'Added before the app recorded this';
}

/* ---------- Admin → Audit log (Jody only) ---------- */
const AL = { days: 30, kind: '', who: '', q: '', rows: [], loaded: 0, lim: 300 };
export async function auditTab(p) {
  if (!X.isJody()) { p.innerHTML = '<div class="card"><p class="muted">Only Jody can see the audit log.</p></div>'; return; }
  const since = Date.now() - AL.days * 864e5;
  if (AL.loaded !== since - (since % 6e4)) { p.innerHTML = '<div class="card"><p class="muted">Loading the audit log…</p></div>';
    try { AL.rows = (await X.orig_list('auditlog', [['at', '>=', since]])).sort((a, b) => b.at - a.at); AL.loaded = since - (since % 6e4); } catch (e) { p.innerHTML = `<div class="card"><p class="bad">${esc(errText(e))}</p></div>`; return; } }
  const q = AL.q.trim().toLowerCase(), ppl = [...new Set(AL.rows.map(e => e.by))];
  const L = AL.rows.filter(e => (!AL.kind || e.kind === AL.kind) && (!AL.who || e.by === AL.who) && (!q || [e.name, X.pname(e.by), KIND[e.kind], ...(e.ch || []).flatMap(c => [c.f, c.a, c.b])].join(' ').toLowerCase().includes(q)));
  p.innerHTML = `<div class="card"><h2 style="margin:0">Audit log</h2><p class="small muted" style="margin:2px 0 10px">Every change made in the office app to employees, time clock punches, sites, routes and contracts: who, when, and what it was before. Nothing here can be edited or deleted. Recorded from Dec 31, 2026 on.</p>
    <div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end">
      <label>Period<select id="alD">${[[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last year'], [3650, 'Everything']].map(([d, l]) => `<option value="${d}" ${AL.days === d ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>What<select id="alK"><option value="">Everything</option>${Object.entries(KINDS_P).map(([k, l]) => `<option value="${k}" ${AL.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Who<select id="alW"><option value="">Anyone</option>${ppl.map(id => `<option value="${esc(id)}" ${AL.who === id ? 'selected' : ''}>${esc(X.pname(id))}</option>`).join('')}</select></label>
      <label class="grow">Search<input id="alQ" type="search" value="${esc(AL.q)}" placeholder="Name, field, value"></label>
      <button class="btn sm" type="button" id="alP">🖨 Print</button></div>
    <p class="small"><b>${L.length.toLocaleString()}</b> change${L.length === 1 ? '' : 's'}</p>
    <div style="overflow-x:auto"><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>Record</th><th></th><th>What changed</th></tr></thead><tbody>${L.slice(0, AL.lim).map(e => entryHTML(e, true)).join('')}</tbody></table></div>
    ${L.length > AL.lim ? `<button class="link small" type="button" id="alM">Show more (${(L.length - AL.lim).toLocaleString()} left)</button>` : ''}</div>`;
  const re = () => auditTab(p);
  $('#alD', p).onchange = e => { AL.days = +e.target.value; AL.loaded = 0; re(); };
  $('#alK', p).onchange = e => { AL.kind = e.target.value; re(); }; $('#alW', p).onchange = e => { AL.who = e.target.value; re(); };
  let t; $('#alQ', p).oninput = e => { clearTimeout(t); t = setTimeout(() => { AL.q = e.target.value; re(); const n = $('#alQ', p); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 350); };
  const m = $('#alM', p); if (m) m.onclick = () => { AL.lim += 500; re(); };
  $('#alP', p).onclick = () => { const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print', 'bad');
    w.document.write(`<title>Audit log</title><style>body{font:12px system-ui;margin:20px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccc;padding:4px;text-align:left;vertical-align:top}s{color:#888}.tag{font-weight:600}</style><h2>Heninger Landscaping · Audit log</h2><p>${L.length} changes · last ${AL.days} days · printed ${esc(dt(Date.now()))}</p><table><thead><tr><th>When</th><th>Who</th><th>Record</th><th></th><th>What changed</th></tr></thead><tbody>${L.map(e => entryHTML(e, true)).join('')}</tbody></table>`);
    w.document.close(); w.focus(); w.print(); };
}
// History buttons anywhere in the office app (they carry data-ahist="kind|id").
export function wireHistory(root) {
  $$('[data-ahist]', root || document).forEach(b => b.onclick = () => { const [k, id] = b.dataset.ahist.split('|'); openHistory(k, id, nameOf(k, id, X.cache(k, id) || {})); });
}
