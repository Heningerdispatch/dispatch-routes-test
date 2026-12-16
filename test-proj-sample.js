// TEST COPY ONLY: sample construction projects so the Projects module has something to look at.
// Adds 4 projects (with schedules, daily logs, POs, change orders and progress bills). Projects already here stay.
import { backend } from './backend.js';

const DAY = 864e5;
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const rel = n => ymd(new Date(Date.now() + n * DAY));
const msOf = k => new Date(k + 'T15:00').getTime();
let seq = 0; const id = p => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const R = 45, SKID = 85, EXC = 110, TRUCK = 95;   // labour cost/hr and rate-sheet equipment rates for the samples

function sec(sid, name, hrs, eq, mat, sub, mk = 0.3) {
  const lab = hrs * R, cost = lab + eq + mat + sub;
  return { id: sid, name, hrs, lab, eq, mat, sub, cost, price: Math.round(cost * (1 + mk) / 10) * 10 };
}
function budgetOf(secs) {
  const sum = f => secs.reduce((a, x) => a + x[f], 0);
  return { secs, hrs: sum('hrs'), lab: sum('lab'), eq: sum('eq'), mat: sum('mat'), sub: sum('sub'), cost: sum('cost') };
}
const T = (t, done, by = 'bob') => ({ id: id('t'), t, done, ...(done ? { by, at: Date.now() - 3 * DAY } : {}) });

const WX = ['-3°C, sunny', '-8°C, light snow', '1°C, overcast', '-1°C, cloudy, light wind', '-12°C, clear', '2°C, chinook winds'];

export async function addProjectSample() {
  const now = Date.now(), ops = [];
  const put = (path, data) => ops.push([path, data]);

  /* 1. Active, on track */
  {
    const pid = id('pj'), secs = [sec('s1', 'Demolition & excavation', 90, 3000, 900, 0), sec('s2', 'Base & paver install', 200, 2200, 14500, 0), sec('s3', 'Planters & softscape', 90, 600, 6200, 0), sec('s4', 'Site lighting', 10, 0, 800, 6500)];
    const b = budgetOf(secs), contract = secs.reduce((a, x) => a + x.price, 0), co1 = { id: id('c'), no: 'CO-1', title: 'Extra 18 m² of pavers at the side door', desc: 'Client asked to carry the paver field to the side entrance. Same paver and pattern.', price: 4200, cost: 3100, hrs: 16, days: 1, status: 'Approved', sentAt: now - 9 * DAY, decAt: now - 7 * DAY, decBy: 'Mike Chen, property manager', by: 'art', at: now - 10 * DAY };
    const co2 = { id: id('c'), no: 'CO-2', title: 'Heat trace under the front steps', desc: 'Supply and install self-regulating heat cable under the new front steps, wired to the existing panel by our electrical sub.', price: 3850, cost: 2900, hrs: 6, days: 1, status: 'Sent', sentAt: now - 2 * DAY, by: 'art', at: now - 3 * DAY };
    const sov = [...secs.map(x => ({ id: x.id, name: x.name, value: x.price })), { id: 'co-' + co1.id, name: 'CO-1: ' + co1.title, value: co1.price }];
    const pb1 = { id: id('b'), no: 'P-2001-PB1', date: rel(-6), lines: { s1: 100, s2: 30, s3: 0, s4: 0, ['co-' + co1.id]: 0 }, status: 'Invoiced', qb: '10482', by: 'jody', at: now - 6 * DAY, invAt: now - 5 * DAY };
    pb1.gross = sov.reduce((a, x) => a + x.value * (pb1.lines[x.id] || 0) / 100, 0); pb1.hold = pb1.gross * 0.1; pb1.net = pb1.gross - pb1.hold; pb1.gst = pb1.net * 0.05;
    put('projects/' + pid, { no: 'P-2001', name: 'Deerfoot Business Park: front entrance hardscape', client: 'Deerfoot Business Park Ltd.', siteId: null, addr: '1440 Aviation Park NE, Calgary', jobCode: 'DBP-2001', estNo: 'E-1042', status: 'Active', pm: 'art', start: rel(-18), end: rel(16), actualStart: rel(-18), contract, budget: b, cos: [co1, co2], bills: [pb1], punch: [], holdPct: 10, holdRel: rel(75), sov, by: 'art', at: now - 20 * DAY,
      log: [{ by: 'art', at: now - 20 * DAY, note: 'Project created from E-1042' }, { by: 'art', at: now - 18 * DAY, note: 'Status: Active' }, { by: 'art', at: now - 7 * DAY, note: 'CO-1 approved by Mike Chen, property manager: $4,200' }] });
    const ph = [
      { id: 'a1', name: 'Mobilize & layout', start: rel(-18), end: rel(-17), pct: 100, crew: ['bob', 'sally'], tasks: [T('Utility locates confirmed', true), T('Site walk with the client', true, 'art'), T('Materials ordered', true, 'art')] },
      { id: 'a2', name: 'Demolition & excavation', start: rel(-16), end: rel(-10), pct: 100, crew: ['bob', 'sally', 'mike'], secId: 's1', tasks: [T('Saw-cut and remove old concrete', true), T('Haul away to the dump', true, 'mike')] },
      { id: 'a3', name: 'Base & paver install', start: rel(-9), end: rel(4), pct: 85, crew: ['bob', 'sally', 'mike'], secId: 's2', tasks: [T('Compact base to 95%', true), T('Edge restraint', true, 'sally'), T('Lay pavers: main field', false), T('Polymeric sand and seal', false)] },
      { id: 'a4', name: 'Planters & softscape', start: rel(3), end: rel(10), pct: 0, crew: ['sally'], secId: 's3', tasks: [T('Set precast planters', false), T('Soil and plantings', false)] },
      { id: 'a5', name: 'Site lighting', start: rel(8), end: rel(12), pct: 0, crew: [], secId: 's4', tasks: [T('Electrical sub booked', true, 'art'), T('Fixture install and test', false)] },
      { id: 'a6', name: 'Clean-up & walkthrough', start: rel(14), end: rel(16), pct: 0, crew: ['bob'], tasks: [T('Final clean-up', false), T('Walkthrough with the client', false), T('As-built photos', false)] }];
    put('projboard/' + pid, { no: 'P-2001', name: 'Deerfoot Business Park: front entrance hardscape', client: 'Deerfoot Business Park Ltd.', addr: '1440 Aviation Park NE, Calgary', status: 'Active', pm: 'art', foreman: 'bob', crewIds: ['bob', 'sally', 'mike', 'art'], phases: ph, equip: [{ id: 'skid', name: 'Skid steer' }, { id: 'exc', name: 'Mini excavator' }, { id: 'truck', name: 'Dump truck' }], updAt: now });
    const work = ['Mobilized, laid out the work area, located utilities with the client', 'Saw-cut the old entrance slab, started breaking out', 'Broke out and hauled old concrete, 3 loads', 'Excavated to depth for the paver field', 'Finished excavation, graded subgrade', 'Placed and compacted first lift of base', 'Base finished and proof-rolled, edge restraint started', 'Edge restraint done, screeded bedding sand', 'Started laying pavers from the main door out', 'Pavers about half laid, cuts at the planters'];
    work.forEach((w, i) => { const day = rel(-18 + Math.round(i * 1.9)), big = i >= 1 && i <= 4;
      put('dailylogs/' + id('dl'), { projId: pid, day, by: 'bob', at: msOf(day), wx: WX[i % WX.length], crew: [{ pid: 'bob', hrs: 8 }, { pid: 'sally', hrs: 8 }, ...(i > 0 && i < 6 ? [{ pid: 'mike', hrs: 8 }] : [])], equip: big ? [{ id: 'exc', name: 'Mini excavator', hrs: 4, rate: EXC }, { id: 'truck', name: 'Dump truck', hrs: 2, rate: TRUCK }] : [{ id: 'skid', name: 'Skid steer', hrs: i ? 4 : 0, rate: SKID }].filter(x => x.hrs),
        work: w, issues: i === 3 ? 'Found an old irrigation line not on the drawings: capped it, client OK’d' : '', delays: i === 6 ? 'Base delivery 2 hours late' : '', deliveries: i === 5 ? '4 loads of 20 mm crush' : i === 7 ? '6 pallets of pavers' : '', visitors: i === 1 ? 'Mike Chen (property manager)' : '', safety: i === 0 ? 'Toolbox talk: saw-cutting and silica dust' : '', phasePct: {}, nPhotos: 0 }); });
    put('pos/' + id('po'), { no: 'PO-3101', vendor: 'Expocrete', amt: 9850, jobCode: 'DBP-2001', status: 'approved', at: now - 12 * DAY, desc: 'Pavers, 140 m², charcoal', by: 'art' });
    put('pos/' + id('po'), { no: 'PO-3102', vendor: 'Burnco', amt: 2140, jobCode: 'DBP-2001', status: 'approved', at: now - 11 * DAY, desc: '20 mm crush and bedding sand', by: 'art' });
  }

  /* 2. Active, in trouble: behind and spending fast */
  {
    const pid = id('pj'), secs = [sec('s1', 'Remove old planters', 40, 1600, 0, 0), sec('s2', 'Waterproofing & drainage', 30, 0, 4800, 9200), sec('s3', 'New planters & soil', 60, 900, 12800, 0), sec('s4', 'Plantings & irrigation', 40, 0, 7600, 0)];
    const b = budgetOf(secs), contract = secs.reduce((a, x) => a + x.price, 0);
    const co = { id: id('c'), no: 'CO-1', title: 'Replace rotten membrane at planter 3', desc: 'Membrane under planter 3 is failing. Remove and replace about 22 m² of membrane and protection board.', price: 5600, cost: 4100, hrs: 20, days: 3, status: 'Draft', by: 'ryan', at: now - DAY };
    put('projects/' + pid, { no: 'P-2002', name: 'Chinook Centre: parkade planter renewal', client: 'Sample Mall Co', siteId: 'chinook-lot', addr: '6455 Macleod Trl SW, Calgary', jobCode: 'CHN-2002', estNo: 'E-1047', status: 'Active', pm: 'ryan', start: rel(-21), end: rel(-2), actualStart: rel(-21), contract, budget: b, cos: [co], bills: [], punch: [], holdPct: 10, holdRel: '', sov: secs.map(x => ({ id: x.id, name: x.name, value: x.price })), by: 'ryan', at: now - 23 * DAY,
      log: [{ by: 'ryan', at: now - 23 * DAY, note: 'Project created from E-1047' }, { by: 'ryan', at: now - 8 * DAY, note: 'Schedule moved +3 days: membrane problem at planter 3' }] });
    const ph = [
      { id: 'b1', name: 'Mobilize & layout', start: rel(-21), end: rel(-21), pct: 100, crew: ['mike'], tasks: [T('Parkade access booked with mall security', true, 'ryan')] },
      { id: 'b2', name: 'Remove old planters', start: rel(-20), end: rel(-14), pct: 100, crew: ['mike', 'bob'], secId: 's1', tasks: [T('Soil vac truck booked', true, 'ryan')] },
      { id: 'b3', name: 'Waterproofing & drainage', start: rel(-13), end: rel(-7), pct: 60, crew: ['mike'], secId: 's2', tasks: [T('Membrane inspection with engineer', true, 'ryan'), T('Drain tests', false)] },
      { id: 'b4', name: 'New planters & soil', start: rel(-6), end: rel(-3), pct: 10, crew: ['mike', 'bob'], secId: 's3', tasks: [T('Planter delivery', false)] },
      { id: 'b5', name: 'Plantings & irrigation', start: rel(-3), end: rel(-2), pct: 0, crew: ['sally'], secId: 's4', tasks: [] }];
    put('projboard/' + pid, { no: 'P-2002', name: 'Chinook Centre: parkade planter renewal', client: 'Sample Mall Co', siteId: 'chinook-lot', addr: '6455 Macleod Trl SW, Calgary', status: 'Active', pm: 'ryan', foreman: 'mike', crewIds: ['mike', 'bob', 'sally', 'ryan'], phases: ph, updAt: now });
    for (let i = 0; i < 9; i++) { const day = rel(-20 + i * 2);
      put('dailylogs/' + id('dl'), { projId: pid, day, by: 'mike', at: msOf(day), wx: WX[(i + 2) % WX.length], crew: [{ pid: 'mike', hrs: 10 }, { pid: 'bob', hrs: 10 }, ...(i % 3 === 0 ? [{ pid: 'sally', hrs: 8 }] : [])], equip: i < 4 ? [{ id: 'skid', name: 'Skid steer', hrs: 6, rate: SKID }, { id: 'truck', name: 'Dump truck', hrs: 5, rate: TRUCK }] : [],
        work: ['Removed planters 1 and 2', 'Vac truck on site, soil out of planters 1 to 3', 'Planters 3 and 4 out', 'Cleaned the deck, found membrane damage at planter 3', 'Engineer on site, waiting on a decision', 'Patched membrane at planters 1, 2 and 4', 'Drain tests at planters 1 and 2', 'Protection board down at 1, 2 and 4', 'Started setting new planter at 1'][i],
        issues: i === 3 ? 'Membrane under planter 3 is rotten: needs a change order' : i === 4 ? 'Lost half a day waiting for the engineer' : '', delays: i === 4 ? '4 hours waiting on the engineer' : i === 6 ? 'Mall closed the parkade level for an event' : '', safety: i === 0 ? 'Toolbox talk: working in the parkade, traffic control' : '', phasePct: {}, nPhotos: 0 }); }
    put('pos/' + id('po'), { no: 'PO-3110', vendor: 'Soprema', amt: 6380, jobCode: 'CHN-2002', status: 'approved', at: now - 12 * DAY, desc: 'Membrane, protection board, drain mat', by: 'ryan' });
  }

  /* 3. Substantially complete: punch list and holdback */
  {
    const pid = id('pj'), secs = [sec('s1', 'Grading & topsoil', 30, 1500, 2800, 0), sec('s2', 'Irrigation', 35, 0, 5200, 0), sec('s3', 'Sod', 25, 300, 4100, 0)];
    const b = budgetOf(secs), contract = secs.reduce((a, x) => a + x.price, 0), sov = secs.map(x => ({ id: x.id, name: x.name, value: x.price }));
    const mk = (no, date, lines, st, qb) => { const prev = no === 'P-2003-PB2' ? { s1: 100, s2: 70, s3: 0 } : null; const g = sov.reduce((a, x) => a + x.value * ((lines[x.id] || 0) - (prev ? prev[x.id] : 0)) / 100, 0); return { id: id('b'), no, date, lines, gross: g, hold: g * 0.1, net: g * 0.9, gst: g * 0.9 * 0.05, status: st, qb, by: 'jody', at: msOf(date) }; };
    put('projects/' + pid, { no: 'P-2003', name: 'Fidelity Building: sod & irrigation', client: 'Sample Properties', siteId: 'fidelity', addr: '6115 4 St SE, Calgary', jobCode: 'FID-2003', estNo: 'E-1038', status: 'Substantially complete', pm: 'art', start: rel(-45), end: rel(-12), actualStart: rel(-45), subDone: rel(-10), contract, budget: b, cos: [], holdPct: 10, holdRel: rel(50), sov,
      bills: [mk('P-2003-PB1', rel(-30), { s1: 100, s2: 70, s3: 0 }, 'Invoiced', '10433'), mk('P-2003-PB2', rel(-9), { s1: 100, s2: 100, s3: 100 }, 'Ready', '')],
      punch: [{ id: id('p'), t: 'Re-seat 2 sprinkler heads by the loading dock', done: true, by: 'art', at: now - 8 * DAY, doneBy: 'sally', doneAt: now - 6 * DAY }, { id: id('p'), t: 'Top-dress low spot at the NE corner', done: false, by: 'art', at: now - 8 * DAY }, { id: id('p'), t: 'Give the client the irrigation controller manual', done: false, by: 'art', at: now - 8 * DAY }],
      by: 'art', at: now - 47 * DAY, log: [{ by: 'art', at: now - 10 * DAY, note: 'Status: Substantially complete' }] });
    put('projboard/' + pid, { no: 'P-2003', name: 'Fidelity Building: sod & irrigation', client: 'Sample Properties', siteId: 'fidelity', addr: '6115 4 St SE, Calgary', status: 'Substantially complete', pm: 'art', foreman: 'sally', crewIds: ['sally', 'bob', 'art'], updAt: now,
      phases: [{ id: 'c1', name: 'Grading & topsoil', start: rel(-45), end: rel(-36), pct: 100, crew: ['sally', 'bob'], secId: 's1', tasks: [] }, { id: 'c2', name: 'Irrigation', start: rel(-35), end: rel(-24), pct: 100, crew: ['sally'], secId: 's2', tasks: [T('Pressure test', true, 'sally')] }, { id: 'c3', name: 'Sod', start: rel(-22), end: rel(-14), pct: 100, crew: ['sally', 'bob'], secId: 's3', tasks: [] },
        { id: 'c4', name: 'Clean-up & walkthrough', start: rel(-12), end: rel(-12), pct: 100, crew: ['sally'], tasks: [T('Final clean-up', true, 'sally'), T('Walkthrough with the client', true, 'art'), T('As-built photos', true, 'sally')] }] });
    for (let i = 0; i < 8; i++) { const day = rel(-45 + i * 4);
      put('dailylogs/' + id('dl'), { projId: pid, day, by: 'sally', at: msOf(day), wx: WX[(i + 4) % WX.length], crew: [{ pid: 'sally', hrs: 8 }, { pid: 'bob', hrs: 8 }], equip: i < 3 ? [{ id: 'skid', name: 'Skid steer', hrs: 5, rate: SKID }] : [], work: ['Rough grade', 'Topsoil spread, 6 loads', 'Fine grade', 'Trenched mainline', 'Zones 1 to 4 in', 'Zones 5 to 7, controller', 'Sod, front half', 'Sod finished, rolled and watered'][i], issues: '', delays: '', phasePct: {}, nPhotos: 0 }); }
    put('pos/' + id('po'), { no: 'PO-3060', vendor: 'Rain Bird supplier', amt: 4710, jobCode: 'FID-2003', status: 'approved', at: now - 38 * DAY, desc: 'Irrigation heads, pipe, controller', by: 'art' });
    put('pos/' + id('po'), { no: 'PO-3071', vendor: 'Sod farm', amt: 3650, jobCode: 'FID-2003', status: 'approved', at: now - 23 * DAY, desc: 'Sod, 900 m²', by: 'art' });
  }

  /* 4. Planning: not started, holdback still to set */
  {
    const pid = id('pj'), secs = [sec('s1', 'Excavation', 40, 3300, 0, 0), sec('s2', 'Retaining wall (block)', 90, 1200, 18500, 0), sec('s3', 'Backfill & drainage', 30, 900, 3200, 0), sec('s4', 'Engineer sign-off', 0, 0, 0, 2800)];
    const b = budgetOf(secs), contract = secs.reduce((a, x) => a + x.price, 0);
    put('projects/' + pid, { no: 'P-2004', name: 'Southland Plaza: rear retaining wall', client: 'Sample Retail', siteId: 'southland', addr: 'Southland Dr SW, Calgary', jobCode: 'SLP-2004', estNo: 'E-1051', status: 'Planning', pm: 'art', start: rel(20), end: rel(41), contract, budget: b, cos: [], bills: [], punch: [], holdPct: null, holdRel: '', sov: secs.map(x => ({ id: x.id, name: x.name, value: x.price })), by: 'art', at: now - 2 * DAY, log: [{ by: 'art', at: now - 2 * DAY, note: 'Project created from E-1051' }] });
    put('projboard/' + pid, { no: 'P-2004', name: 'Southland Plaza: rear retaining wall', client: 'Sample Retail', siteId: 'southland', addr: 'Southland Dr SW, Calgary', status: 'Planning', pm: 'art', foreman: 'bob', crewIds: ['bob', 'art'], updAt: now,
      phases: [{ id: 'd1', name: 'Mobilize & layout', start: rel(20), end: rel(20), pct: 0, crew: [], tasks: [T('Utility locates confirmed', false), T('Engineer’s drawings stamped', true, 'art'), T('Development permit', false)] },
        { id: 'd2', name: 'Excavation', start: rel(21), end: rel(25), pct: 0, crew: ['bob'], secId: 's1', tasks: [] }, { id: 'd3', name: 'Retaining wall (block)', start: rel(26), end: rel(36), pct: 0, crew: ['bob'], secId: 's2', tasks: [] },
        { id: 'd4', name: 'Backfill & drainage', start: rel(33), end: rel(38), pct: 0, crew: ['bob'], secId: 's3', tasks: [] }, { id: 'd5', name: 'Engineer sign-off & clean-up', start: rel(39), end: rel(41), pct: 0, crew: [], secId: 's4', tasks: [] }] });
  }

  for (const [path, data] of ops) await backend.set(path, data);
  const sq = await backend.get('meta/projSeq'); if (!sq || (sq.n || 0) < 2004) await backend.set('meta/projSeq', { n: 2004 });
  return ops.filter(([p]) => p.startsWith('projects/')).length;
}
