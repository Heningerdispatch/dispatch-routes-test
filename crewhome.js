// Crew app home: big module buttons instead of small icons along the top.
// My route (sites, FLHAs, field tickets) · Address Book · Pre-use inspection · Repair request · Report an incident · Safety documents · POs · Work orders · My profile.
// My profile: their own contact details and emergency contacts (profiles/{pid}, also copied into onboarding if they have one), and their
// tickets & certificates (sfcerts with fromCrew: true; the office sees them in Safety → Employee profiles).
import { $, $$, esc, toast, errText, addrList, mapLink, shrinkPhoto, fmtPhone } from './common.js';
import { CERT_KINDS } from './safetyforms.js';

let H = null;   // { backend, me, people, sites, app, title, can: () => ({ eq, shop, sf, po }), routeInfo: () => ({ running, picked, label }), go(view), act(name) }
const P = { prof: null, onb: null, certs: [], subs: [], q: '' };

export function startCrewHome(ctx) {
  H = ctx; P.subs.forEach(u => u()); P.subs = [];
  const re = () => { if (H.view() === 'profile') showProfile(); };
  P.subs.push(ctx.backend.watch('profiles/' + ctx.me(), d => { P.prof = d; re(); }, () => {}));
  P.subs.push(ctx.backend.watch('onboard/' + ctx.me(), d => { P.onb = d; re(); }, () => {}));
  P.subs.push(ctx.backend.watchList('sfcerts', [['pid', '==', ctx.me()]], cs => { P.certs = cs; re(); }, () => {}));
  return () => { P.subs.forEach(u => u()); P.subs = []; };
}

const tile = (k, icon, label, sub, cls = '') => `<button type="button" class="chtile ${cls}" data-ch="${k}"><span class="chi">${icon}</span><b>${esc(label)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</button>`;

export function showHome() {
  const me = H.people().find(p => p.id === H.me()) || {}, c = H.can(), r = H.routeInfo(), hr = new Date().getHours();
  H.title('HL');
  H.app.innerHTML = `<div class="chhead"><h2>Good ${hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening'}${me.name ? ', ' + esc(me.name.split(' ')[0]) : ''}</h2></div>
    ${r.running && r.picked ? `<button type="button" class="banner info chcont" data-ch="route">▶ <b>Continue: ${esc(r.label)}</b> <span class="small">your sites and FLHAs</span></button>` : ''}
    <div class="chgrid">
      ${tile('route', '🗺️', r.running ? (r.picked ? 'My route' : 'Pick my route') : 'My route', r.running ? 'Sites, FLHAs, field tickets' : 'No snow event running', r.running ? 'hot' : '')}
      ${tile('addr', '📍', 'Address Book', 'Find a site, open the map')}
      ${c.eq ? tile('pre', '✅', 'Pre-use inspection', 'Before you use a unit') : ''}
      ${c.eq ? tile('rep', '🛠️', 'Repair request', 'Field or shop repair') : ''}
      ${c.sf ? tile('inc', '⚠️', 'Report an incident', 'or a hazard') : ''}
      ${c.sf ? tile('docs', '📘', 'Safety documents', 'Manual, policies, forms') : ''}
      ${c.po ? tile('po', '🧾', 'Purchase orders', '') : ''}
      ${c.shop ? tile('wo', '🔧', 'Work orders', 'The shop’s list') : c.eq ? tile('wo', '🔧', 'My equipment reports', 'Pre-use & repairs') : ''}
      ${tile('me', '👤', 'My profile', 'Contacts, tickets & certificates')}
    </div>`;
  $$('[data-ch]', H.app).forEach(b => b.onclick = () => H.act(b.dataset.ch));
}

/* ---------- Address Book ---------- */
export function showAddr() {
  H.title('Address Book');
  const rows = () => { const w = P.q.toLowerCase().split(/\s+/).filter(Boolean), list = Object.values(H.sites()).filter(s => !s.archived && w.every(x => [s.name, s.owner || '', ...addrList(s.addresses)].join(' ').toLowerCase().includes(x))).sort((a, b) => a.name.localeCompare(b.name));
    return (list.slice(0, 200).map(s => `<div class="chaddr"><div><b>${esc(s.name)}</b><div class="small">${addrList(s.addresses).map(esc).join(' / ') || '<span class="muted">No address</span>'}</div></div><a class="btn sm" href="${esc(mapLink(s))}" target="_blank" rel="noopener">📍 Map</a></div>`).join('')
      || '<p class="muted" style="padding:12px">No addresses match.</p>') + (list.length > 200 ? `<p class="small muted" style="padding:8px 12px">Showing 200 of ${list.length}: type more to narrow it.</p>` : ''); };
  H.app.innerHTML = `<div class="card"><input id="chQ" type="search" placeholder="🔍 Site name, client or address" value="${esc(P.q)}" autocomplete="off"></div><div class="card" style="padding:0" id="chA">${rows()}</div>`;
  const q = $('#chQ', H.app); q.oninput = () => { P.q = q.value; $('#chA', H.app).innerHTML = rows(); };
}

/* ---------- My profile ---------- */
const empNow = () => { const a = (P.prof && P.prof.emp) || null, b = (P.onb && P.onb.emp) || null; return !a ? b || {} : !b ? a : ((a.at || 0) >= (b.at || 0) ? a : b); };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dL = k => k ? new Date(k + 'T12:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
export function showProfile() {
  H.title('My profile');
  const me = H.people().find(p => p.id === H.me()) || {}, em = empNow(), eg = [...(em.emerg || []), {}, {}].slice(0, 2), t = today();
  const soon = (() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10); })();
  H.app.innerHTML = `<div class="card"><h2 style="margin-top:0">${esc(me.name || '')}</h2><p class="small muted" style="margin:0">${esc([me.position, me.phone ? 'work phone ' + me.phone : ''].filter(Boolean).join(' · '))}</p>
      <p class="small muted" style="margin:4px 0 0">To change your name, position or work phone, ask the office.</p></div>
    <div class="card"><h3 style="margin-top:0">My contact details</h3><p class="small muted" style="margin-top:0">Only the office and your supervisors see these. Payroll details (SIN, banking) go to payroll on paper, not in the app.</p>
      <div class="two"><label class="f">Mobile phone<input data-e="phone" type="tel" value="${esc(em.phone || '')}"></label><label class="f">Other phone<input data-e="alt" type="tel" value="${esc(em.alt || '')}"></label></div>
      <label class="f">Email<input data-e="email" type="email" value="${esc(em.email || '')}" placeholder="you@example.com"></label>
      <label class="f">Mailing address<input data-e="addr" value="${esc(em.addr || '')}"></label><label class="f">City, province, postal code<input data-e="city" value="${esc(em.city || '')}"></label>
      ${eg.map((e, i) => `<h3>Emergency contact ${i + 1}${i ? ' (optional)' : ''}</h3><div class="two"><label class="f">Name<input data-g="${i}|name" value="${esc(e.name || '')}"></label><label class="f">Relationship<input data-g="${i}|rel" value="${esc(e.rel || '')}" placeholder="e.g. spouse"></label></div>
        <div class="two"><label class="f">Phone<input data-g="${i}|phone" type="tel" value="${esc(e.phone || '')}"></label><label class="f">Email<input data-g="${i}|email" type="email" value="${esc(e.email || '')}"></label></div>`).join('')}
      <button class="btn primary full" type="button" id="chSave" style="margin-top:12px">Save my details</button>${em.at ? `<p class="small muted" style="margin:6px 0 0">Last updated ${esc(new Date(em.at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }))}</p>` : ''}</div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">My tickets & certificates</h3><button class="btn sm primary" type="button" id="chCert">+ Add</button></div>
      <p class="small muted">First aid, WHMIS, driver’s licence, ground disturbance and so on. Take a photo of the card; the office checks it and keeps it on your file.</p>
      ${P.certs.length ? `<ul class="tclist">${[...P.certs].sort((a, b) => String(a.kind).localeCompare(String(b.kind))).map(c => `<li><b>${esc(c.kind)}</b>${c.no ? ` <span class="small muted">#${esc(c.no)}</span>` : ''} ${c.expires ? `<span class="tag ${c.expires < t ? 'red' : c.expires <= soon ? 'amber' : 'green'}">${c.expires < t ? 'expired' : 'expires'} ${esc(dL(c.expires))}</span>` : ''}${c.fromCrew && !c.checked ? ' <span class="small muted">· sent to the office</span>' : ''}</li>`).join('')}</ul>` : '<p class="muted small">None on file yet.</p>'}</div>`;
  $('#chSave', H.app).onclick = async () => {
    const e = { ...em }; $$('[data-e]', H.app).forEach(i => { e[i.dataset.e] = i.type === 'tel' ? fmtPhone(i.value) : i.value.trim(); });
    const g = [{}, {}]; $$('[data-g]', H.app).forEach(i => { const [n, k] = i.dataset.g.split('|'); g[+n][k] = i.type === 'tel' ? fmtPhone(i.value) : i.value.trim(); });
    e.emerg = g.filter(x => x.name || x.phone); e.at = Date.now();
    if (!e.emerg.length) return toast('Add at least one emergency contact', 'bad');
    try { await H.backend.set('profiles/' + H.me(), { emp: e, upd: Date.now() }, { merge: true });
      if (P.onb) await H.backend.update('onboard/' + H.me(), { emp: e, upd: Date.now() }).catch(() => {});
      toast('Saved'); } catch (er) { toast(errText(er), 'bad'); } };
  $('#chCert', H.app).onclick = certForm;
}
function certForm() {
  let pics = [];
  const ov = document.createElement('div'); ov.className = 'pdfv'; document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  const close = () => { ov.remove(); document.body.style.overflow = ''; };
  const paint = () => {
    ov.innerHTML = `<div class="pdfvh"><button class="btn sm" type="button" data-x>‹ Cancel</button><b class="pdfvt">Add a ticket or certificate</b></div><div class="wrap" style="padding-top:12px"><div class="card">
      <datalist id="chCK">${CERT_KINDS.map(k => `<option value="${esc(k)}">`).join('')}</datalist>
      <label class="f">What is it?<input id="ckK" list="chCK" placeholder="e.g. First Aid / CPR" value="${esc(ov.dataset.k || '')}"></label>
      <div class="two"><label class="f">Number (optional)<input id="ckN" value="${esc(ov.dataset.n || '')}"></label><label class="f">Issued by (optional)<input id="ckB" value="${esc(ov.dataset.b || '')}"></label></div>
      <div class="two"><label class="f">Date issued<input id="ckI" type="date" value="${esc(ov.dataset.i || '')}"></label><label class="f">Expires (blank if it doesn’t)<input id="ckE" type="date" value="${esc(ov.dataset.e || '')}"></label></div>
      <label class="f">Photos of the card (front and back)</label><div class="row" style="gap:8px;flex-wrap:wrap">${pics.map((u, i) => `<span style="position:relative"><img src="${u}" alt="" style="height:90px;border-radius:6px;border:1px solid var(--line)"><button type="button" class="btn sm" data-rm="${i}" style="position:absolute;top:2px;right:2px;padding:0 6px">✕</button></span>`).join('')}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px"><label class="btn">📷 Take a photo<input type="file" accept="image/*" capture="environment" hidden id="ckCam"></label><label class="btn">⬆️ Choose a photo<input type="file" accept="image/*" hidden id="ckUp"></label></div>
      <button class="btn primary full" type="button" id="ckSave" style="margin-top:14px">Send to the office</button></div></div>`;
    const keep = () => { ['k', 'n', 'b', 'i', 'e'].forEach(k => { const el = $('#ck' + k.toUpperCase(), ov); if (el) ov.dataset[k] = el.value; }); };
    $('[data-x]', ov).onclick = close;
    $$('[data-rm]', ov).forEach(b => b.onclick = () => { keep(); pics.splice(+b.dataset.rm, 1); paint(); });
    const add = async inp => { const f = inp.files[0]; if (!f) return; keep(); if (pics.length >= 2) return toast('Two photos at most: front and back', 'bad');
      try { pics.push(await shrinkPhoto(f, '')); paint(); } catch (e) { toast(errText(e), 'bad'); } };
    $('#ckCam', ov).onchange = e => add(e.target); $('#ckUp', ov).onchange = e => add(e.target);
    $('#ckSave', ov).onclick = async () => { keep(); const kind = (ov.dataset.k || '').trim(); if (!kind) return toast('Say what it is', 'bad'); if (!pics.length) return toast('Add a photo of the card', 'bad');
      if (pics.join('').length > 880000) return toast('The photos are too big together: remove one', 'bad');
      try { await H.backend.set('sfcerts/' + H.backend.newId('sfcerts'), { pid: H.me(), kind, no: (ov.dataset.n || '').trim(), by: (ov.dataset.b || '').trim(), issued: ov.dataset.i || '', expires: ov.dataset.e || '', pics, photo: pics[0], fromCrew: true, upd: Date.now(), updBy: H.me() });
        toast('Sent to the office'); close(); } catch (e) { toast(errText(e), 'bad'); } };
  };
  paint();
}
