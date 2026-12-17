// GPS Police → HL app: unit km and engine hours.
// Runs on GitHub (see .github/workflows/gps-sync.yml). The GPS Police Application Key comes from the repo secret GPS_TOKEN
// and is never printed. MODE=dry (default) only looks and writes a summary to gps/last-run.json (no keys, no tokens).
// MODE=live also updates the units in Firestore (needs the FIREBASE_SA secret), only ever raising km / hours.
import fs from 'node:fs';

const BASE = 'https://locate.gpspolice.com/api/v1.3';
const TOKEN = process.env.GPS_TOKEN || '';
const MODE = (process.env.MODE || 'dry').toLowerCase();
const out = { at: new Date().toISOString(), mode: MODE, ok: false, steps: [] };
const note = (s, x) => { out.steps.push(x === undefined ? s : { [s]: x }); console.log(s, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); };
const save = () => fs.writeFileSync('gps/last-run.json', JSON.stringify(out, null, 2));

async function api(path, params = {}) {
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { 'X-Auth-Token': TOKEN, Accept: 'application/json', 'Locate-Accept-Language': 'en' } });
  const txt = await r.text(); let body = null; try { body = JSON.parse(txt); } catch (e) { body = txt.slice(0, 300); }
  return { status: r.status, body };
}
// Shape of a response without its values (so the log shows structure, not data).
const shape = (x, d = 0) => d > 3 ? typeof x : Array.isArray(x) ? [x.length ? shape(x[0], d + 1) : 'empty'] : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).slice(0, 40).map(([k, v]) => [k, shape(v, d + 1)])) : typeof x;
const listOf = b => Array.isArray(b) ? b : Array.isArray(b?.data) ? b.data : Array.isArray(b?.items) ? b.items : Array.isArray(b?.equipment) ? b.equipment : Array.isArray(b?.results) ? b.results : [];
// Our unit code from the GPS name, e.g. "2011 F450-Sand/Water Truck (HV-004)" → HV-004
const unitOf = name => { const m = String(name || '').match(/\(([A-Z]{1,4}-?\d{1,4}[A-Z]?)\)/i) || String(name || '').match(/\b([A-Z]{1,4}-\d{1,4}[A-Z]?)\b/); return m ? m[1].toUpperCase() : null; };
const num = v => v == null || v === '' ? null : isFinite(+v) ? +v : null;

async function main() {
  if (!TOKEN) { note('No GPS_TOKEN secret set'); return; }
  // 1) equipment list
  const eq = []; let page = 1;
  for (; page <= 20; page++) {
    const r = await api('/equipment', { page, per_page: 100 });
    if (page === 1) note('equipment status', r.status), note('equipment shape', shape(r.body));
    if (r.status !== 200) { note('equipment error', typeof r.body === 'string' ? r.body : shape(r.body)); return; }
    const l = listOf(r.body); eq.push(...l); if (l.length < 100) break;
  }
  const units = eq.map(e => ({ id: e.id, name: e.name || e.title || e.label, unit: unitOf(e.name || e.title || e.label) }));
  note('equipment count', units.length);
  note('equipment names', units.map(u => `${u.name} → ${u.unit || '?'}`));
  // 2) metrics (odometer, engine hours) for today, first few units in dry mode to learn the shape
  const today = new Date(), start = new Date(today.getTime() - 864e5);
  const fmt = d => d.toISOString().slice(0, 10);
  const metrics = {};
  const tryUnits = MODE === 'dry' ? units.slice(0, 3) : units;
  for (const u of tryUnits) {
    const r = await api('/equipment/metrics', { 'filters[equipment_id]': u.id, 'filters[start_date]': fmt(start), 'filters[end_date]': fmt(today) });
    if (!Object.keys(metrics).length) note('metrics status', r.status), note('metrics shape', shape(r.body)), note('metrics sample', r.body && typeof r.body === 'object' ? JSON.stringify(r.body).slice(0, 600) : r.body);
    metrics[u.id] = r.body;
  }
  out.ok = true;
  // 3) live mode: write to Firestore (added once the dry run shows the metric fields)
  if (MODE === 'live') note('live writing not enabled yet');
}
main().catch(e => note('error', String(e && e.message || e))).finally(save);
