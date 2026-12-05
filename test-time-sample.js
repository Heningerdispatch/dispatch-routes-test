// TEST COPY ONLY: fills the time clock with made-up hours over the last three pay periods (Nov 4 – today),
// so the Time tab, approvals, overtime, banked hours and leave can be tried. Uses whoever is in the test data.
import { calcSheet, periodOf } from './timeclock.js';

const KEY = 'mock-backend-v1', H = 3600e3, DAY = 864e5;
const at = (k, hh, mm = 0) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, hh, mm).getTime(); };
const ymd = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const YARD = { lat: 51.01185, lon: -114.06036, acc: 12 };

export function addSample() {
  const S = JSON.parse(localStorage.getItem(KEY) || '{"docs":{},"users":{}}'), D = S.docs;
  for (const k of Object.keys(D)) if (/^(punches|leave|leavereq|tsheets|shifts|devices|selfies|faces)\//.test(k) || /^(visits|events)\/smp/.test(k)) delete D[k];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, jit = (m) => Math.round((rnd() - 0.5) * 2 * m);
  const people = Object.entries(D).filter(([k, p]) => k.startsWith('people/') && p.active !== false).map(([k, p]) => ({ id: k.slice(7), ...p }));
  const crew = people.filter(p => p.role !== 'admin').slice(0, 10), office = people.filter(p => p.role === 'admin');
  if (!crew.length) return alert('No crew in the test data to give hours to.');
  const shop = crew.find(p => p.group === 'shop') || crew[0], day = crew.find(p => p !== shop && /sally/i.test(p.name)) || crew[1] || shop;
  const night = crew.filter(p => p !== shop && p !== day), banker = night[1] || night[0];
  // People: office staff are salaried (leave only); the shop foreman banks overtime; crews are paid overtime unless they bank it.
  for (const p of office) D['people/' + p.id].time = { pay: 'salary', ot: 'none', sched: null, bankStart: 0, bankAsOf: '' };
  for (const p of crew) D['people/' + p.id].time = { pay: 'hourly', ot: p === shop || p === banker ? 'bank' : 'pay', sched: p === shop || p === day ? { days: [1, 2, 3, 4, 5], start: '07:00' } : null, bankStart: p === shop ? 6 : 0, bankAsOf: p === shop ? '2026-11-03' : '' };
  const ops = office.find(p => /art/i.test(p.name)) || office[0], fin = office.find(p => /dianna/i.test(p.name)) || office[0], owner = office.find(p => /jody/i.test(p.name));
  D['meta/time'] = { radius: 250, early: 15, yards: [], opsBy: ops ? [ops.id] : [], finBy: [fin, owner].filter(Boolean).map(p => p.id), anchor: '2026-12-02', users: crew.map(p => p.id) };

  const now = Date.now(), snow = ['2026-11-07', '2026-11-08', '2026-11-12', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-26', '2026-11-29', '2026-12-02', '2026-12-03'];
  let n = 0; const punch = (pid, inMs, outMs, extra = {}) => { if (inMs > now) return; const id = 'smp' + (++n);
    D['punches/' + id] = { personId: pid, inMs, inSrv: inMs, inGeo: YARD, inAt: 'Heninger Yard 1', inM: 40, status: outMs && outMs <= now ? 'closed' : 'open', src: 'app', req: null, ...(outMs && outMs <= now ? { outMs, outSrv: outMs, outGeo: YARD, outAt: 'Heninger Yard 1', outM: 60 } : {}), ...extra }; return id; };
  for (let t = at('2026-10-14', 0); t <= now; t += DAY) {
    const k = ymd(t), wd = new Date(t).getDay(), isSnow = snow.includes(k), weekday = wd >= 1 && wd <= 5;
    // Shop foreman: weekdays 7:00–15:30 (half an hour a day of overtime to bank); stays late on snow days.
    if (weekday && k !== '2026-11-11' && k !== '2026-11-28') punch(shop.id, at(k, 6, 52) + jit(5) * 60e3, at(k, isSnow ? 18 : 15, 30) + jit(10) * 60e3);
    if (k === '2026-11-28') punch(shop.id, at(k, 6, 55), at(k, 11, 0));
    // Day crew (sidewalks + sanding): weekdays, and long days when it snows.
    if (k !== '2026-11-11' && k !== '2026-11-27' && (weekday || isSnow)) punch(day.id, at(k, isSnow ? 5 : 7, 0) + jit(6) * 60e3, at(k, isSnow ? 17 : 15, 30) + jit(12) * 60e3);
    // Night crews: overnight snow shifts (belong to the day they start), plus a couple of shop days a week.
    night.forEach((p, i) => {
      if (isSnow) {
        const len = p === night[0] && k === '2026-11-21' ? 13.5 : 9.5 + rnd() * 3;
        const s = at(k, 20, 0) + (i * 10 + jit(8)) * 60e3, e = s + len * H;
        if (p === night[0] && k === '2026-11-26') punch(p.id, s, s + 16 * H, { outAt: '', status: 'closed', payIn: null, edits: [{ by: fin ? fin.id : 'jody', at: at('2026-11-27', 10), note: 'Forgot to clock out. Clock-out set to 6:00 AM, confirmed with Art' }], outMs: at('2026-11-27', 6) });
        else if (k === '2026-12-02' && p === (night[1] || night[0])) punch(p.id, at(k, 19, 20), e, { reqStart: at(k, 20, 0), payIn: at(k, 20, 0), req: { why: ['early'], note: 'Art asked us to load salt early', ok: true, by: ops ? ops.id : 'art', at: at('2026-12-03', 9) } });
        else punch(p.id, s, e);
      } else if ((wd === 2 || wd === 4) && i < 2) punch(p.id, at(k, 7, 30) + jit(5) * 60e3, at(k, 15, 0) + jit(10) * 60e3);
      // Remembrance Day (Wed Nov 11): Bob was called in to load salt, so he worked the stat (1.5×).
      if (k === '2026-11-11' && p === night[0]) punch(p.id, at(k, 7, 30), at(k, 15, 30));
    });
  }
  // Field tickets inside each snow-night and day-crew shift: the person's route stops, with travel between them.
  const routes = Object.entries(D).filter(([k, r]) => k.startsWith('routes/') && !r.archived).map(([k, r]) => ({ id: k.slice(7), ...r }));
  snow.forEach(k => { const s0 = at(k, 19, 30); if (s0 < now) D['events/smp-' + k] = { name: 'Snow ' + k.slice(5), routes: routes.map(r => r.id), startMs: s0, endMs: Math.min(now - 60e3, s0 + 15 * H), active: false, startedBy: ops ? ops.id : 'jody', snowCm: 3 + Math.round(rnd() * 9) }; });
  let vn = 0;
  for (const [pk, pu] of Object.entries(D).filter(([k]) => k.startsWith('punches/'))) {
    const k = ymd(pu.inMs), ev = D['events/smp-' + k]; if (!ev || !pu.outMs) continue;
    const mine = routes.filter(r => (r.members || []).includes(pu.personId)); if (!mine.length) continue;
    let t = (pu.payIn || pu.inMs) + (20 + jit(8)) * 60e3, guard = 0;
    for (let lap = 0; lap < 2 && guard < 40; lap++) for (const r of mine) for (const st of r.stops || []) {
      guard++; const on = (15 + rnd() * 30) * 60e3; if (t + on > pu.outMs - 35 * 60e3) continue;
      D['visits/smp' + (++vn)] = { eventId: 'smp-' + k, routeId: r.id, siteId: st.siteId, n: lap + 1, status: 'done', crew: [pu.personId], startMs: t, endMs: t + on, startBy: pu.personId, endBy: pu.personId, addrTicks: [], nfMs: t + on - 60e3 };
      t += on + (10 + rnd() * 15) * 60e3;
    }
  }
  // One ticket done before clocking in (shows in the report as outside a clocked shift).
  const mikeR = routes.find(r => night[1] && (r.members || []).includes(night[1].id));
  if (mikeR && D['events/smp-2026-11-29']) D['visits/smp' + (++vn)] = { eventId: 'smp-2026-11-29', routeId: mikeR.id, siteId: mikeR.stops[0].siteId, n: 1, status: 'done', crew: [night[1].id], startMs: at('2026-11-29', 19, 25), endMs: at('2026-11-29', 19, 50), startBy: night[1].id, endBy: night[1].id, addrTicks: [], nfMs: at('2026-11-29', 19, 49) };
  // Sample wages (kept apart from people records) and job codes on sample sites that have none.
  for (const k of Object.keys(D)) if (k.startsWith('payrates/')) delete D[k];
  crew.forEach((p, i) => { D['payrates/' + p.id] = { rate: [32, 28, 24, 23.5, 25, 26][i % 6], by: 'sample', at: now }; });
  Object.keys(D).filter(k => k.startsWith('sites/') && !D[k].jobCode).forEach((k, i) => { D[k].jobCode = 'TST-' + String(i + 1).padStart(4, '0'); });
  // Phones: everyone has their own. Sally signed in on a new phone this morning (needs the office's OK).
  const face = (bg, t) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${bg}"/><circle cx="150" cy="120" r="62" fill="#f1c9a5"/><rect x="70" y="200" width="160" height="110" rx="60" fill="#3a5f8a"/><rect y="262" width="300" height="38" fill="rgba(0,0,0,.6)"/><text x="10" y="288" font-family="sans-serif" font-size="20" fill="#fff">${t}</text></svg>`);
  crew.forEach(p => { D['devices/' + p.id] = { dev: 'dev-' + p.id, label: p === day ? 'iPhone · Safari' : 'Android phone · Chrome', at: at('2026-11-04', 7) }; });
  D['devices/' + day.id].ask = { id: 'dev-new-sally', label: 'Android phone · Chrome', at: now - 50 * 60e3 };
  // Buddy punch: Bob clocked in on Mike's phone 2 minutes after Mike (both with selfies).
  const pk = Object.keys(D).filter(k => k.startsWith('punches/'));
  const mk = night[1] && pk.filter(k => D[k].personId === night[1].id).sort((x, y) => D[y].inMs - D[x].inMs)[0];
  if (mk && night[0]) {
    const m = D[mk], bk = pk.filter(k => D[k].personId === night[0].id).sort((x, y) => Math.abs(D[x].inMs - m.inMs) - Math.abs(D[y].inMs - m.inMs))[0];
    Object.assign(m, { dev: 'dev-' + night[1].id, devLabel: 'Android phone · Chrome', selfie: true });
    if (bk && Math.abs(D[bk].inMs - m.inMs) < 3 * 3600e3) Object.assign(D[bk], { inMs: m.inMs + 2 * 60e3, dev: 'dev-' + night[1].id, devLabel: 'Android phone · Chrome', selfie: true, sharedWith: [night[1].id], req: { why: ['phone', 'shared'], note: 'My phone was dead', ok: null } });
    pk.filter(k => D[k].selfie).forEach(k => { const pp = D[k]; D['selfies/' + k.slice(8)] = { personId: pp.personId, data: face(pp.personId === night[0].id ? '#b9d4e8' : '#d8e8b9', (D['people/' + pp.personId].name || '') + ' · selfie'), at: pp.inMs }; });
  }
  // Waiting for the office: the shop foreman clocked in this morning away from the yard.
  punch(shop.id, now - 25 * 60e3, null, { inAt: '', inM: 6400, inGeo: { lat: 51.137, lon: -113.99, acc: 15 }, req: { why: ['far'], note: 'Picking up hydraulic hoses at Brandt on the way in', ok: null } });
  // Leave: stat holiday, sick days, vacation (salaried staff too), banked time off.
  let l = 0; const leave = (pid, k, kind, hrs, note = '') => { D['leave/smp' + (++l)] = { personId: pid, day: k, kind, hrs, note, by: fin ? fin.id : 'jody', at: at(k, 9) }; };
  // Remembrance Day is worked out by the app (Ryan and Sally off on a regular work day: average daily wage; Bob worked it: 1.5×).
  // Art is salaried: his stat day is entered by hand.
  if (ops) leave(ops.id, '2026-11-11', 'holiday', 8, 'Remembrance Day');
  leave(day.id, '2026-11-27', 'sick', 8, 'Flu'); leave(shop.id, '2026-11-28', 'banked', 4, 'Afternoon off');
  if (owner) { leave(owner.id, '2026-11-24', 'vacation', 8); leave(owner.id, '2026-11-25', 'vacation', 8); }
  if (ops) leave(ops.id, '2026-12-01', 'sick', 8, 'Doctor');
  // Vacation entitlement, and time-off requests from crews: some waiting, one approved, one not approved.
  crew.forEach((p, i) => { D['people/' + p.id].time.vacHrs = i % 2 ? 80 : 120; D['people/' + p.id].time.statOk = true; });
  if (owner) D['people/' + owner.id].time.vacHrs = 160; if (ops) D['people/' + ops.id].time.vacHrs = 120; if (fin) D['people/' + fin.id].time.vacHrs = 120;
  const days = (a, b) => { const o = []; for (let t = at(a, 12); t <= at(b, 12); t += DAY) { const w = new Date(t).getDay(); if (w % 6) o.push(ymd(t)); } return o; };
  const ask = (id, pid, kind, a, b, hrs, note, extra = {}) => { D['leavereq/' + id] = { personId: pid, kind, from: a, to: b, wk: true, days: days(a, b), hrs, note, status: 'pending', at: now - 2 * DAY, ...extra }; };
  ask('smp1', day.id, 'vacation', '2026-12-21', '2026-12-23', 8, 'Family in Kelowna for Christmas');
  if (night[0]) ask('smp2', night[0].id, 'unpaid', '2026-12-09', '2026-12-09', 4, 'Dentist in the morning');
  if (night[1]) ask('smp3', night[1].id, 'vacation', '2026-12-28', '2026-12-31', 8, 'Ski trip', { status: 'denied', reply: 'We’re short that week for storms. Can you take Jan 11–14 instead?', by: ops ? ops.id : 'art', at2: now - DAY });
  ask('smp4', shop.id, 'banked', '2026-12-11', '2026-12-11', 4, 'Friday afternoon off', { status: 'approved', by: ops ? ops.id : 'art', at2: now - DAY, leaveIds: ['smpq1'] });
  D['leave/smpq1'] = { personId: shop.id, day: '2026-12-11', kind: 'banked', hrs: 4, note: 'Friday afternoon off', by: ops ? ops.id : 'art', at: now - DAY, reqId: 'smp4' };
  // Scheduled Saturday shift.
  D['shifts/smp1'] = { startMs: at('2026-12-05', 7), people: [shop.id, night[0] && night[0].id].filter(Boolean), note: 'Saturday yard cleanup', by: ops ? ops.id : 'art' };
  const site1 = Object.keys(D).find(k => k.startsWith('sites/') && D[k].lat != null);
  if (site1) D['shifts/smp2'] = { startMs: at('2026-12-07', 7), people: [day.id], note: 'Spring cleanup crew test', startSite: site1.slice(6), by: ops ? ops.id : 'art' };
  // Clocked out away from the shop and every site (went home on the clock); waiting for the office.
  { const k = Object.keys(D).filter(k2 => k2.startsWith('punches/') && D[k2].personId === day.id && D[k2].status === 'closed').sort((a2, b2) => D[b2].inMs - D[a2].inMs)[0]; if (k) Object.assign(D[k], { outAt: '', outM: 18400, outGeo: { lat: 51.16, lon: -114.21, acc: 10 }, outReq: { why: ['outfar'], note: 'Forgot to clock out at the shop', ok: null, m: 18400, near: 'Heninger Yard 1' } }); }
  // Approvals: Nov 4–17 approved by Ops and final; Nov 18 – Dec 1 Ops has looked at some, one question waiting for Ops.
  const punches = Object.entries(D).filter(([k]) => k.startsWith('punches/')).map(([k, v]) => ({ id: k.slice(8), ...v }));
  const lv = Object.entries(D).filter(([k]) => k.startsWith('leave/')).map(([k, v]) => ({ id: k.slice(6), ...v }));
  const P1 = periodOf(at('2026-11-10', 12)), P2 = periodOf(at('2026-11-25', 12));
  for (const p of [...crew, ...office]) {
    const person = { id: p.id, ...D['people/' + p.id] }, s1 = calcSheet(person, P1, punches, lv, null, { punches, leave: lv }).s;
    if (s1.worked || s1.paid) D[`tsheets/${P1.key}_${p.id}`] = { personId: p.id, period: P1.key, notes: [], ops: ops ? { by: ops.id, at: at('2026-11-18', 9) } : null, fin: { by: fin ? fin.id : 'jody', at: at('2026-11-18', 14) }, snap: JSON.parse(JSON.stringify({ ...s1, weeks: undefined })) };
    if (p === shop || p === day) D[`tsheets/${P2.key}_${p.id}`] = { personId: p.id, period: P2.key, notes: [], ops: ops ? { by: ops.id, at: at('2026-12-02', 8) } : null };
    if (p === night[0]) D[`tsheets/${P2.key}_${p.id}`] = { personId: p.id, period: P2.key, notes: [{ by: fin ? fin.id : 'jody', at: at('2026-12-02', 10), text: 'Nov 21 is 13.5 hrs. Was he on the loader all night, or should it be cut back?', to: 'ops' }] };
  }
  localStorage.setItem(KEY, JSON.stringify(S));
  alert('Sample hours added: Nov 4 to today, for ' + crew.map(p => p.name.split(' ')[0]).join(', ') + ' (and leave for office staff). Open the Time tab.');
  location.reload();
}
