// GPS Police → HL app: unit km and engine hours.
// Runs on GitHub (see .github/workflows/gps-sync.yml). The GPS Police Application Key comes from the repo secret GPS_TOKEN
// and is never printed. MODE=dry (default) only looks and writes a summary to gps/last-run.json (no keys, no tokens).
// MODE=live also updates the units in Firestore (needs the FIREBASE_SA secret), only ever raising km / hours.
import fs from 'node:fs';

const BASE = 'https://locate.gpspolice.com/api/v1.3';
const APP_KEY = process.env.GPS_TOKEN || '';            // the Application Key: sent as the "device token" when signing in
const EMAIL = process.env.GPS_EMAIL || '', PASS = process.env.GPS_PASSWORD || '';   // a GPS Police user just for this job
let TOKEN = '', SETCOOKIE = '', DEVTOK = '', AUTHHOW = 'header';                                            // the session token sign-in gives back (X-Auth-Token)
const MODE = (process.env.MODE || 'dry').toLowerCase();
const out = { at: new Date().toISOString(), mode: MODE, ok: false, steps: [] };
const note = (s, x) => { out.steps.push(x === undefined ? s : { [s]: x }); console.log(s, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); };
const save = () => fs.writeFileSync('gps/last-run.json', JSON.stringify(out, null, 2));

// GPS Police signs in a "device": registered once with the Application Key, its device token is kept in GitHub's
// private job cache (.gps-device, never committed or printed) and reused every run.
const DEV_FILE = '.gps-device';
async function deviceToken() {
  try { const t = fs.readFileSync(DEV_FILE, 'utf8').trim(); if (t) { note('device', 'reused'); return t; } } catch (e) {}
  const r = await fetch(BASE + '/api_devices', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Locate-Accept-Language': 'en' }, body: JSON.stringify({ title: 'HL App sync (GitHub)', application_key: APP_KEY, detail: { app: 'HL app', by: 'gps-sync' } }) });
  const txt = await r.text(); let b = null; try { b = JSON.parse(txt); } catch (e) {}
  note('device create status', r.status); note('device reply shape', shape(b));
  if (r.status >= 300) { note('device message', b && (b.error || b.message || b.errors) || txt.slice(0, 200)); return ''; }
  const find = o => { if (!o || typeof o !== 'object') return null; for (const [k, v] of Object.entries(o)) { if (/^(token|device_token|access_token|key)$/i.test(k) && typeof v === 'string' && v.length > 10) return v; if (v && typeof v === 'object') { const f = find(v); if (f) return f; } } return null; };
  const t = find(b) || ''; if (t) fs.writeFileSync(DEV_FILE, t); note('device token found', !!t); return t;
}
// Sign in once per run: email + password + the device token → session token. Nothing secret is logged.
async function signIn() {
  DEVTOK = await deviceToken(); const DEV = DEVTOK; if (!DEV) return false;
  const r = await fetch(BASE + '/users/sign_in', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Locate-Accept-Language': 'en' }, body: JSON.stringify({ email: EMAIL, password: PASS, token: DEV, mfa_supported: false }) });
  const txt = await r.text(); let b = null; try { b = JSON.parse(txt); } catch (e) {}
  note('sign-in status', r.status);
  const hdr = r.headers.get('x-auth-token') || r.headers.get('authorization');
  note('sign-in header names', [...r.headers.keys()]);
  const hv = {}; for (const [k, v] of r.headers) if (/token|auth|session|cookie/i.test(k)) hv[k] = (v || '').length; note('token-ish header lengths', hv);
  SETCOOKIE = (r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')]).filter(Boolean).map(c => c.split(';')[0]).join('; ');
  const find = o => { if (!o || typeof o !== 'object') return null; for (const [k, v] of Object.entries(o)) { if (/^(auth_token|x-auth-token|access_token|token|session_token|jwt)$/i.test(k) && typeof v === 'string' && v.length > 15) return v; if (v && typeof v === 'object') { const f = find(v); if (f) return f; } } return null; };
  TOKEN = (b && b.user && b.user.token) || find(b) || hdr || '';
  note('session token from', b && b.user && b.user.token ? 'user.token' : hdr ? 'header' : 'other');
  if (r.status === 401 && /device/i.test(JSON.stringify(b || ''))) { try { fs.unlinkSync(DEV_FILE); } catch (e) {} }   // a stale device: register a new one next run
  note('sign-in reply shape', shape(b)); if (r.status >= 300) note('sign-in message', b && (b.error || b.message || b.errors) || txt.slice(0, 200));
  note('session token found', !!TOKEN);
  if (b && b.user) note('user status / role', { status: b.user.status && b.user.status.name, role: b.user.frontend_role && b.user.frontend_role.name, token_len: (b.user.token || '').length });
  // Which token does GPS Police want in X-Auth-Token? Try each on current_user and keep the one that works.
  const tries = [];
  for (const [lab, tok] of [['user', TOKEN], ['device', DEVTOK]]) for (const how of ['header', 'q-token', 'q-auth_token', 'bearer', 'both']) tries.push([lab, tok, how]);
  for (const [lab, tok, how] of tries) {
    const u = new URL(BASE + '/users/current_user'); const h = { Accept: 'application/json', 'Locate-Accept-Language': 'en' };
    if (how === 'header') h['X-Auth-Token'] = tok; if (how === 'q-token') u.searchParams.set('token', tok); if (how === 'q-auth_token') u.searchParams.set('auth_token', tok);
    if (how === 'bearer') h.Authorization = 'Bearer ' + tok; if (how === 'both') { h['X-Auth-Token'] = TOKEN; h['X-Device-Token'] = DEVTOK; }
    const r2 = await fetch(u, { headers: h }); let m = ''; try { const jb = await r2.json(); m = jb.error || jb.message || (jb.user ? 'user ok' : ''); } catch (e) {}
    note(`current_user ${lab} ${how}`, `${r2.status} ${m}`); if (r2.status === 200) { note('WORKS', `${lab} ${how}`); AUTHHOW = how; TOKEN = tok; break; }
  }
  for (const path of ['/users/current_user', '/equipment/simplified_list', '/accounts']) { const t = await api(path); note('check ' + path, { status: t.status, msg: t.body && (t.body.error || t.body.message), shape: t.status === 200 ? shape(t.body) : undefined }); }
  return !!TOKEN;
}
async function api(path, params = {}) {
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, v);
  let r = await fetch(u, { headers: { 'X-Auth-Token': TOKEN, Accept: 'application/json', 'Locate-Accept-Language': 'en' } });
  if (r.status === 401 && SETCOOKIE) { const r3 = await fetch(u, { headers: { Cookie: SETCOOKIE, 'X-Auth-Token': TOKEN, Accept: 'application/json', 'Locate-Accept-Language': 'en' } }); if (r3.status !== 401) { note('auth works with', 'cookie'); r = r3; } }
  if (r.status === 401) { const r2 = await fetch(u, { headers: { Authorization: 'Bearer ' + TOKEN, 'X-Auth-Token': TOKEN, Accept: 'application/json', 'Locate-Accept-Language': 'en' } }); if (r2.status !== 401) { note('auth works with', 'Bearer'); r = r2; } }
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
  if (!APP_KEY) { note('No GPS_TOKEN secret set'); return; }
  if (!EMAIL || !PASS) { note('No GPS_EMAIL / GPS_PASSWORD secrets set'); return; }
  if (!(await signIn())) return;
  // 1) equipment list
  const eq = []; let page = 1;
  for (; page <= 20; page++) {
    const r = await api('/equipment', { page, per_page: 100 });
    if (page === 1) note('equipment status', r.status), note('equipment shape', shape(r.body));
    if (r.status !== 200) { note('equipment error', typeof r.body === 'string' ? r.body : (r.body && (r.body.error || r.body.message)) || shape(r.body)); return; }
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
