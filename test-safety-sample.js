// TEST COPY ONLY: fills the Safety module with made-up records so the dashboard, forms, COR stats, profiles, documents and crew to-dos can be tried.
// Uses whoever is in the test data (office = admins, crew = everyone else). Replaces any safety records already in this test copy.
import { putFile } from './filestore.js';

const KEY = 'mock-backend-v1', DAY = 864e5;
const pad = n => String(n).padStart(2, '0');
const ymd = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ago = n => ymd(Date.now() - n * DAY), ms = (k, h = 9) => new Date(k + `T${pad(h)}:00`).getTime();
const addY = (k, y) => `${+k.slice(0, 4) + y}${k.slice(4)}`;
// A made-up handwritten-looking signature for each name.
function sig(name) {
  const c = document.createElement('canvas'); c.width = 260; c.height = 70; const g = c.getContext('2d');
  g.fillStyle = '#14202b'; g.font = 'italic 30px "Brush Script MT", "Segoe Script", cursive'; g.fillText(name, 10, 46);
  g.strokeStyle = '#14202b'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(12, 54); g.bezierCurveTo(80, 64, 160, 44, 240, 56); g.stroke();
  return c.toDataURL('image/png');
}
// A small real PDF (3 pages of text) so the document library and viewer can be tried in the test copy.
function samplePdf(title, pages) {
  const objs = [], esc2 = t => t.replace(/[\\()]/g, m => '\\' + m);
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach(([h, lines]) => {
    const body = `BT /F1 20 Tf 60 720 Td (${esc2(h)}) Tj ET\n` + lines.map((l, i) => `BT /F1 12 Tf 60 ${680 - i * 20} Td (${esc2(l)}) Tj ET`).join('\n') + `\nBT /F1 9 Tf 60 40 Td (${esc2(title)} - SAMPLE for the test copy) Tj ET`;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objs.length + 2} 0 R >>`);
    objs.push(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return new File([out], title + '.pdf', { type: 'application/pdf' });
}

export async function addSafetySample() {
  const S = JSON.parse(localStorage.getItem(KEY) || '{"docs":{},"users":{}}'), D = S.docs;
  for (const k of Object.keys(D)) if (/^(sforms|sfsigs|sfcerts|sfquiz|sfquizask|sdocs|sdocsigs|sfiles)\//.test(k)) delete D[k];
  const people = Object.entries(D).filter(([k, p]) => k.startsWith('people/') && p.active !== false).map(([k, p]) => ({ id: k.slice(7), ...p }));
  const crew = people.filter(p => p.role !== 'admin'), office = people.filter(p => p.role === 'admin');
  if (crew.length < 2 || !office.length) return alert('Need at least two crew and one office person in the test data.');
  const owner = office.find(p => /jody/i.test(p.name)) || office[0], ops = office.find(p => /art/i.test(p.name)) || office[0];
  const [c1, c2, c3, c4] = [crew[0], crew[1], crew[2] || crew[0], crew[3] || crew[1]];
  const fn = p => p.name.split(' ')[0];
  let n = 0; const id = () => 'smpS' + (++n);
  const put = (type, data, title, by = owner, atK = data.date || data.odate || data.cdate) => { const k = id(); D['sforms/' + k] = { type, data, title, by: by.id, byName: by.name, at: ms(atK || ago(0), 16), upd: ms(atK || ago(0), 16) }; return k; };
  const att = (list, signedOnPaper = []) => list.map(p => ({ pid: p.id, name: p.name, sig: signedOnPaper.includes(p) ? sig(p.name) : '' }));
  const AG = ['Review of last meeting minutes / follow-ups', 'Incidents / near misses since last meeting', 'Hazard identification & controls', 'PPE requirements & compliance', 'Safety alerts / bulletins / seasonal hazards', 'Reminders (speeding, distractions, housekeeping)'];

  // Safety meetings: monthly, but none in the month 4 months ago (shows red on the 12-month report). Last month's has two people who haven't signed.
  const months = [6, 5, 3, 2, 1].map(m => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - m); d.setDate(10 + (m % 3)); return ymd(d); });
  months.forEach((k, i) => {
    const last = i === months.length - 1, list = crew.slice(0, 4).concat([ops]);
    const fid = put('meeting', { date: k, time: '07:00', fac: ops.name, loc: 'Shop', att: att(list, last ? [ops] : list.filter((_, j) => j % 2 === 0)), agenda: AG.filter((_, j) => (j + i) % 2 === 0).concat(i === 3 ? ['Other'] : []), agendaOther: i === 3 ? 'Winter driving & snow event readiness' : '',
      feedback: i === 4 ? 'Crews asked for more ice melt on the trucks. Mirrors on unit 12 need replacing.' : '', notes: '', facSig: sig(ops.name),
      actions: last ? [{ item: 'Replace mirrors on unit 12', who: ops.name, due: ago(5) }, { item: 'Stock 10 more bags of ice melt per truck', who: c1.name, due: ymd(Date.now() + 4 * DAY) }, { item: 'Post updated emergency contact list in all trucks', who: owner.name, due: ago(20), done: ago(18), doneBy: owner.name }]
        : i === 3 ? [{ item: 'Review working alone check-ins for night crews', who: ops.name, due: ago(40), done: ago(42), doneBy: ops.name }] : [] }, 'Shop', ops);
    D['sforms/' + fid].ask = []; D['sforms/' + fid].askAt = {};
    list.forEach((p, j) => { if (p.role === 'admin' || (!last && j % 2 === 0)) return;
      if (last && j >= 2) { D['sforms/' + fid].ask.push(p.id); D['sforms/' + fid].askAt[p.id] = ms(k, 17); }   // not signed yet, asked weeks ago → overdue
      else D[`sfsigs/${fid}_${p.id}`] = { formId: fid, pid: p.id, name: p.name, sig: sig(p.name), at: ms(k, 18) }; });
  });

  // Emergency drill a little over a year ago (so it shows overdue), work site inspections, a formal hazard assessment.
  put('drill', { date: addY(ago(10), -1), time: '08:00', loc: 'Shop', led: ops.name, scenario: 'Fuel spill at the shop fuel tank while filling a plow truck. Crew to stop, contain with spill kit, call supervisor, and evacuate to the muster point.',
    positive: 'Everyone found the spill kit within 2 minutes. Muster point headcount done quickly.', improve: [{ area: 'Spill kit was missing absorbent socks', act: 'Restock spill kits and add a monthly check', who: ops.name, done: addY(ago(0), -1), doneBy: ops.name }],
    rev: owner.name, revSig: sig(owner.name), mgrSig: sig(owner.name) }, 'Shop', ops);
  const YN = v => ({ v, c: '' });
  put('site', { site: 'Fidelity Building', siteId: D['sites/fidelity'] ? 'fidelity' : '', crewIds: [c1.id, c2.id], loc: '6115 4 St SE', date: ago(48), time: '06:30', insp: ops.name, quality: 'Walks clear, good salt coverage.', sig: sig(ops.name), sigDate: ago(48),
    yn: { 'Housekeeping and work area is orderly': YN('Yes'), 'Signage and barriers are in place as needed': YN('Yes'), 'First aid and fire extinguishers are accessible': YN('Yes'), 'Is PPE worn and properly used when required': YN('Yes'), 'SDS accessible': YN('Yes') } }, 'Fidelity Building', ops);
  put('site', { site: 'Chinook Centre Lot', siteId: D['sites/chinook-lot'] ? 'chinook-lot' : '', crewIds: [c3.id], loc: '6455 Macleod Trl SW', date: ago(17), time: '05:45', insp: ops.name, quality: 'Plow windrows blocking two stalls by the entrance.', sig: sig(ops.name), sigDate: ago(17),
    yn: { 'Housekeeping and work area is orderly': YN('Yes'), 'Signage and barriers are in place as needed': { v: 'No', c: 'No cones out while plowing near the entrance. Talked to crew.' }, 'First aid and fire extinguishers are accessible': YN('Yes'), 'Is PPE worn and properly used when required': YN('Yes'), 'Is PPE in good condition': { v: 'No', c: 'Hi-vis vest torn, replaced from the truck kit.' } },
    other: [{ item: 'Light pole base damaged (not by us)', v: 'Yes', c: 'Told property manager' }] }, 'Chinook Centre Lot', ops);
  put('fha', { title: 'Snow Removal Using Heavy Equipment', fhaNo: 'FHA-0010', cdate: '2025-01-15', pos: 'Equipment operators, supervisors', rev: '1', rdate: '2025-11-01',
    rows: [{ task: 'Plowing lots with loader or skid steer', haz: 'Collision with pedestrians, vehicles, fixed objects', s1: '4', p1: '4', ctl: 'Eng: backup alarms, lights, strobes. Adm: SWP situational awareness, spotters near entrances. PPE: hi-vis.', s2: '4', p2: '2' },
      { task: 'Entering and exiting equipment', haz: 'Slips and falls on icy steps', s1: '2', p1: '3', ctl: 'Adm: 3 point contact SWP, clear steps. PPE: winter boots with grip.', s2: '2', p2: '1' },
      { task: 'Long overnight shifts', haz: 'Fatigue', s1: '3', p1: '3', ctl: 'Adm: Fatigue management SWP, breaks every 4 hours, check-ins.', s2: '3', p2: '2' }] }, 'FHA-0010 Snow Removal Using Heavy Equipment');

  // Orientations: one new hire, one refresher; the others have none on file.
  const ORI = ['Health and Safety Policy', 'Violence & Harassment Policy', 'Right to Know, Participate, and Refuse Unsafe Work', 'How to report incidents, injuries, or near misses', 'PPE requirements and proper use', 'First Aid procedures and locations of kits', 'Site tours / yard walkthrough completed'];
  const items = Object.fromEntries(ORI.map(t => [t, { ok: true, n: '' }]));
  put('orient', { worker: c1.name, trainer: ops.name, odate: '2026-03-02', sdate: '2026-03-03', ttype: 'New hire training', season: ['Landscaping'], items, eq: { r0: { c0: true, c1: true }, r1: { c0: true, c1: true }, r2: { c0: true, c1: true } }, wSig: sig(c1.name), tSig: sig(ops.name) }, c1.name, ops);
  put('orient', { worker: c2.name, trainer: ops.name, odate: ago(55), sdate: '', ttype: 'Refresher training', season: ['Snow removal'], items, wSig: sig(c2.name), tSig: sig(ops.name) }, c2.name, ops);

  // Incidents: a near miss (finished), an injury with the WCB employer report still to file, and a new report from a crew phone.
  put('incident', { rep: c3.name, drep: ago(21), date: ago(21), itime: '04:20', ppe: 'Yes', ha: 'Yes', iloc: 'Southland Plaza', cond: 'Snowing, Dark, Snow-packed', invl: [{ name: c3.name }],
    cls: ['Near Miss (no injury or damage but had potential)'], itype: ['Vehicle accident'], veh: 'No', wcb: 'No', desc: 'A car pulled into the lot without stopping while I was backing the loader. I saw it in the mirror and stopped in time.',
    invP: [{ name: ops.name, pos: 'Operations Manager' }], harm: 'None or N/A', dmg: 'None or N/A', pot: ['People', 'Property'], cause: ['Not at fault incident'],
    ca: [{ act: 'Put cones at the Southland entrance while plowing', who: ops.name, due: ago(14), done: ago(15), doneBy: ops.name }], investSig: sig(ops.name), mgrSig: sig(owner.name), mgrSig2: sig(owner.name), prepSig: sig(c3.name), invSig: [{ name: c3.name, sig: sig(c3.name) }] }, 'Near Miss · Southland Plaza', c3);
  put('incident', { rep: c4.name, drep: ago(8), date: ago(8), itime: '07:40', ppe: 'Yes', ha: 'Yes', iloc: 'Shop / yard', cond: 'Very cold, Icy', invl: [{ name: c4.name }],
    cls: ['Loss (injury, time, equipment or property)'], itype: ['Over exertion or repetitive strain'], veh: 'No', wcb: 'Yes', wcbW: ago(7), wcbE: '',
    aid: { 'Family doctor or clinic': 'Went to the walk-in clinic, back strain, 2 days modified duties' }, injury: 'Sprain or strain, lower back. How: Lifting or overexertion',
    desc: 'Lifting a full ice melt bag off the pallet into the truck box and felt a pull in my lower back.', invP: [{ name: ops.name, pos: 'Operations Manager' }], harm: 'Minor', dmg: 'None or N/A', pot: ['People'],
    cause: ['Insufficient training'], ca: [{ act: 'Use the skid steer to load pallets of ice melt; refresher on safe lifting at next meeting', who: ops.name, due: ymd(Date.now() + 7 * DAY) }], prepSig: sig(c4.name), invSig: [{ name: c4.name, sig: sig(c4.name) }] }, 'Loss · Shop / yard', c4);
  put('incident', { fromCrew: true, crewTypes: ['Vehicle accident or damage'], rep: c1.name, drep: ago(1), date: ago(1), itime: '02:15', iloc: 'Fidelity Building', cond: 'Snowing, Dark, Icy', ppe: 'Yes', ha: 'Yes',
    invl: [{ name: c1.name }], cls: ['Loss (injury, time, equipment or property)'], itype: ['Vehicle accident'], veh: 'Yes', cvDriver: c1.name, cvUnit: '12', otherInvolved: 'No',
    desc: 'Backing out of the lot the trailer clipped a light post. Dent on the trailer fender, post looks OK.', wit: [], photos: [], attach: [], invSig: [{ name: c1.name, sig: sig(c1.name) }], prepSig: sig(c1.name) }, 'Vehicle accident or damage · Fidelity Building', c1);

  // Visitors: one still on site today, one signed out.
  put('visitor', { date: ago(0), name: 'Pat Morgan', company: 'Alberta OHS', reason: 'Site visit', tin: '09:15', tout: '' }, 'Pat Morgan, Alberta OHS');
  put('visitor', { date: ago(6), name: 'Lee Tran', company: 'Kal Tire', reason: 'Tire delivery', tin: '13:05', tout: '13:40' }, 'Lee Tran, Kal Tire');

  // Training & tickets: one expiring this month, one expired, others fine; hire dates so the harassment-training rule shows one person due.
  const cert = (p, kind, issued, expires, no = '') => { D['sfcerts/' + id()] = { pid: p.id, kind, issued, expires, no, upd: Date.now() }; };
  cert(c1, 'First Aid / CPR', '2024-01-10', '2027-01-10', 'FA-88231'); cert(c1, 'WHMIS', ago(100), addY(ago(100), 1)); cert(c1, 'Harassment & Violence Prevention Training', '2026-03-20', '2029-03-20');
  cert(c2, 'First Aid / CPR', addY(ago(-15), -3), ago(-15), 'FA-55102'); cert(c2, 'WHMIS', addY(ago(35), -1), ago(35)); cert(c2, 'Harassment & Violence Prevention Training', '2025-04-01', '2028-04-01');
  cert(c3, 'Skid Steer Operator', '2023-05-01', ''); cert(c3, 'Driver’s Licence (Class 3)', '2022-06-01', '2027-06-01');
  const setHire = (p, k) => { D['people/' + p.id] = { ...D['people/' + p.id], time: { ...(D['people/' + p.id].time || {}), hired: k } }; };
  setHire(c1, '2026-03-02'); setHire(c2, '2021-04-12'); setHire(c4, ymd(Date.now() - 120 * DAY));   // c4: hired 4 months ago, no harassment training yet

  // Safety quiz: one passed, one sent and waiting (they see it on their crew app).
  D['sfquiz/' + id()] = { pid: c1.id, name: c1.name, first: 78, total: 80, tries: 2, passed: true, at: ms(ago(16), 15) };
  D['sfquizask/' + c1.id] = { pid: c1.id, at: ms(ago(17), 9), by: owner.id };
  D['sfquizask/' + c2.id] = { pid: c2.id, at: ms(ago(3), 9), by: owner.id };

  // A short sample policy in the document library that crews must read and sign (one has).
  const fid = 'smpFile1', file = samplePdf('Working Alone Policy (sample)', [
    ['Working Alone Policy', ['Purpose: protect workers who work alone or in isolation, such as night snow routes.', 'Applies to: all crews working out of sight or hearing of another worker.', 'Before you start: tell your supervisor your route and expected finish time.']],
    ['Check-ins', ['Night routes: check in with the on-call supervisor every 2 hours.', 'If you miss a check-in, the supervisor calls you, then sends someone to your last site.', 'Carry a charged phone and the emergency contact list in every truck.']],
    ['Emergencies', ['Call 911 first if anyone is hurt.', 'Then call Operations at 403-453-1466.', 'Report every incident or near miss on the HL crew app (⚠️ button).']]]);
  try { const r = await putFile({ kind: 'mock', set: async () => {} }, fid, file);
    D['sdocs/smpDoc1'] = { title: 'Working Alone Policy (sample)', cat: 'Policies', date: ago(30), sign: 'crew', toc: [[1, 'Purpose & scope', ''], [2, 'Check-ins', ''], [3, 'Emergencies', '']], fileId: fid, parts: r.parts, size: r.size, pages: 3, ver: 1, signAt: ms(ago(10)), by: owner.id, at: ms(ago(30)) };
    D[`sdocsigs/smpDoc1_1_${c1.id}`] = { docId: 'smpDoc1', ver: 1, pid: c1.id, name: c1.name, sig: sig(c1.name), at: ms(ago(9)) };
  } catch (e) { console.warn('sample PDF not added', e); }

  localStorage.setItem(KEY, JSON.stringify(S));
  alert(`Sample safety records added: ${months.length} safety meetings, a drill, 2 site inspections, a hazard assessment, 2 orientations, 3 incidents (one new from ${fn(c1)}'s phone), visitors, training & tickets, a quiz, and a policy to read and sign.\n\nOffice: Safety → Dashboard. Crew: sign in as a crew member to see their to-dos.`);
  location.reload();
}
