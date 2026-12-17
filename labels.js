// QR labels for assets (trucks, trailers, equipment, small tools) and inventory bins, printed on sheet labels in an office laser printer.
// A label's QR code is a link: the phone's camera opens the crew app on that unit (?u=HV-004) or bin (?inv=<item id>).
// Sheet sizes are in SHEETS; adding a size is one more line. Each computer keeps its own nudge (printers feed a little differently).
import { $, $$, esc, toast, docWin } from './common.js';
import { qrSvg } from './qr.js';

// Letter sheets, inches. Labels are centred on the sheet unless a sheet gives its own margins and gaps.
export const SHEETS = [
  { id: 'S-21909', name: 'Uline S-21909 · 3 × 3" weather-resistant (6 per sheet)', w: 3, h: 3, cols: 2, rows: 3, gx: 0.5, gy: 0.375 },
  { id: 'S-21908', name: 'Uline S-21908 · 3 × 2" weather-resistant (10 per sheet)', w: 3, h: 2, cols: 2, rows: 5, gx: 0.5, gy: 0 },
  { id: 'S-16644', name: 'Uline S-16644 · 4 × 2" weather-resistant (10 per sheet)', w: 4, h: 2, cols: 2, rows: 5, gx: 0.1875, gy: 0 },
  { id: 'S-20179', name: 'Uline S-20179 · 4 × 1⅓" weather-resistant (14 per sheet)', w: 4, h: 4 / 3, cols: 2, rows: 7, gx: 0.1875, gy: 0 },
  { id: 'S-21907', name: 'Uline S-21907 · 3 × 1" weather-resistant (18 per sheet)', w: 3, h: 1, cols: 2, rows: 9, gx: 0.5, gy: 0 },
];
const PAGE_W = 8.5, PAGE_H = 11;
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

// The app's address (crew app), so a label scanned with any phone camera opens it.
export const appBase = () => new URL('./', location.href).href.replace(/admin\.html.*$/, '');
export const unitLink = unit => appBase() + '?u=' + encodeURIComponent(unit);
export const binLink = id => appBase() + '?inv=' + encodeURIComponent(id);
// Opened from a label (?u= / ?inv=): kept for this tab until the app has signed in and loaded, then opened once.
export function takeScanParams() { try { const p = new URLSearchParams(location.search), u = p.get('u'), inv = p.get('inv');
  if (u || inv) { sessionStorage.setItem('hl-scan', JSON.stringify({ u, inv, at: Date.now() })); p.delete('u'); p.delete('inv'); history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash); } } catch (e) {} }
// run(scan) returns true once it has opened it (or given up); it's retried for up to 20 seconds while data loads.
export function openPendingScan(run) { let s = null; try { s = JSON.parse(sessionStorage.getItem('hl-scan') || 'null'); } catch (e) {} if (!s || Date.now() - s.at > 10 * 60e3) return;
  let n = 0; const t = setInterval(() => { n++; let ok = false; try { ok = run(s); } catch (e) { ok = false; }
    if (ok || n > 40) { clearInterval(t); try { sessionStorage.removeItem('hl-scan'); } catch (e) {} if (!ok) toast('Couldn’t open that label. Check the unit # on it.', 'bad'); } }, 500); }
// What a scan gave us: { u } for a unit label, { inv } for a bin label, or { raw } for anything else (a barcode, a typed unit #).
export function readScan(text) {
  const t = String(text || '').trim(); if (!t) return {};
  try { const url = new URL(t); const u = url.searchParams.get('u'), inv = url.searchParams.get('inv'); if (u) return { u }; if (inv) return { inv }; } catch (e) {}
  return { raw: t };
}

const geo = (s, nudge) => {
  const gx = s.gx || 0, gy = s.gy || 0;
  const left = s.left ?? (PAGE_W - s.cols * s.w - (s.cols - 1) * gx) / 2, top = s.top ?? (PAGE_H - s.rows * s.h - (s.rows - 1) * gy) / 2;
  return { gx: gx + (+nudge.gx || 0), gy: gy + (+nudge.gy || 0), left: left + (+nudge.x || 0), top: top + (+nudge.y || 0) };
};

// One label's insides. Square labels: logo line, big QR, unit # under it. Wide labels: QR on the left, words on the right.
// Big text size: one line when it fits, else up to two lines (long inventory names). Bold text is about 0.64 em per letter.
const fit = (txt, inches, max) => { const n = Math.max(1, String(txt || '').length), one = Math.floor(inches * 72 / (n * 0.64)); return one >= 14 ? Math.min(max, one) : Math.max(9, Math.min(16, Math.floor(inches * 72 / (Math.ceil(n / 2) * 0.64)))); };
function labelHTML(l, s) {
  const logo = new URL('logo.png', location.href).href;
  if (s.h >= 2.5 && s.w / s.h < 1.4) {
    const q = Math.min(s.w, s.h) - 1.25;
    return `<div class="sq"><div class="hd"><img src="${logo}" alt="">HENINGER LANDSCAPING</div><div class="qr" style="width:${q}in;height:${q}in">${qrSvg(l.link)}</div>
      <div class="big" style="font-size:${fit(l.big, s.w - 0.3, 26)}pt">${esc(l.big)}</div><div class="sub">${esc(l.sub || '')}</div><div class="ft">${esc(l.foot || '')}</div></div>`;
  }
  const q = s.h - (s.h >= 1.3 ? 0.24 : 0.12), small = s.h < 1.3;
  return `<div class="wd"><div class="qr" style="width:${q}in;height:${q}in">${qrSvg(l.link)}</div><div class="tx">
    ${small ? '' : `<div class="hd"><img src="${logo}" alt="">HENINGER LANDSCAPING</div>`}<div class="big" style="font-size:${fit(l.big, s.w - q - 0.4, small ? 20 : 26)}pt">${esc(l.big)}</div>
    <div class="sub">${esc(l.sub || '')}</div>${small ? '' : `<div class="ft">${esc(l.foot || '')}</div>`}</div></div>`;
}

// labels: [{ link, big, sub, foot }]. start: first empty spot on a part-used sheet (1 = top left, across then down). test: outlines only, for plain paper.
export function printLabels(labels, { sheet, start = 1, nudge = {}, test = false, title = 'QR labels' } = {}) {
  const s = SHEETS.find(x => x.id === sheet) || SHEETS[0], G = geo(s, nudge), per = s.cols * s.rows;
  const slots = test ? Array.from({ length: per }, (_, i) => ({ test: i + 1 })) : [...Array(Math.max(0, start - 1)).fill(null), ...labels];
  const pages = []; for (let i = 0; i < slots.length; i += per) pages.push(slots.slice(i, i + per));
  const body = pages.map(pg => `<div class="page">${pg.map((l, i) => { if (!l) return ''; const c = i % s.cols, r = Math.floor(i / s.cols);
    return `<div class="lab${test ? ' t' : ''}" style="left:${G.left + c * (s.w + G.gx)}in;top:${G.top + r * (s.h + G.gy)}in;width:${s.w}in;height:${s.h}in">${test ? `<b>${l.test}</b><span>${esc(s.w)} × ${esc(Math.round(s.h * 100) / 100)}"</span>` : labelHTML(l, s)}</div>`; }).join('')}</div>`).join('');
  const w = docWin(); if (!w) { toast('Allow pop-ups for this page to print', 'bad'); return; }
  w.document.open();
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page{size:letter portrait;margin:0} *{box-sizing:border-box} body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .page{position:relative;width:8.5in;height:11in;overflow:hidden;break-after:page}.page:last-child{break-after:auto}
    .lab{position:absolute;overflow:hidden;border-radius:0.1in}.lab.t{border:1px dashed #444;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:28pt}.lab.t span{font-size:11pt;color:#555}
    .sq{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:0.14in 0.15in 0.08in;text-align:center}
    .hd{display:flex;align-items:center;gap:0.06in;font-size:7.5pt;font-weight:700;letter-spacing:.06em;color:#20412a}.hd img{height:0.24in}
    .sq .qr{margin:0.05in 0 0.02in}.qr svg{display:block;width:100%;height:100%}
    .big{font-size:26pt;font-weight:800;line-height:1.05;letter-spacing:.01em;max-height:2.2em;overflow:hidden;overflow-wrap:anywhere}.sq>*{flex-shrink:0}.sub{font-size:8.5pt;line-height:1.15;max-height:2.3em;overflow:hidden;margin-top:0.03in}.ft{font-size:6.5pt;color:#333;margin-top:auto}
    .wd{height:100%;display:flex;align-items:center;gap:0.1in;padding:0.06in 0.12in}.wd .tx{min-width:0;display:flex;flex-direction:column;justify-content:center;height:100%}.wd .hd{margin-bottom:0.03in}.wd .ft{margin-top:0.04in}
    .tip{font:12px system-ui;padding:8px 12px;background:#fff3cd;border-bottom:1px solid #e0c36a}@media print{.tip{display:none}}
  </style></head><body><div class="tip">${test ? 'Line-up test: print on <b>plain paper</b>, hold it over a label sheet against a window and check the boxes sit on the labels.' : 'Print at <b>Actual size / 100%</b> (not “Fit to page”). On the Brother, pick paper type <b>Labels</b>.'}</div>${body}
  <script>window.onload=()=>setTimeout(()=>print(),400)<\/script></body></html>`);
  w.document.close();
}

/* The office dialog: tick what to print, pick the sheet, print. items: [{ id, group, big, sub, link, foot }]. */
export function labelDialog(dialog, { title, items, preset = [], foot = '' }) {
  const NK = 'hl-label-nudge', SK = 'hl-label-sheet';
  let sheet = lsGet(SK, SHEETS[0].id); const nudges = lsGet(NK, {}), sel = new Set(preset);
  const groups = [...new Set(items.map(i => i.group || 'Other'))];
  const N = () => nudges[sheet] || {};
  const d = dialog(title, `
    <label class="f" for="lbS">Label sheet</label><select id="lbS">${SHEETS.map(s => `<option value="${s.id}" ${s.id === sheet ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
    <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:6px;align-items:flex-end">
      <div><label class="f" for="lbStart">Start at label #</label><input id="lbStart" type="number" min="1" value="1" style="width:90px"></div>
      <div><label class="f" for="lbCopies">Copies of each</label><input id="lbCopies" type="number" min="1" max="10" value="1" style="width:90px"></div>
      <div class="small muted" style="flex:1 1 200px">Use <b>Start at label #</b> to finish a part-used sheet (1 is top left, then across).</div></div>
    <details style="margin-top:6px"><summary class="small">Labels printing a little off? Nudge them (this computer only)</summary>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">${[['x', 'Right (in)'], ['y', 'Down (in)'], ['gx', 'Wider gap across'], ['gy', 'Taller gap down']].map(([k, l]) => `<div><label class="f" for="lbN${k}">${l}</label><input id="lbN${k}" data-nk="${k}" type="number" step="0.03125" style="width:100px"></div>`).join('')}</div>
      <p class="small muted">Use minus numbers to go left or up. 0.0625 is a sixteenth of an inch.</p></details>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin:10px 0 4px;align-items:center"><input id="lbQ" type="search" placeholder="🔍 Find" style="flex:1 1 180px;width:auto"><button class="btn sm" type="button" id="lbAll">Tick all shown</button><button class="btn sm" type="button" id="lbNone">Clear</button><b class="small" id="lbN"></b></div>
    <div id="lbList" style="max-height:42vh;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:4px 8px"></div>
    ${foot ? `<p class="small muted">${foot}</p>` : ''}`,
    [{ label: 'Cancel' }, { label: '📏 Line-up test', run: () => go(true) }, { label: '🖨 Print labels', cls: 'primary', run: () => go(false) }]);
  const fill = () => { const n = N(); $$('[data-nk]', d).forEach(i => { i.value = n[i.dataset.nk] || ''; }); };
  const count = () => { const s = SHEETS.find(x => x.id === sheet), k = sel.size * Math.max(1, +$('#lbCopies', d).value || 1), pg = Math.ceil((k + (+$('#lbStart', d).value || 1) - 1) / (s.cols * s.rows));
    $('#lbN', d).textContent = sel.size ? `${k} label${k === 1 ? '' : 's'} · ${pg} sheet${pg === 1 ? '' : 's'}` : 'None ticked'; };
  const paint = () => { const w = ($('#lbQ', d).value || '').toLowerCase().split(/\s+/).filter(Boolean);
    const shown = items.filter(i => w.every(t => [i.big, i.sub, i.group].join(' ').toLowerCase().includes(t)));
    $('#lbList', d).innerHTML = groups.map(g => { const gi = shown.filter(i => (i.group || 'Other') === g); if (!gi.length) return '';
      return `<div style="margin:6px 0 2px" class="row"><b class="small">${esc(g)}</b> <button class="link small" type="button" data-lbg="${esc(g)}">tick these ${gi.length}</button></div>${gi.map(i => `<label style="display:flex;gap:8px;align-items:center;margin:0;padding:3px 0;font-weight:400"><input type="checkbox" data-lbi="${esc(i.id)}" style="width:auto;margin:0" ${sel.has(i.id) ? 'checked' : ''}><b>${esc(i.big)}</b><span class="small muted">${esc(i.sub || '')}</span></label>`).join('')}`; }).join('') || '<p class="small muted">Nothing matches.</p>';
    $$('[data-lbi]', d).forEach(c => c.onchange = () => { c.checked ? sel.add(c.dataset.lbi) : sel.delete(c.dataset.lbi); count(); });
    $$('[data-lbg]', d).forEach(b => b.onclick = () => { shown.filter(i => (i.group || 'Other') === b.dataset.lbg).forEach(i => sel.add(i.id)); paint(); });
    count(); return shown; };
  $('#lbS', d).onchange = () => { sheet = $('#lbS', d).value; lsSet(SK, sheet); fill(); count(); };
  $$('[data-nk]', d).forEach(i => i.onchange = () => { nudges[sheet] = { ...N(), [i.dataset.nk]: +i.value || 0 }; lsSet(NK, nudges); });
  $('#lbQ', d).oninput = paint; ['#lbStart', '#lbCopies'].forEach(k => $(k, d).oninput = count);
  $('#lbAll', d).onclick = () => { paint().forEach(i => sel.add(i.id)); paint(); };
  $('#lbNone', d).onclick = () => { sel.clear(); paint(); };
  const go = test => { if (!test && !sel.size) return toast('Tick at least one', 'bad');
    const copies = Math.min(10, Math.max(1, +$('#lbCopies', d).value || 1)), list = items.filter(i => sel.has(i.id)).flatMap(i => Array(copies).fill(i));
    printLabels(list, { sheet, start: Math.max(1, +$('#lbStart', d).value || 1), nudge: N(), test, title }); };
  fill(); paint();
  return d;
}
