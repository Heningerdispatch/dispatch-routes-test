// TEST COPY ONLY. Never upload this file (or this backend.js) to the real dispatch-routes repo.
// Runs the app on made-up data kept in this browser only. Nothing here can reach the real Firebase database.
window.__TEST_COPY = true;
(function () {
  const KEY = 'mock-backend-v1', DOMAIN = 'crew.dispatch-routes-a9a58.firebaseapp.com';
  const crewEmail = (id, gen) => `${id}.${gen || 1}@${DOMAIN}`, pinPw = pin => `dr-${pin}-pin`;
  const OFFICE = [['jody', 'jody@test.app'], ['art', 'art@test.app'], ['dianna', 'dianna@test.app']];

  // Shop sample: a crew member with the 🔧 Work orders & shop time switch, units in each category, and work orders in different states.
  function shopDocs(docs, users) {
    const now = Date.now(), H = 3600e3, D = 24 * H;
    docs['people/mark'] = { name: 'Mark Mechanic', role: 'crew', group: 'crew', position: 'Mechanic', extra: { shop: true }, active: true, pinUid: 'P-mark', pinV: 2, pinLen: 4, gen: 1, pinSetMs: now, phone: '403-555-0155' };
    users[crewEmail('mark', 1)] = { pw: pinPw('5555'), uid: 'P-mark' }; docs['uids/P-mark'] = { personId: 'mark', role: 'crew', active: true };
    const r = docs['roster/public'] || { people: [] }; if (!r.people.some(p => p.id === 'mark')) r.people.push({ id: 'mark', name: 'Mark Mechanic', gen: 1, pv: 2, len: 4 }); docs['roster/public'] = r;
    [['u1', 'T-12', 'Trucks', 'Ford F-350 crew cab', 'km', 182400], ['u2', 'T-14', 'Trucks', 'Ford F-550 dump', 'km', 96500], ['u3', 'TR-3', 'Trailers', '20 ft flat deck', '', null], ['u4', 'HV-021', 'Heavy equipment', 'Bobcat S650 skid steer', 'hours', 2310],
     ['u5', 'HV-030', 'Heavy equipment', 'Kubota loader', 'hours', 1480], ['u6', 'M-2', 'Mowers', 'Toro ride-on mower', 'hours', 640], ['u7', 'SW-1', 'Sweepers', 'Walk-behind power broom', 'hours', 210], ['u8', 'SE-4', 'Small equipment', 'Honda snow blower', 'hours', 95]]
      .forEach(([id, unit, cat, type, mk, m]) => { docs['assets/' + id] = { unit, cat, type, status: id === 'u4' ? 'Needs repair' : 'Operational', active: true, ...(mk ? { meterKind: mk, meter: m } : {}) }; });
    const wo = (id, no, aid, unit, title, status, extra) => { docs['wos/' + id] = { no, assetId: aid, unit, kind: 'repair', src: 'report', status, pri: 'normal', title, desc: title, by: 'bob', at: now - 2 * D, repairs: [], log: [{ by: 'bob', at: now - 2 * D, what: 'Repair request sent' }], ...extra }; };
    wo('w1', 'WO-1001', 'u4', 'HV-021', 'Hydraulic leak at the left lift cylinder', 'new', { pri: 'high', where: 'shop' });
    wo('w2', 'WO-1002', 'u1', 'T-12', 'Check engine light, rough idle', 'assigned', { tech: 'mark' });
    wo('w3', 'WO-1003', 'u6', 'M-2', 'Blade sharpening and oil change', 'progress', { tech: 'mark', kind: 'service', src: 'office' });
    wo('w4', 'WO-1004', 'u3', 'TR-3', 'Left trailer light out', 'new', {});
    docs['meta/woSeq'] = { n: 1004 };
    docs['wotime/t1'] = { woId: 'w3', woNo: 'WO-1003', assetId: 'u6', unit: 'M-2', pid: 'mark', startMs: now - D - 3 * H, endMs: now - D - H, by: 'mark', at: now - D - 3 * H, src: 'timer', edits: [] };
  }
  function addShop() { const S = JSON.parse(localStorage.getItem(KEY) || '{"docs":{},"users":{}}'); shopDocs(S.docs, S.users); localStorage.setItem(KEY, JSON.stringify(S)); }
  function sample() {
    const now = Date.now(), H = 3600e3;
    const people = { jody: ['Jody Williscroft', 'admin'], art: ['Art Koch', 'admin'], dianna: ['Dianna Clarke', 'admin'], ryan: ['Ryan Test', 'crew', '1111'], sally: ['Sally Test', 'crew', '2222'], bob: ['Bob Test', 'crew', '3333'], mike: ['Mike Test', 'crew', '4444'] };
    const sites = {
      'fidelity': ['Fidelity Building', 'Sample Properties', '6115 4 St SE', 51.0055, -114.0596],
      'chinook-lot': ['Chinook Centre Lot', 'Sample Mall Co', '6455 Macleod Trl SW', 50.9983, -114.0739],
      'southland': ['Southland Plaza', 'Sample Retail', '10 Southland Dr SW', 50.9608, -114.0800],
      'medical-506': ['506 Medical', 'Sample Properties', '506 71 Ave SW', 50.9946, -114.0715],
      'fairmore': ['Fairmore Business Park', 'Sample Properties', '7005 Fairmount Dr SE', 50.9931, -114.0559],
      'bearspaw-hall': ['Bearspaw Hall', 'Sample Community Assoc.', '25240 Nagway Rd', 51.1489, -114.3106],
      'cochrane-plaza': ['Cochrane Plaza', 'Sample Holdings', '1 Railway St W, Cochrane', 51.1894, -114.4688],
      'strathmore-bank': ['Strathmore Bank', 'Sample Bank', '100 2 Ave, Strathmore', 51.0378, -113.4003]
    };
    const routes = {
      'sidewalk-crew-1': ['sidewalk', 'Sidewalk Crew 1', ['bob'], ['fidelity', 'fairmore', 'medical-506']],
      'sidewalk-crew-2': ['sidewalk', 'Sidewalk Crew 2', ['mike'], ['chinook-lot', 'southland']],
      'plow-1': ['plow', 'Plow 1', ['bob'], ['chinook-lot', 'fidelity', 'southland']],
      'sanding-1': ['sanding', 'Sanding 1', ['mike'], ['fairmore', 'fidelity']],
      'day-crew-1d': ['day', 'Day Crew 1D', ['sally'], ['bearspaw-hall', 'cochrane-plaza', 'strathmore-bank']]
    };
    const docs = {}, users = {};
    Object.entries(people).forEach(([id, [name, role, pin]]) => {
      docs['people/' + id] = { name, role, active: true, ...({ jody: { group: 'owner' }, art: { group: 'ops' }, dianna: { group: 'office' }, ryan: { group: 'shop' } }[id] || {}), ...(pin ? { pinUid: 'P-' + id, pinV: 2, pinLen: 4, gen: 1 } : {}) };
      if (pin) { users[crewEmail(id, 1)] = { pw: pinPw(pin), uid: 'P-' + id }; docs['uids/P-' + id] = { personId: id, role, active: true }; }
    });
    OFFICE.forEach(([id, email]) => { users[email] = { pw: 'test1234', uid: 'O-' + id }; docs['uids/O-' + id] = { personId: id, role: 'admin', active: true }; });
    docs['meta/groups'] = { launched: { po: true, assets: true, contracts: true, time: true, tickets: true, sforms: true } };   // test copy: every module on
    docs['roster/public'] = { people: Object.entries(people).filter(([, p]) => p[2]).map(([id, [name]]) => ({ id, name, gen: 1, pv: 2, len: 4 })) };
    Object.entries(sites).forEach(([id, [name, owner, addr, lat, lon]]) => { docs['sites/' + id] = { name, owner, addresses: [addr], lat, lon, pinExact: true }; });
    let order = 1;
    Object.entries(routes).forEach(([id, [plan, label, members, st]]) => {
      docs['routes/' + id] = { plan, label, order: order++, color: ['#1d5fa8', '#c96a12', '#7a3db8', '#0e8f6e', '#b8323a'][order % 5], area: '', machine: '', members, crewLabel: members.map(m => people[m][0].split(' ')[0]).join(' & '), stops: st.map(siteId => ({ siteId, lo: 0.5, hi: 0.5 })), archived: false, hidden: false };
    });
    // One snow event already running, with a couple of sites done, so the dashboard and site checks have something to show.
    docs['events/sample-event'] = { name: 'Sample snow event', routes: ['sidewalk-crew-1', 'sidewalk-crew-2', 'day-crew-1d'], startMs: now - 3 * H, startedBy: 'jody', active: true };
    docs['visits/sample-1'] = { eventId: 'sample-event', routeId: 'sidewalk-crew-1', siteId: 'fidelity', n: 1, status: 'done', crew: ['bob'], startMs: now - 2.5 * H, endMs: now - 2.2 * H, startBy: 'bob', endBy: 'bob', addrTicks: [], nfMs: now - 2.3 * H, weather: { t: -9, cond: 'Light Snow', chill: -16, wind: 20, dir: 'NW', place: 'Calgary', src: 'Environment Canada' } };
    docs['visits/sample-2'] = { eventId: 'sample-event', routeId: 'day-crew-1d', siteId: 'bearspaw-hall', n: 1, status: 'done', crew: ['sally'], startMs: now - 1.5 * H, endMs: now - 1.1 * H, startBy: 'sally', endBy: 'sally', addrTicks: [], nfMs: now - 1.2 * H };
    shopDocs(docs, users);
    return { docs, users };
  }

  // Load a backup file saved from the real app (Import & backup → Save backup file) into this test copy.
  // Everyone in it gets crew PIN 1234 here; office test logins are linked to Jody, Art and Dianna if found by first name.
  function fromBackup(j) {
    const docs = {}, users = {};
    for (const c of ['sites', 'routes', 'people', 'events', 'visits', 'meta']) for (const d of j[c] || []) { const { id, ...rest } = d; docs[c + '/' + id] = rest; }
    const people = (j.people || []).filter(p => p.active !== false);
    people.forEach(p => {
      const gen = 1, uid = 'P-' + p.id;
      docs['people/' + p.id] = { ...docs['people/' + p.id], pinUid: uid, pinV: 2, pinLen: 4, gen };
      users[crewEmail(p.id, gen)] = { pw: pinPw('1234'), uid };
      docs['uids/' + uid] = { personId: p.id, role: p.role || 'crew', active: true };
    });
    docs['roster/public'] = { people: people.map(p => ({ id: p.id, name: p.name, gen: 1, pv: 2, len: 4 })).sort((a, b) => a.name.localeCompare(b.name)) };
    OFFICE.forEach(([first, email]) => {
      const p = people.find(x => new RegExp('^' + first + '\\b', 'i').test((x.name || '').trim()));
      users[email] = { pw: 'test1234', uid: 'O-' + first };
      docs['uids/O-' + first] = { personId: p ? p.id : first, role: 'admin', active: true };
      if (!p) docs['people/' + first] = { name: first[0].toUpperCase() + first.slice(1) + ' (test)', role: 'admin', active: true };
    });
    return { docs, users };
  }

  if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify(sample()));

  const help = `TEST COPY: made-up data, kept in this browser only. Nothing you do here changes the real app.

Office sign-in (office page): jody@test.app, art@test.app or dianna@test.app – password test1234
Crew sign-in (crew app) with the sample data: Ryan 1111 · Sally 2222 · Bob 3333 · Mike 4444
After loading your real backup: every person's PIN is 1234.

Each phone or browser has its own test data. Open two tabs to be the office and a crew at the same time.`;

  function banner() {
    const b = document.createElement('div');
    b.style.cssText = 'position:sticky;top:0;z-index:9999;background:#ff8a00;color:#1b1b1b;font:700 14px/1.3 system-ui,sans-serif;padding:7px 10px;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:space-between';
    b.innerHTML = '<span>🧪 TEST COPY – fake data, not the real app</span><span style="display:flex;gap:6px;flex-wrap:wrap"></span>';
    const box = b.lastChild, btn = (t, fn) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.style.cssText = 'font:600 13px system-ui;padding:4px 9px;border-radius:7px;border:1.5px solid #1b1b1b;background:#fff3e0;color:#1b1b1b;cursor:pointer'; x.onclick = fn; box.appendChild(x); };
    btn('Sign-ins', () => alert(help));
    btn('Load my real backup', () => {
      const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
      f.onchange = async () => {
        try {
          const j = JSON.parse(await f.files[0].text());
          if (!j.sites || !j.routes) throw new Error('not a backup');
          if (!confirm(`Replace the test data with this backup? (${j.sites.length} sites, ${j.routes.length} routes, ${(j.people || []).length} people, ${(j.events || []).length} snow events). Your real app isn't touched.`)) return;
          localStorage.setItem(KEY, JSON.stringify(fromBackup(j))); sessionStorage.clear(); location.reload();
        } catch (e) { alert('That file isn’t a backup from Import & backup → Save backup file.'); }
      };
      f.click();
    });
    btn('Add sample hours', () => { if (confirm('Fill the time clock with sample hours from Nov 4 to today (three pay periods)? Any time-clock data already in this test copy is replaced.')) import('./test-time-sample.js').then(m => m.addSample()).catch(e => alert('Could not add sample hours: ' + e.message)); });
    btn('Add sample safety', () => { if (confirm('Fill the Safety module with sample records (meetings, inspections, incidents, training, quiz, a policy to sign)? Safety records already in this test copy are replaced.')) import('./test-safety-sample.js').then(m => m.addSafetySample()).catch(e => alert('Could not add sample safety records: ' + e.message)); });
    btn('Add sample shop', () => { if (confirm('Add a mechanic (Mark Mechanic, PIN 5555), 8 units and some work orders to try the shop side? Existing data stays.')) { addShop(); location.reload(); } });
    btn('Add sample projects', () => { if (confirm('Add 4 sample construction projects (schedules, daily logs, POs, change orders, progress bills)? Projects already in this test copy stay.')) import('./test-proj-sample.js').then(m => m.addProjectSample()).then(n => { alert(n + ' sample projects added. Open Projects.'); location.reload(); }).catch(e => alert('Could not add sample projects: ' + e.message)); });
    btn('Add sample estimates', () => { if (confirm('Add 5 sample estimates (one with a PDF site plan already measured in 📐 Measure plans, one traced on the satellite map)? Estimates already in this test copy stay.')) import('./test-est-sample.js').then(m => m.addEstimateSample()).then(n => { alert(n + ' sample estimates added. Open Sales & Invoicing → Estimates.'); location.reload(); }).catch(e => alert('Could not add sample estimates: ' + e.message)); });
    btn('Reset test data', () => { if (confirm('Wipe this test copy back to the sample data?')) { localStorage.removeItem(KEY); sessionStorage.clear(); Object.keys(localStorage).filter(k => k.startsWith('test:')).forEach(k => localStorage.removeItem(k)); location.reload(); } });
    document.body.prepend(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', banner); else banner();
})();
