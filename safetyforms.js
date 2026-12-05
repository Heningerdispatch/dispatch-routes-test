// Office safety forms (Safety → Safety forms). Built from Heninger's own paper forms (Dec 2026):
// safety meeting, emergency drill, pre-use inspection, work site inspection, worker orientation, visitor log,
// incident & investigation report, formal hazard assessment. Office only for now.
// Each completed form is one doc in `sforms`: { type, data, title, date, by, at, upd, updBy }.
// Signatures and sketches are small PNGs kept in the record; photos are shrunk JPEGs (a record must stay under ~900 KB).
import { $, $$, esc, toast, errText, twoTap } from './common.js';

let X = null;
const SF = { list: [], sigs: {}, view: 'list', draft: null, type: '', q: '', ready: false };
// Signatures people gave on their own phone: sfsigs/{formId}_{personId} = { formId, pid, name, sig, at }.
const phoneSig = (formId, a) => formId && a && a.pid ? SF.sigs[formId + '_' + a.pid] : null;
const attSigned = (formId, a) => !!(a.sig || phoneSig(formId, a));
const YNA = ['Yes', 'No', 'N/A'];
const N5 = ['1', '2', '3', '4', '5'];

/* ---------- The forms ----------
   Field types: text, date, time, area (big text), person / site / unit (text with suggestions), radio, checks (tick any; other: true adds "Other"),
   ynna (Yes / No / N/A + comment for each item), okd (OK / Defect / N/A per item, grouped by the equipment ticked in `kinds`),
   ticks (tick + note per item), matrix (tick grid + note), table (rows; action: true makes each row an action item with a Done tick),
   fixed (one row per label), sig (signature), sketch (draw), photos, h (section heading), note (text). `when` shows a field only if it returns true. */
const AGENDA = ['Review of last meeting minutes / follow-ups', 'Incidents / near misses since last meeting', 'Hazard identification & controls', 'Equipment / vehicle inspections & maintenance',
  'PPE requirements & compliance', 'Emergency procedures / muster point / first aid', 'Training updates / competency checks', 'Safety alerts / bulletins / seasonal hazards', 'Worker concerns / suggestions',
  'Reminders (speeding, distractions, housekeeping)'];
const PREUSE = {
  Truck: ['Fuel / Oil / Antifreeze / Brake Fluid', 'Exhaust', 'Mirrors & Horn', 'Wipers / Washers / Windshield', 'Lights (Brake, Marker, Taillights, Signal)', 'Tires & Wheel Nuts', 'Brakes / Steering', '5th Wheel Ball Lock'],
  Trailer: ['Receiver Hitch Secured (Pin)', 'Receiver Ball', 'Hitch Secure Locked', 'Hitch Safety Chains Criss-Crossed', 'Lights (Brake, Signal, Taillights, Marker)', 'Electrical Plug Connectors', 'Deck Condition', 'Load Secured (Straps / Chains)', 'Loading Ramp Secured'],
  'Earth Moving Equipment': ['Belts / Hoses / Air Filter / Wires / Cables / Terminals', 'Fuel / Oil / Coolant / Hydraulic Oil / Transmission Oil', 'Mirrors / Horn / Lights / Strobes', 'Hydraulic Cylinders / Rods / Pin Locks',
    'Hydraulic Hoses / Lines / Fittings', 'Tires / Wheels / Tracks / Axles / Sprockets / Rollers', 'Drive / Steering / Braking / Turret Rotate', 'Unit Starts / Instrument or System Warnings', 'Lift Arms / Boom / Dipper / Attachment', 'Accessories / Auxiliary Controls']
};
const ORIENT = [
  ['Company Overview & Policies', ['Health and Safety Policy', 'Violence & Harassment Policy', 'Workplace Conduct / Code of Ethics', 'Fit for Duty expectations (e.g., substance use)', 'Disciplinary procedures']],
  ['OH&S Rights & Responsibilities', ['Right to Know, Participate, and Refuse Unsafe Work', 'Roles & responsibilities of workers, supervisors, management', 'How to report hazards or unsafe conditions', 'How to report incidents, injuries, or near misses', 'Use and access to SDS (Safety Data Sheets)', 'Emergency response plans & muster point locations']],
  ['Job Specific Training', ['Job duties and expectations', 'Required licenses/certifications (First Aid, WHMIS, etc.)', 'Safe Operating Procedures (SOPs & SWPs) relevant to the role', 'Equipment and tool training (e.g., skid steer, mower, etc.)', 'PPE requirements and proper use', 'Housekeeping and cleanliness standards']],
  ['Hazard Identification & Control', ['Formal and field-level hazard assessments', 'Types of hazards on worksites (traffic, sharp tools, etc.)', 'Corrective controls and procedures', 'Site-specific hazards and rules', 'Use of cones and barricades to protect the public']],
  ['Safety Practices & Reporting', ['First Aid procedures and locations of kits', 'Fire extinguisher use and locations', 'Incident, near miss, and unsafe condition reporting procedure', 'Emergency response and emergency contact']],
  ['Additional Orientation Items', ['Site tours / yard walkthrough completed', 'Reviewed use of cell phones, or communication tools']]];
const SITEINSP = [
  ['General Safety', ['Housekeeping and work area is orderly', 'Signage and barriers are in place as needed', 'First aid and fire extinguishers are accessible', 'Workers are aware of emergency procedures', 'Communication devices are available and functioning']],
  ['Equipment & Tools', ['Equipment condition is acceptable', 'Guards and safety devices are in place and working']],
  ['Personal Protective Equipment', ['Is PPE worn and properly used when required', 'Is PPE in good condition']],
  ['Environmental / Chemical Handling', ['SDS accessible', 'Chemicals are clearly labeled and stored correctly', 'Environmental concerns or hazards']],
  ['Follow Up', ['Previous inspection issues resolved', 'Corrective actions assigned and documented']]];
const SIGROW = [['name', 'Name', 'person'], ['sig', 'Signature', 'sig']];

export const SFORMS = [
  { id: 'meeting', name: 'Safety meeting', icon: '🗣️', desc: 'Monthly safety meeting: who attended (they can sign on their own phone), what was covered, action items.', noStamp: true, prep: true, title: d => d.loc || '', fields: [
    { k: 'date', t: 'date', l: 'Meeting date', def: 'today' }, { k: 'time', t: 'time', l: 'Time (optional)' }, { k: 'fac', t: 'person', l: 'Facilitator', def: 'me' }, { k: 'loc', t: 'site', l: 'Location', def: 'Shop' },
    { t: 'h', l: 'Attendance sign-in', note: 'By signing, I confirm I attended this safety meeting, understood the information, and had the opportunity to ask questions.' },
    { k: 'att', t: 'attend' },
    { t: 'h', l: 'Meeting agenda' }, { k: 'agenda', t: 'checks', l: 'Check all that apply', opts: AGENDA, other: true, cols: true },
    { k: 'feedback', t: 'area', l: 'Feedback / safety concerns' },
    { k: 'actions', t: 'table', l: 'Action items', action: true, cols: [['item', 'Item', 'text'], ['who', 'Person responsible', 'person'], ['due', 'Target date', 'date']], min: 1, add: '+ Add action item' },
    { k: 'notes', t: 'area', l: 'Other notes' },
    { k: 'sheet', t: 'photos', l: 'Photo of the paper sign-in sheet (if people signed on paper)' },
    { t: 'h', l: 'Sign off' }, { k: 'facSig', t: 'sig', l: 'Facilitator signature' }] },

  { id: 'drill', name: 'Emergency response drill', icon: '🚨', desc: 'Drill record: scenario, what went well, improvements and who follows up.', mgr: ['mgrSig'], title: d => d.loc || '', fields: [
    { k: 'date', t: 'date', l: 'Date', def: 'today' }, { k: 'time', t: 'time', l: 'Time', def: 'now' }, { k: 'loc', t: 'site', l: 'Location', def: 'Shop' }, { k: 'led', t: 'person', l: 'Led by', def: 'me' },
    { k: 'scenario', t: 'area', l: 'Emergency scenario details' }, { k: 'positive', t: 'area', l: 'Positive areas / outcomes' },
    { k: 'improve', t: 'table', l: 'Areas for improvement', action: true, cols: [['area', 'Area for improvement', 'text'], ['act', 'Action item', 'text'], ['who', 'Person responsible', 'person']], min: 1, add: '+ Add an improvement' },
    { t: 'h', l: 'Sign off' }, { k: 'rev', t: 'person', l: 'Reviewed by' }, { k: 'revSig', t: 'sig', l: 'Reviewed by signature' }, { k: 'mgrSig', t: 'sig', l: 'Manager signature' }] },

  { id: 'preuse', name: 'Pre-use inspection', icon: '🚚', desc: 'Truck, trailer and earth moving equipment check before use. Report problems to a supervisor.', title: d => [d.unit, (d.kinds || []).join(' + ')].filter(Boolean).join(' · '),
    flag: d => Object.values(d.chk || {}).some(v => v === 'Defect') && !d.rect ? 'Defects not fixed yet' : '', fields: [
    { k: 'op', t: 'person', l: 'Operator', def: 'me' }, { k: 'date', t: 'date', l: 'Date', def: 'today' }, { k: 'unit', t: 'unit', l: 'Unit no.' }, { k: 'hrs', t: 'text', l: 'Hours / KMs' },
    { k: 'kinds', t: 'checks', l: 'What’s being inspected', opts: Object.keys(PREUSE), redraw: true },
    { k: 'chk', t: 'okd', groups: PREUSE, by: 'kinds' },
    { t: 'note', l: '⚠ Report any problems found to a supervisor.' },
    { k: 'defects', t: 'area', l: 'Defects' }, { k: 'notes', t: 'area', l: 'Notes' },
    { t: 'h', l: 'Sign off' }, { k: 'rect', t: 'person', l: 'Rectified by' }, { k: 'rectSig', t: 'sig', l: 'Rectified by signature' }, { k: 'opSig', t: 'sig', l: 'Operator signature' }] },

  { id: 'site', name: 'Work site inspection', icon: '🔍', desc: 'Job site inspection: general safety, equipment, PPE, chemicals, follow-up.', title: d => d.site || d.loc || '',
    flag: d => { const n = Object.values(d.yn || {}).filter(v => v && v.v === 'No').length; return n ? `${n} item${n === 1 ? '' : 's'} marked No` : ''; }, fields: [
    { k: 'site', t: 'site', l: 'Job site' }, { k: 'crew', t: 'text', l: 'Crew' }, { k: 'loc', t: 'text', l: 'Location' }, { k: 'date', t: 'date', l: 'Date', def: 'today' }, { k: 'time', t: 'time', l: 'Time', def: 'now' }, { k: 'insp', t: 'person', l: 'Inspector', def: 'me' },
    { k: 'yn', t: 'ynna', sections: SITEINSP },
    { k: 'other', t: 'table', l: 'Other hazards', cols: [['item', 'Item', 'text'], ['v', 'Yes / No / N/A', 'yna'], ['c', 'Comments / corrective actions', 'text']], min: 1, add: '+ Add a hazard' },
    { k: 'quality', t: 'area', l: 'Quality monitoring' },
    { t: 'h', l: 'Inspector sign off' }, { k: 'sig', t: 'sig', l: 'Inspector signature' }, { k: 'sigDate', t: 'date', l: 'Date', def: 'today' }] },

  { id: 'orient', name: 'Worker orientation checklist', icon: '🎓', desc: 'New hire or refresher orientation, with equipment and tool training.', title: d => d.worker || '', fields: [
    { k: 'worker', t: 'person', l: 'Worker name' }, { k: 'trainer', t: 'person', l: 'Trainer name', def: 'me' }, { k: 'odate', t: 'date', l: 'Orientation date', def: 'today' }, { k: 'sdate', t: 'date', l: 'Start work date' },
    { k: 'ttype', t: 'radio', l: 'Training', opts: ['New hire training', 'Refresher training'] }, { k: 'season', t: 'checks', l: 'Season', opts: ['Landscaping', 'Snow removal'] },
    { k: 'items', t: 'ticks', sections: ORIENT },
    { t: 'h', l: 'Equipment & tool training & demo' },
    { k: 'eq', t: 'matrix', cols: ['Light auto & trailers', 'Heavy equipment', 'Small engine equipment', 'Electrical tools', 'Manual tools'],
      rows: ['Training categories relevant to the worker', 'Pre-use inspection form (light auto and heavy equipment)', 'Entry / exit – 3 point contact', 'Start up, seatbelt and/or safety bar', 'Shut down, engine cooling, parking, lower attachments', 'Brakes & control locks', 'Basic operations, maneuvering, load handling', 'Loading for transport, securing load', 'Cleaning & maintenance'] },
    { t: 'h', l: 'Acknowledgment & sign off', note: 'I acknowledge that I have received and understood the above orientation. I understand that I must follow all applicable safety procedures and company policies, and I will ask questions if I am unsure about any task or safety requirement.' },
    { k: 'wSig', t: 'sig', l: 'Worker signature' }, { k: 'tSig', t: 'sig', l: 'Trainer signature' }] },

  { id: 'visitor', name: 'Visitor log', icon: '🪪', desc: 'Sign visitors in and out of the shop or yard.', log: true, title: d => [d.name, d.company].filter(Boolean).join(', '), fields: [
    { k: 'date', t: 'date', l: 'Date', def: 'today' }, { k: 'name', t: 'text', l: 'Name' }, { k: 'company', t: 'text', l: 'Company' }, { k: 'reason', t: 'text', l: 'Reason for visiting' },
    { k: 'tin', t: 'time', l: 'Time in', def: 'now' }, { k: 'tout', t: 'time', l: 'Time out' }] },

  { id: 'incident', name: 'Incident & investigation report', icon: '⚠️', desc: 'Injury, near miss, damage, vehicle accident, work refusal or harassment, with the investigation.', mgr: ['mgrSig', 'mgrSig2'], title: d => [(d.cls || []).filter(x => x !== 'Other')[0], d.iloc].filter(Boolean).join(' · '), fields: [
    { t: 'h', l: 'Incident information', note: 'Completed by the person(s) involved in the incident.' },
    { k: 'rep', t: 'person', l: 'Reported by' }, { k: 'drep', t: 'date', l: 'Date reported', def: 'today' }, { k: 'date', t: 'date', l: 'Incident date' }, { k: 'itime', t: 'time', l: 'Incident time' },
    { k: 'ppe', t: 'radio', l: 'Wearing appropriate PPE', opts: ['Yes', 'No'] }, { k: 'ha', t: 'radio', l: 'Hazard assessment complete', opts: ['Yes', 'No'] },
    { k: 'iloc', t: 'site', l: 'Incident location' }, { k: 'cond', t: 'text', l: 'Weather / visibility / environment conditions' },
    { k: 'invl', t: 'table', l: 'Person(s) involved in incident', cols: [['name', 'Name', 'person']], min: 1, add: '+ Add a person' },
    { k: 'cls', t: 'checks', l: 'Incident classification', opts: ['Loss (injury, time, equipment or property)', 'Near Miss (no injury or damage but had potential)', 'Occupational illness', 'Work refusals to unsafe work', 'Harassment or violence'], other: true },
    { k: 'itype', t: 'checks', l: 'Incident type', opts: ['Vehicle accident', 'Fire or evacuation', 'Slip / Trip / Fall', 'Over exertion or repetitive strain', 'Equipment failure', 'Chemical or hazardous'], other: true, redraw: true },
    { t: 'h', l: 'First aid or medical aid (if applicable)' },
    { k: 'aid', t: 'fixed', rows: ['Family doctor or clinic', 'Ambulance or hospital', 'First aid', 'Other'], col: 'Details' },
    { k: 'injury', t: 'area', l: 'Description of injury (if applicable)' }, { k: 'injSketch', t: 'sketch', l: 'Injury diagram (optional)' },
    { k: 'wit', t: 'table', l: 'Witnesses (statements below)', cols: [['name', 'Name', 'text'], ['phone', 'Phone', 'text']], min: 1, add: '+ Add a witness' },
    { k: 'veh', t: 'radio', l: 'Was a vehicle involved?', opts: ['No', 'Yes'], def: 'No', redraw: true },
    { t: 'h', l: 'Company vehicle', when: d => d.veh === 'Yes' },
    ...[['cvDriver', 'Driver’s name', 'person'], ['cvPlate', 'Licence plate'], ['cvLic', 'Licence no.'], ['cvMake', 'Vehicle make / model'], ['cvUnit', 'Unit no.', 'unit'], ['cvVin', 'VIN no.']].map(([k, l, t]) => ({ k, l, t: t || 'text', when: d => d.veh === 'Yes' })),
    { t: 'h', l: 'Other party’s vehicle', when: d => d.veh === 'Yes' },
    ...[['opDriver', 'Driver’s name'], ['opIns', 'Insurance company'], ['opLic', 'Driver’s licence no.'], ['opPol', 'Policy no.'], ['opAddr', 'Address'], ['opPlate', 'Licence plate'], ['opPhone', 'Phone no.'], ['opMake', 'Vehicle make / model'],
      ['opEmail', 'Email'], ['opVin', 'VIN no.'], ['opOwner', 'Owner’s name (if different from driver)'], ['opOwnerC', 'Owner’s contact info (if different from driver)']].map(([k, l]) => ({ k, l, t: 'text', when: d => d.veh === 'Yes' })),
    { k: 'cvDmg', t: 'area', l: 'Vehicle damage: company vehicle', when: d => d.veh === 'Yes' }, { k: 'opDmg', t: 'area', l: 'Vehicle damage: other vehicle', when: d => d.veh === 'Yes' },
    { t: 'h', l: 'What happened', note: 'Completed by the person(s) involved in the incident.' },
    { k: 'prop', t: 'area', l: 'Description of property or equipment damage (if applicable)' }, { k: 'desc', t: 'area', l: 'Description of incident', rows: 6 }, { k: 'scene', t: 'sketch', l: 'Sketch the scene (optional)' },
    { k: 'photos', t: 'photos', l: 'Photos' },
    { k: 'attach', t: 'checks', l: 'Attachments', opts: ['Hazard assessment', 'Photos', 'Witness statements', 'Police report'], other: true },
    { k: 'invSig', t: 'table', l: 'Signatures of person(s) involved in incident', cols: SIGROW, min: 1, add: '+ Add a person' },
    { k: 'prepSig', t: 'sig', l: 'Signature of report prepared by' }, { k: 'mgrSig', t: 'sig', l: 'Management signature' },
    { k: 'dsub', t: 'date', l: 'Date submitted to management' }, { k: 'dappr', t: 'date', l: 'Date approved by management' },
    { t: 'h', l: 'Witness statements', note: 'Completed by the witnesses.' },
    { k: 'ws', t: 'table', l: 'Statements', cols: [['name', 'Name', 'text'], ['date', 'Date', 'date'], ['contact', 'Contact info', 'text'], ['desc', 'Description', 'area'], ['sig', 'Signature', 'sig']], min: 0, add: '+ Add a witness statement', cards: true },
    { t: 'h', l: 'Incident investigation', note: 'Completed by the designated investigator.' },
    { k: 'invP', t: 'table', l: 'Person(s) who participated in the investigation', cols: [['name', 'Name', 'person'], ['pos', 'Position', 'text']], min: 1, add: '+ Add a person' },
    { k: 'harm', t: 'radio', l: 'Loss identification: harm (people)', opts: ['None or N/A', 'Minor', 'Serious', 'Major', 'Catastrophic'] },
    { k: 'dmg', t: 'radio', l: 'Damage (property or equipment)', opts: ['None or N/A', 'Minor', 'Serious', 'Major', 'Catastrophic'] },
    { k: 'pot', t: 'checks', l: 'Potential type of losses', opts: ['None or N/A', 'People', 'Property', 'Environment', 'Reputation'] },
    { k: 'cause', t: 'checks', l: 'Contributing factors: root cause', opts: ['Not at fault incident', 'Failure to use PPE', 'Insufficient training', 'Insufficient care and awareness', 'Failure to complete hazard assessment', 'Operating without authority', 'Failure to tag repair or lockout / tagout', 'Failure to follow SOPs or SWPs', 'Failure to comply with policy and rules', 'Unsafe equipment'], other: true },
    { k: 'ca', t: 'table', l: 'Corrective actions (S.M.A.R.T.: Specific, Measurable, Achievable, Relevant, Time bound)', action: true, cols: [['act', 'Corrective action', 'text'], ['who', 'Responsible person', 'person'], ['due', 'Date due', 'date']], min: 1, add: '+ Add a corrective action' },
    { k: 'upd', t: 'area', l: 'Updates required to health and safety management program' }, { k: 'onotes', t: 'area', l: 'Other notes' },
    { k: 'invSig2', t: 'table', l: 'Signatures of person(s) involved in investigation', cols: SIGROW, min: 1, add: '+ Add a person' },
    { k: 'investSig', t: 'sig', l: 'Signature of investigator' }, { k: 'mgrSig2', t: 'sig', l: 'Management signature (investigation)' },
    { k: 'dsub2', t: 'date', l: 'Date submitted to management' }, { k: 'dappr2', t: 'date', l: 'Date approved by management' },
    { k: 'adm', t: 'checks', l: 'Administration: reporting', opts: ['Review & communicate', 'Employee file', 'Safety records', 'WCB', 'OH&S'], other: true }] },

  { id: 'fha', name: 'Formal hazard assessment', icon: '📋', desc: 'Tasks, hazards, raw and residual risk, and corrective controls for a position or job.', title: d => [d.fhaNo && '#' + d.fhaNo, d.title].filter(Boolean).join(' '), dateKey: 'cdate', fields: [
    { k: 'title', t: 'text', l: 'FHA title' }, { k: 'fhaNo', t: 'text', l: 'FHA #' }, { k: 'cdate', t: 'date', l: 'Created date', def: 'today' },
    { k: 'pos', t: 'text', l: 'Positions' }, { k: 'rev', t: 'text', l: 'Revision #' }, { k: 'rdate', t: 'date', l: 'Revision date' },
    { t: 'note', l: 'Risk ranking = severity × probability (1–5 each): 1–4 low · 5–9 medium · 10–16 high · 20–25 extreme. Use the hierarchy of controls: engineering, administrative, then PPE.' },
    { k: 'rows', t: 'table', l: 'Tasks and hazards', cards: true, min: 1, add: '+ Add a task', cols: [['task', 'Task', 'area'], ['haz', 'Hazards', 'area'], ['s1', 'Raw risk: severity', 'n5'], ['p1', 'Raw risk: probability', 'n5'], ['r1', 'Raw ranking', 'rank:s1:p1'],
      ['ctl', 'Corrective controls (engineering, administrative, PPE)', 'area'], ['s2', 'Residual: severity', 'n5'], ['p2', 'Residual: probability', 'n5'], ['r2', 'Residual ranking', 'rank:s2:p2']] }] },
];
const FORM = id => SFORMS.find(f => f.id === id);

/* ---------- Helpers ---------- */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nowT = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const meName = () => { const p = X.people().find(x => x.id === X.me()); return p ? p.name : ''; };
const dLong = k => k ? new Date(k + 'T12:00').toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '';
const t12s = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
function setP(o, p, v) { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach((k, i) => { if (a[k] == null) a[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[k]; }); a[ks[ks.length - 1]] = v; }
const rank = (s, p) => (+s && +p) ? +s * +p : 0;
const rankLvl = r => !r ? '' : r <= 4 ? ['green', 'Low'] : r <= 9 ? ['amber', 'Medium'] : r <= 16 ? ['red', 'High'] : ['red', 'Extreme'];
const rankTxt = r => r ? `${r} ${rankLvl(r)[1]}` : '';
const shown = (f, d) => !f.when || f.when(d);
const blankRow = f => Object.fromEntries(f.cols.map(([k]) => [k, '']));

function newData(def) {
  const d = {};
  def.fields.forEach(f => {
    if (!f.k) return;
    if (f.def === 'today') d[f.k] = today(); else if (f.def === 'now') d[f.k] = nowT(); else if (f.def === 'me') d[f.k] = meName(); else if (f.def) d[f.k] = f.def;
    if (f.t === 'table') d[f.k] = Array.from({ length: f.min || 0 }, () => blankRow(f));
  });
  return d;
}
// Open action items in a record: rows of action tables that have something in them and aren't ticked done.
function actionsOf(r) {
  const def = FORM(r.type); if (!def) return [];
  return def.fields.filter(f => f.t === 'table' && f.action).flatMap(f => (r.data[f.k] || []).map((row, i) => ({ f, row, i })).filter(({ row }) => !row.done && f.cols.some(([k, , t]) => t !== 'person' && t !== 'date' && (row[k] || '').trim())));
}
function statusOf(r) {
  const def = FORM(r.type), d = r.data || {};
  if (def.log) return d.tout ? ['grey', `Out ${t12s(d.tout)}`] : ['blue', 'On site'];
  const out = [];
  if (Array.isArray(d.att) && d.att.length) { const n = d.att.filter(a => attSigned(r.id, a)).length; if (n < d.att.length) out.push(['amber', `${n} of ${d.att.length} signed`]); }
  const miss = (def.mgr || []).filter(k => !d[k]); if (miss.length) out.push(['amber', 'Needs manager sign-off']);
  const a = actionsOf(r).length; if (a) out.push(['amber', `${a} open action${a === 1 ? '' : 's'}`]);
  const fl = def.flag && def.flag(d); if (fl) out.push(['red', fl]);
  return out.length ? out : [['green', 'Complete']];
}
const tags = r => { const s = statusOf(r); return (Array.isArray(s[0]) ? s : [s]).map(([c, t]) => `<span class="tag ${c}">${esc(t)}</span>`).join(' '); };
const recDate = r => (r.data && r.data[(FORM(r.type) || {}).dateKey || 'date']) || '';

/* ---------- Start ---------- */
export function initSafety(ctx) {
  X = ctx;
  ctx.unsubs.push(ctx.backend.watchList('sfsigs', [], ss => { SF.sigs = Object.fromEntries(ss.map(x => [x.id, x])); if (ctx.tab() === 'sforms' && !(SF.view === 'edit' && SF.draft && SF.draft.dirty)) ctx.draw(); }, () => {}));
  ctx.unsubs.push(ctx.backend.watchList('sforms', [], rs => { SF.list = rs; SF.ready = true; if (ctx.tab() === 'sforms' && SF.view === 'list') ctx.draw(); }, e => { SF.ready = true; SF.err = errText(e); }));
}
export const safetyOpenCount = () => SF.list.reduce((a, r) => a + actionsOf(r).length, 0);

export function safetyTab(p) {
  if (SF.view === 'edit' && SF.draft) return editor(p);
  listView(p);
}

/* ---------- List ---------- */
function listView(p) {
  const recs = SF.list.filter(r => FORM(r.type)).sort((a, b) => recDate(b).localeCompare(recDate(a)) || (b.at || 0) - (a.at || 0));
  const q = SF.q.trim().toLowerCase();
  const rows = recs.filter(r => (!SF.type || r.type === SF.type) && (!q || [r.title, FORM(r.type).name, r.byName, JSON.stringify(r.data)].join(' ').toLowerCase().includes(q)));
  const acts = recs.flatMap(r => actionsOf(r).map(a => ({ r, ...a }))).sort((a, b) => (a.row.due || '9').localeCompare(b.row.due || '9'));
  const signoff = recs.filter(r => (FORM(r.type).mgr || []).some(k => !r.data[k]));
  const onsite = recs.filter(r => r.type === 'visitor' && !r.data.tout);
  p.innerHTML = `<div class="card"><h2 style="margin-top:0">Safety forms</h2><p class="small muted" style="margin-top:0">Pick a form to fill in. Each one is saved with the date and who filled it in, and prints with the Heninger logo.</p>
      <div class="sfnew">${SFORMS.map(f => `<button type="button" class="sfbtn" data-sfnew="${f.id}"><span>${f.icon}</span><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></button>`).join('')}</div></div>
    ${onsite.length ? `<div class="card"><h3 style="margin-top:0">🪪 Visitors on site now</h3><ul class="tclist">${onsite.map(r => `<li><b>${esc(r.data.name || 'Visitor')}</b>${r.data.company ? `, ${esc(r.data.company)}` : ''} <span class="small muted">in at ${esc(t12s(r.data.tin))}${r.data.reason ? ' · ' + esc(r.data.reason) : ''}</span> <button class="btn sm" type="button" data-vout="${r.id}">Sign out now</button></li>`).join('')}</ul></div>` : ''}
    <div class="card"><h3 style="margin-top:0">Open action items (${acts.length})</h3>${acts.length ? `<div class="tscroll"><table class="t"><thead><tr><th>Action</th><th>Who</th><th>Due</th><th>From</th><th></th></tr></thead><tbody>
      ${acts.map(({ r, f, row, i }) => { const txt = f.cols.filter(([, , t]) => t === 'text' || t === 'area').map(([k]) => row[k]).filter(Boolean).join(': '), late = row.due && row.due < today();
        return `<tr><td>${esc(txt)}</td><td>${esc(row.who || '')}</td><td>${row.due ? `<span class="${late ? 'tag red' : ''}">${esc(dLong(row.due))}</span>` : ''}</td><td><button class="link" type="button" data-sfopen="${r.id}">${esc(FORM(r.type).name)}${r.title ? ': ' + esc(r.title) : ''}, ${esc(dLong(recDate(r)))}</button></td>
        <td><button class="btn sm" type="button" data-adone="${r.id}|${f.k}|${i}">✓ Done</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="muted small" style="margin:0">Nothing open. Action items from safety meetings, drills and incident investigations show here until they’re ticked done.</p>'}</div>
    ${signoff.length ? `<div class="card"><h3 style="margin-top:0">Waiting for a manager signature (${signoff.length})</h3><ul class="tclist">${signoff.map(r => `<li><button class="link" type="button" data-sfopen="${r.id}">${esc(FORM(r.type).name)}${r.title ? ': ' + esc(r.title) : ''}</button> <span class="small muted">${esc(dLong(recDate(r)))} · ${esc(r.byName || '')}</span></li>`).join('')}</ul></div>` : ''}
    ${recs.some(r => r.type === 'meeting') ? `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><div><h3 style="margin:0">Safety meetings</h3><p class="small muted" style="margin:2px 0 0">${(() => { const m = recs.filter(r => r.type === 'meeting').map(recDate).sort().pop(); const thisMo = today().slice(0, 7); return m ? `Last meeting ${esc(dLong(m))}.${m.slice(0, 7) === thisMo ? ' ✓ Done this month.' : ' <b style="color:#b8323a">None yet this month.</b>'}` : ''; })()}</p></div>
      <button class="btn sm" type="button" id="sfMtgRep">📊 Meeting report (last 12 months)</button></div></div>` : ''}
    <div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><h3 style="margin:0">Completed forms</h3>
      <div class="row" style="gap:6px"><select id="sfType"><option value="">All forms</option>${SFORMS.map(f => `<option value="${f.id}" ${SF.type === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select><input id="sfQ" placeholder="Search" value="${esc(SF.q)}" style="width:160px"></div></div>
      ${rows.length ? `<div class="tscroll"><table class="t"><thead><tr><th>Date</th><th>Form</th><th>About</th><th>Filled in by</th><th>Status</th><th></th></tr></thead><tbody>
        ${rows.map(r => `<tr><td style="white-space:nowrap">${esc(dLong(recDate(r)))}</td><td>${FORM(r.type).icon} ${esc(FORM(r.type).name)}</td><td>${esc(r.title || '')}</td><td>${esc(r.byName || '')}</td><td>${tags(r)}</td>
          <td style="white-space:nowrap"><button class="btn sm" type="button" data-sfopen="${r.id}">Open</button> <button class="btn sm" type="button" data-sfprint="${r.id}">Print</button></td></tr>`).join('')}</tbody></table></div>`
        : `<p class="muted small">${SF.list.length ? 'Nothing matches.' : SF.ready ? 'No forms filled in yet.' : 'Loading…'}</p>`}</div>`;
  $$('[data-sfnew]', p).forEach(b => b.onclick = () => { const def = FORM(b.dataset.sfnew); SF.draft = { id: null, type: def.id, data: newData(def) }; SF.view = 'edit'; window.scrollTo(0, 0); X.draw(); });
  $$('[data-sfopen]', p).forEach(b => b.onclick = () => { const r = SF.list.find(x => x.id === b.dataset.sfopen); if (!r) return; SF.draft = { id: r.id, type: r.type, data: JSON.parse(JSON.stringify(r.data || {})), rec: r }; SF.view = 'edit'; window.scrollTo(0, 0); X.draw(); });
  $$('[data-sfprint]', p).forEach(b => b.onclick = () => { const r = SF.list.find(x => x.id === b.dataset.sfprint); if (r) printRec(r); });
  $$('[data-vout]', p).forEach(b => b.onclick = () => (r => X.backend.update('sforms/' + r.id, { data: { ...r.data, tout: nowT() }, upd: Date.now(), updBy: X.me() }))(SF.list.find(x => x.id === b.dataset.vout)).then(() => toast('Signed out')).catch(e => toast(errText(e), 'bad')));
  $$('[data-adone]', p).forEach(b => b.onclick = async () => {
    const [id, k, i] = b.dataset.adone.split('|'), r = SF.list.find(x => x.id === id); if (!r) return;
    const arr = JSON.parse(JSON.stringify(r.data[k] || [])); arr[+i] = { ...arr[+i], done: today(), doneBy: meName() };
    try { await X.backend.update('sforms/' + id, { data: { ...r.data, [k]: arr }, upd: Date.now(), updBy: X.me() }); toast('Marked done'); } catch (e) { toast(errText(e), 'bad'); }
  });
  const mr = $('#sfMtgRep', p); if (mr) mr.onclick = () => printMeetingReport();
  const ty = $('#sfType', p); if (ty) ty.onchange = () => { SF.type = ty.value; X.draw(); };
  const qi = $('#sfQ', p); if (qi) qi.oninput = () => { SF.q = qi.value; clearTimeout(SF.qt); SF.qt = setTimeout(() => { qi.blur(); X.draw(); setTimeout(() => { const n = $('#sfQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 0); }, 500); };
}

/* ---------- Fill in a form ---------- */
const sugg = () => `<datalist id="sfPeople">${X.people().filter(x => x.active !== false).map(x => `<option value="${esc(x.name)}">`).join('')}</datalist>
  <datalist id="sfSites"><option value="Shop">${Object.values(X.sites() || {}).map(s => `<option value="${esc(s.name || '')}">`).join('')}</datalist>
  <datalist id="sfUnits">${(X.units() || []).map(a => `<option value="${esc(a.unit || '')}">${esc(a.label || '')}</option>`).join('')}</datalist>`;
const LIST = { person: 'sfPeople', site: 'sfSites', unit: 'sfUnits' };
function sigBox(path, v, l) {
  return `<div class="sfsig">${v ? `<img src="${v}" alt="${esc(l)}">` : '<span class="muted small">Not signed</span>'}<button class="btn sm" type="button" data-sig="${path}" data-sigl="${esc(l)}">${v ? 'Sign again' : '✍️ Sign'}</button>${v ? `<button class="link" type="button" data-sigx="${path}">Clear</button>` : ''}</div>`;
}
function cellHTML(f, d, i, [k, l, t]) {
  const path = `${f.k}.${i}.${k}`, v = (d[f.k][i] || {})[k] || '';
  if (t === 'sig') return sigBox(path, v, l);
  if (t === 'area') return `<textarea data-p="${path}" rows="3" aria-label="${esc(l)}">${esc(v)}</textarea>`;
  if (t === 'yna') return `<select data-p="${path}" aria-label="${esc(l)}"><option value=""></option>${YNA.map(o => `<option ${v === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  if (t === 'n5') return `<select data-p="${path}" data-rk="${f.k}.${i}" aria-label="${esc(l)}"><option value="">–</option>${N5.map(o => `<option ${v === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
  if (t.startsWith('rank:')) { const [, a, b] = t.split(':'), r = rank(d[f.k][i][a], d[f.k][i][b]), lv = rankLvl(r); return `<span class="tag ${lv ? lv[0] : 'grey'}" data-rank="${f.k}.${i}.${a}.${b}">${r ? esc(rankTxt(r)) : '–'}</span>`; }
  return `<input data-p="${path}" ${t === 'date' ? 'type="date"' : ''} ${LIST[t] ? `list="${LIST[t]}"` : ''} value="${esc(v)}" aria-label="${esc(l)}">`;
}
function fieldHTML(f, d) {
  if (!shown(f, d)) return '';
  const v = f.k ? d[f.k] : null, id = f.k ? 'sf_' + f.k : '';
  switch (f.t) {
    case 'h': return `<h3 class="sfh">${esc(f.l)}</h3>${f.note ? `<p class="small muted" style="margin-top:-4px">${esc(f.note)}</p>` : ''}`;
    case 'note': return `<p class="banner small">${esc(f.l)}</p>`;
    case 'text': case 'person': case 'site': case 'unit': case 'date': case 'time':
      return `<div class="sff"><label class="f" for="${id}">${esc(f.l)}</label><input id="${id}" data-p="${f.k}" ${f.t === 'date' ? 'type="date"' : f.t === 'time' ? 'type="time"' : ''} ${LIST[f.t] ? `list="${LIST[f.t]}"` : ''} value="${esc(v || '')}"></div>`;
    case 'area': return `<div class="sff wide"><label class="f" for="${id}">${esc(f.l)}</label><textarea id="${id}" data-p="${f.k}" rows="${f.rows || 3}">${esc(v || '')}</textarea></div>`;
    case 'radio': return `<div class="sff wide"><span class="f">${esc(f.l)}</span><div class="sfopts">${f.opts.map(o => `<label><input type="radio" name="${id}" data-p="${f.k}" value="${esc(o)}" ${v === o ? 'checked' : ''} ${f.redraw ? 'data-rd="1"' : ''}> ${esc(o)}</label>`).join('')}${v ? `<button class="link small" type="button" data-clr="${f.k}">clear</button>` : ''}</div></div>`;
    case 'checks': { const arr = v || []; return `<div class="sff wide"><span class="f">${esc(f.l)}</span><div class="sfopts${f.cols ? ' cols' : ''}">${f.opts.concat(f.other ? ['Other'] : []).map(o => `<label><input type="checkbox" data-pc="${f.k}" value="${esc(o)}" ${arr.includes(o) ? 'checked' : ''} ${f.redraw || (f.other && o === 'Other') ? 'data-rd="1"' : ''}> ${esc(o)}</label>`).join('')}</div>
      ${f.other && arr.includes('Other') ? `<input data-p="${f.k}Other" placeholder="Other: describe" value="${esc(d[f.k + 'Other'] || '')}" style="margin-top:4px">` : ''}</div>`; }
    case 'sig': case 'sketch': return `<div class="sff ${f.t === 'sketch' ? 'wide' : ''}"><span class="f">${esc(f.l)}</span>${f.t === 'sig' ? sigBox(f.k, v, f.l) : `<div class="sfsig sketch">${v ? `<img src="${v}" alt="">` : '<span class="muted small">Nothing drawn</span>'}<button class="btn sm" type="button" data-sig="${f.k}" data-sigl="${esc(f.l)}" data-big="1">${v ? 'Draw again' : '✏️ Draw'}</button>${v ? `<button class="link" type="button" data-sigx="${f.k}">Clear</button>` : ''}</div>`}</div>`;
    case 'photos': { const arr = v || []; return `<div class="sff wide"><span class="f">${esc(f.l)}</span><div class="sfphotos">${arr.map((src, i) => `<figure><img src="${src}" alt="Photo ${i + 1}"><button class="link small" type="button" data-phx="${f.k}.${i}">Remove</button></figure>`).join('')}
      ${arr.length < 6 ? `<label class="btn sm">📷 Add photos<input type="file" accept="image/*" multiple hidden data-ph="${f.k}"></label>` : ''}</div><p class="small muted" style="margin:2px 0 0">Up to 6. They’re shrunk to save space.</p></div>`; }
    case 'attend': { const arr = v || [], fid = SF.draft.id, inIds = arr.map(a => a.pid).filter(Boolean);
      const ppl = X.people().filter(x => x.active !== false && !inIds.includes(x.id)).sort((a, b) => a.name.localeCompare(b.name));
      const rowH = (a, i) => { const ps = phoneSig(fid, a); return `<div class="sfatt"><b>${esc(a.name)}</b><div>${a.sig ? sigBox(`att.${i}.sig`, a.sig, 'Signature: ' + a.name) : ps ? `<span class="sfsig"><img src="${ps.sig}" alt="Signature"><span class="small muted">signed on their phone</span></span>`
        : `<span class="sfsig">${a.pid ? '<span class="tag amber">📱 Waiting: they can sign on their phone</span>' : '<span class="small muted">Not signed</span>'}<button class="btn sm" type="button" data-sig="att.${i}.sig" data-sigl="${esc('Signature: ' + a.name)}">✍️ Sign here</button></span>`}</div>
        <button class="link small" type="button" data-rowx="att.${i}" aria-label="Remove ${esc(a.name)}">✕</button></div>`; };
      return `<div class="sff wide">${arr.length ? `<div class="sfatts">${arr.map(rowH).join('')}</div>` : '<p class="small muted">Nobody added yet.</p>'}
        <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><select data-attadd aria-label="Add a person"><option value="">+ Add an employee…</option>${ppl.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>
        <button class="btn sm" type="button" data-attall>+ Add all crew</button><input id="sfAttName" placeholder="Someone else (name)" style="width:180px"><button class="btn sm" type="button" data-attname>Add</button></div>
        <p class="small muted" style="margin:6px 0 0">When you save, employees who haven’t signed get a “Sign the safety meeting” message at the top of their HL crew app. They read the meeting summary and sign with a finger. You can also sign for someone here, or attach a photo of a paper sign-in sheet below.</p></div>`; }
    case 'ynna': return f.sections.map(([sec, items]) => `<div class="sff wide"><h4 class="sfsub">${esc(sec)}</h4><div class="sfyn">${items.map(it => { const key = `${f.k}.${it.replace(/\./g, '')}`, cur = getP(d, key) || {};
      return `<div class="sfynrow ${cur.v === 'No' ? 'no' : ''}"><span>${esc(it)}</span><div class="seg2 sm">${YNA.map(o => `<button type="button" data-yn="${key}" data-v="${o}" aria-pressed="${cur.v === o}">${o}</button>`).join('')}</div><input data-p="${key}.c" placeholder="Comments / corrective actions" value="${esc(cur.c || '')}"></div>`; }).join('')}</div></div>`).join('');
    case 'okd': { const kinds = d[f.by] || []; if (!kinds.length) return '<p class="small muted sff wide">Tick what’s being inspected to see its checklist.</p>';
      return kinds.map(kd => `<div class="sff wide"><h4 class="sfsub">${esc(kd)}</h4><div class="sfyn">${(f.groups[kd] || []).map(it => { const key = `${f.k}.${(kd + ': ' + it).replace(/\./g, '')}`, cur = getP(d, key) || '';
        return `<div class="sfynrow ${cur === 'Defect' ? 'no' : ''}"><span>${esc(it)}</span><div class="seg2 sm">${['OK', 'Defect', 'N/A'].map(o => `<button type="button" data-ok="${key}" data-v="${o}" aria-pressed="${cur === o}">${o}</button>`).join('')}</div></div>`; }).join('')}
        <p class="row" style="margin:6px 0 0"><button class="btn sm" type="button" data-allok="${f.k}|${esc(kd)}">All OK</button></p></div></div>`).join(''); }
    case 'ticks': return f.sections.map(([sec, items]) => `<div class="sff wide"><h4 class="sfsub">${esc(sec)}</h4><div class="sfyn">${items.map(it => { const key = `${f.k}.${it.replace(/\./g, '')}`, cur = getP(d, key) || {};
      return `<div class="sfynrow tick"><label><input type="checkbox" data-pb="${key}.ok" ${cur.ok ? 'checked' : ''}> ${esc(it)}</label><input data-p="${key}.n" placeholder="Notes" value="${esc(cur.n || '')}"></div>`; }).join('')}</div></div>`).join('');
    case 'matrix': return `<div class="sff wide"><div class="tscroll"><table class="t sfmx"><thead><tr><th></th>${f.cols.map(c => `<th>${esc(c)}</th>`).join('')}<th>Notes</th></tr></thead><tbody>${f.rows.map((r, ri) => `<tr><td>${ri === 0 ? `<i>${esc(r)}</i>` : esc(r)}</td>${f.cols.map((c, ci) => `<td style="text-align:center"><input type="checkbox" aria-label="${esc(r + ': ' + c)}" data-pb="${f.k}.r${ri}.c${ci}" ${getP(d, `${f.k}.r${ri}.c${ci}`) ? 'checked' : ''}></td>`).join('')}<td><input data-p="${f.k}.r${ri}.n" value="${esc(getP(d, `${f.k}.r${ri}.n`) || '')}" aria-label="Notes"></td></tr>`).join('')}</tbody></table></div></div>`;
    case 'fixed': return `<div class="sff wide"><div class="sfyn">${f.rows.map(r => { const key = `${f.k}.${r.replace(/\./g, '')}`; return `<div class="sfynrow tick"><span>${esc(r)}</span><input data-p="${key}" placeholder="${esc(f.col)}" value="${esc(getP(d, key) || '')}"></div>`; }).join('')}</div></div>`;
    case 'table': { const rows = v || [];
      const body = f.cards
        ? rows.map((row, i) => `<div class="sfcard"><div class="row" style="justify-content:space-between"><b>${esc(f.l.replace(/s$/, ''))} ${i + 1}</b><button class="link small" type="button" data-rowx="${f.k}.${i}">Remove</button></div><div class="sfgrid">${f.cols.map(c => `<div class="sff ${c[2] === 'area' ? 'wide' : ''}"><span class="f">${esc(c[1])}</span>${cellHTML(f, d, i, c)}</div>`).join('')}</div></div>`).join('')
        : `<div class="tscroll"><table class="t sftbl"><thead><tr>${f.cols.map(([, l]) => `<th>${esc(l)}</th>`).join('')}${f.action ? '<th>Done</th>' : ''}<th></th></tr></thead><tbody>${rows.map((row, i) => `<tr>${f.cols.map(c => `<td>${cellHTML(f, d, i, c)}</td>`).join('')}
          ${f.action ? `<td style="white-space:nowrap"><label><input type="checkbox" data-done="${f.k}.${i}" ${row.done ? 'checked' : ''}> ${row.done ? `<span class="small muted">${esc(dLong(row.done))}${row.doneBy ? ', ' + esc(row.doneBy.split(' ')[0]) : ''}</span>` : ''}</label></td>` : ''}<td><button class="link small" type="button" data-rowx="${f.k}.${i}" aria-label="Remove row">✕</button></td></tr>`).join('')}</tbody></table></div>`;
      return `<div class="sff wide"><span class="f">${esc(f.l)}</span>${body}<button class="btn sm" type="button" data-rowadd="${f.k}" style="margin-top:6px">${esc(f.add || '+ Add a row')}</button></div>`; }
  }
  return '';
}
function editor(p) {
  const D = SF.draft, def = FORM(D.type), d = D.data, r = D.rec;
  p.innerHTML = `${sugg()}<div class="card sfform"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><button class="btn sm" type="button" id="sfBack">‹ Safety forms</button>
      <div class="row" style="gap:6px">${def.prep ? '<button class="btn sm" type="button" id="sfPrep" title="Agenda, sign-in lines and blank space for notes, to fill in by hand at the meeting">🖨 Print for the meeting</button>' : ''}${r ? `<button class="btn sm" type="button" id="sfPrint">Print</button>` : ''}${r && X.owner() ? '<button class="btn sm danger" type="button" id="sfDel">Delete</button>' : ''}</div></div>
    <div class="sfhead"><img src="logo.png" alt=""><div><h2 style="margin:0">${def.icon} ${esc(def.name)}</h2><div class="small muted">${r && def.noStamp ? `Filled in by ${esc(r.byName || '')}` : r ? `Filled in by ${esc(r.byName || '')}, ${esc(new Date(r.at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }))}${r.upd && r.upd !== r.at ? ` · last changed ${esc(new Date(r.upd).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }))}` : ''}` : 'New · not saved yet'}</div></div></div>
    <div class="sfgrid">${def.fields.map(f => fieldHTML(f, d)).join('')}</div>
    <div class="row sfsave"><button class="btn" type="button" id="sfCancel">Cancel</button><button class="btn primary" type="button" id="sfSave">Save</button><button class="btn" type="button" id="sfSaveP">Save & print</button></div></div>`;
  wireEditor(p);
}
const keepScroll = fn => { const y = window.scrollY; fn(); window.scrollTo(0, y); };
const repaint = () => keepScroll(() => editor($('#pane')));
function wireEditor(p) {
  const D = SF.draft, d = D.data, def = FORM(D.type);
  p.oninput = e => { const el = e.target;
    if (el.dataset.p && el.type !== 'radio') { setP(d, el.dataset.p, el.value); D.dirty = true; }
    if (el.dataset.rk) { const [k, i] = el.dataset.rk.split('.'), rw = d[k][+i]; $$(`[data-rank^="${k}.${i}."]`, p).forEach(tg => { const [, , a, b] = tg.dataset.rank.split('.'), rr = rank(rw[a], rw[b]), lv = rankLvl(rr); tg.textContent = rr ? rankTxt(rr) : '–'; tg.className = 'tag ' + (lv ? lv[0] : 'grey'); }); }
  };
  p.onchange = e => { const el = e.target;
    if (el.type === 'radio' && el.dataset.p) { setP(d, el.dataset.p, el.value); D.dirty = true; if (el.dataset.rd) repaint(); }
    else if (el.dataset.pc) { const arr = getP(d, el.dataset.pc) || []; const nx = el.checked ? [...new Set([...arr, el.value])] : arr.filter(x => x !== el.value); setP(d, el.dataset.pc, nx); D.dirty = true; if (el.dataset.rd) repaint(); }
    else if (el.dataset.pb) { setP(d, el.dataset.pb, el.checked); D.dirty = true; }
    else if (el.dataset.done) { const [k, i] = el.dataset.done.split('.'); d[k][+i] = { ...d[k][+i], done: el.checked ? today() : null, doneBy: el.checked ? meName() : null }; D.dirty = true; repaint(); }
    else if ('attadd' in el.dataset && el.value) { const x = X.people().find(y => y.id === el.value); d.att = [...(d.att || []), { pid: x.id, name: x.name, sig: '' }]; D.dirty = true; repaint(); }
    else if (el.dataset.ph) addPhotos(el);
  };
  p.onclick = e => { const b = e.target.closest('button'); if (!b || !p.contains(b)) return;
    if (b.dataset.yn) { const cur = getP(d, b.dataset.yn) || {}; setP(d, b.dataset.yn, { ...cur, v: cur.v === b.dataset.v ? '' : b.dataset.v }); D.dirty = true; repaint(); }
    else if (b.dataset.ok) { setP(d, b.dataset.ok, getP(d, b.dataset.ok) === b.dataset.v ? '' : b.dataset.v); D.dirty = true; repaint(); }
    else if (b.dataset.allok) { const [k, kd] = b.dataset.allok.split('|'), f = def.fields.find(x => x.k === k); (f.groups[kd] || []).forEach(it => { const key = `${k}.${(kd + ': ' + it).replace(/\./g, '')}`; if (!getP(d, key)) setP(d, key, 'OK'); }); D.dirty = true; repaint(); }
    else if (b.dataset.rowadd) { const f = def.fields.find(x => x.k === b.dataset.rowadd); d[f.k] = [...(d[f.k] || []), blankRow(f)]; D.dirty = true; repaint(); }
    else if (b.dataset.rowx) { const [k, i] = b.dataset.rowx.split('.'); d[k].splice(+i, 1); D.dirty = true; repaint(); }
    else if ('attall' in b.dataset) { const have = (d.att || []).map(a => a.pid); const crew = X.people().filter(x => x.active !== false && !have.includes(x.id) && (['crew', 'shop'].includes(x.group) || (!x.group && x.role !== 'admin')));
      d.att = [...(d.att || []), ...crew.map(x => ({ pid: x.id, name: x.name, sig: '' }))]; D.dirty = true; repaint(); toast(crew.length ? `Added ${crew.length}` : 'Everyone on the crew is already on the list'); }
    else if ('attname' in b.dataset) { const n = ($('#sfAttName').value || '').trim(); if (!n) return toast('Type a name', 'bad'); d.att = [...(d.att || []), { pid: '', name: n, sig: '' }]; D.dirty = true; repaint(); }
    else if (b.dataset.clr) { d[b.dataset.clr] = ''; D.dirty = true; repaint(); }
    else if (b.dataset.sig) signPad(b.dataset.sig, b.dataset.sigl, !!b.dataset.big);
    else if (b.dataset.sigx) { setP(d, b.dataset.sigx, ''); D.dirty = true; repaint(); }
    else if (b.dataset.phx) { const [k, i] = b.dataset.phx.split('.'); d[k].splice(+i, 1); D.dirty = true; repaint(); }
  };
  const leave = () => { SF.view = 'list'; SF.draft = null; window.scrollTo(0, 0); X.draw(); };
  const back = () => { if (D.dirty && !confirm('Leave without saving? Your changes will be lost.')) return; leave(); };
  $('#sfBack', p).onclick = back; $('#sfCancel', p).onclick = back;
  $('#sfSave', p).onclick = () => save(false); $('#sfSaveP', p).onclick = () => save(true);
  const pr = $('#sfPrint', p); if (pr) pr.onclick = () => printRec({ ...(D.rec || { type: D.type }), id: D.id, data: d });
  const pp = $('#sfPrep', p); if (pp) pp.onclick = () => printRec({ ...(D.rec || { type: D.type }), id: D.id, data: d }, true);
  const del = $('#sfDel', p); if (del) twoTap(del, 'Tap again to delete', async () => { try { await X.backend.del('sforms/' + D.id); toast('Deleted'); leave(); } catch (e) { toast(errText(e), 'bad'); } });
  async function save(andPrint) {
    const now = Date.now(), title = (def.title(d) || '').slice(0, 120);
    const ask = Array.isArray(d.att) ? d.att.filter(a => a.pid && !a.sig).map(a => a.pid) : [];
    const rec = D.id ? { data: d, title, ask, upd: now, updBy: X.me() } : { type: def.id, data: d, title, ask, by: X.me(), byName: meName(), at: now, upd: now };
    const size = JSON.stringify(rec).length; if (size > 900000) return toast('Too big to save: remove a photo or two', 'bad');
    const id = D.id || X.backend.newId('sforms');
    try { await X.backend.set('sforms/' + id, rec, { merge: true }); toast('Saved'); const full = { ...(D.rec || {}), ...rec, id }; if (andPrint) printRec(full); leave(); } catch (e) { toast(errText(e), 'bad'); }
  }
}
function addPhotos(input) {
  const D = SF.draft, k = input.dataset.ph, files = [...input.files].slice(0, 6 - (D.data[k] || []).length);
  Promise.all(files.map(f => new Promise(res => { const img = new Image(), u = URL.createObjectURL(f); img.onload = () => { const s = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.6)); }; img.onerror = () => res(null); img.src = u; })))
    .then(srcs => { D.data[k] = [...(D.data[k] || []), ...srcs.filter(Boolean)]; D.dirty = true; repaint(); });
}
// Signature / sketch pad in the dialog. Saved as a trimmed PNG.
function signPad(path, label, big) {
  const w = big ? 640 : 520, h = big ? 380 : 180;
  const d = X.dialog(label, `<p class="small muted" style="margin-top:0">${big ? 'Draw with a finger or the mouse.' : 'Sign with a finger or the mouse.'}</p><canvas id="sfPad" width="${w}" height="${h}" style="width:100%;max-width:${w}px;aspect-ratio:${w}/${h};border:1px solid var(--line);border-radius:8px;background:#fff;touch-action:none"></canvas>`,
    [{ label: 'Clear', run: () => { const c = $('#sfPad'); c.getContext('2d').clearRect(0, 0, c.width, c.height); c.dataset.ink = ''; } }, { label: 'Cancel' },
     { label: 'Done', cls: 'primary', run: dd => { const c = $('#sfPad'); setP(SF.draft.data, path, c.dataset.ink ? c.toDataURL('image/png') : ''); SF.draft.dirty = true; dd.close(); repaint(); } }]);
  const c = $('#sfPad'), g = c.getContext('2d'); g.lineWidth = big ? 2.5 : 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#14202b';
  let on = false; const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.onpointerdown = e => { on = true; c.setPointerCapture(e.pointerId); const [x, y] = pt(e); g.beginPath(); g.moveTo(x, y); };
  c.onpointermove = e => { if (!on) return; const [x, y] = pt(e); g.lineTo(x, y); g.stroke(); c.dataset.ink = '1'; };
  c.onpointerup = c.onpointercancel = () => { on = false; };
  void d;
}

/* ---------- Print ---------- */
const PCSS = `body{font:11.5px/1.4 system-ui,Segoe UI,Arial;margin:0;color:#14202b}.pg{padding:24px 30px}
  header{display:flex;gap:16px;align-items:center;border-bottom:3px solid #2f6b3a;padding-bottom:10px;margin-bottom:10px}header img{height:56px}h1{margin:0;font-size:20px}.sub{color:#4a5a68}
  .co{margin-left:auto;text-align:right;font-size:11px;color:#4a5a68}.co b{display:block;font-size:14px;color:#14202b}
  h2{font-size:13px;margin:14px 0 4px;padding:3px 6px;background:#eef3ef;color:#20412a;border-left:4px solid #2f6b3a}h3{font-size:12px;margin:10px 0 3px}
  .kv{display:grid;grid-template-columns:repeat(2,1fr);gap:2px 18px}.kv div{border-bottom:1px solid #dde3e8;padding:3px 0;break-inside:avoid}.kv span{color:#4a5a68;margin-right:6px}.kv .w{grid-column:1/-1}
  table{width:100%;border-collapse:collapse;margin:4px 0}th{background:#eef3ef;text-align:left;font-weight:700;border-bottom:2px solid #2f6b3a}th,td{padding:4px 6px;border-bottom:1px solid #dde3e8;vertical-align:top}tr{break-inside:avoid}
  .sig img{height:42px}.sk img{max-height:220px;max-width:100%;border:1px solid #dde3e8}.ph img{height:150px;margin:0 6px 6px 0;border:1px solid #dde3e8}
  .no{color:#a2410f;font-weight:700}.ok{color:#1d6b2f}.pre{white-space:pre-wrap}.chk{display:inline-block;margin-right:12px}.foot{margin-top:14px;font-size:10px;color:#6b7a87}.opts{display:flex;flex-wrap:wrap;gap:2px 14px;margin-top:3px}.opts.c2{display:grid;grid-template-columns:1fr 1fr}
  .line{display:inline-block;min-width:180px;border-bottom:1px solid #14202b;height:14px;vertical-align:bottom}.box{border:1px solid #9aa6b0;border-radius:4px;height:80px;margin-top:3px}table.att td{height:26px}@page{margin:12mm}@media print{.pg{padding:0}}`;
function printRec(r, blank = false) {
  const def = FORM(r.type), d = r.data || {}, co = X.company() || {};
  const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups for this page to print', 'bad');
  const val = v => v ? esc(v) : blank ? '<span class="line"></span>' : '<span style="color:#9aa">–</span>';
  const fmt = (f, v) => f.t === 'date' ? val(dLong(v)) : f.t === 'time' ? val(t12s(v)) : `<span class="pre">${val(v)}</span>`;
  const img = (v, cls) => v ? `<span class="${cls}"><img src="${v}" alt=""></span>` : blank ? '<span class="line"></span>' : '<span style="color:#9aa">Not signed</span>';
  let html = '', kv = [];
  const flush = () => { if (kv.length) { html += `<div class="kv">${kv.join('')}</div>`; kv = []; } };
  for (const f of def.fields) {
    if (!shown(f, d)) continue;
    const v = f.k ? d[f.k] : null;
    if (['text', 'person', 'site', 'unit', 'date', 'time'].includes(f.t)) { kv.push(`<div><span>${esc(f.l)}:</span>${fmt(f, v)}</div>`); continue; }
    if (f.t === 'sig') { kv.push(`<div class="sig"><span>${esc(f.l)}:</span>${img(v, '')}</div>`); continue; }
    if (f.t === 'radio') { kv.push(`<div><span>${esc(f.l)}:</span>${val(v)}</div>`); continue; }
    if (f.t === 'area') { kv.push(`<div class="w"><span>${esc(f.l)}:</span>${blank && !v ? '<div class="box"></div>' : `<div class="pre">${val(v)}</div>`}</div>`); continue; }
    if (f.t === 'checks') { const arr = v || []; kv.push(`<div class="w"><span>${esc(f.l)}:</span><div class="opts${f.cols ? ' c2' : ''}">${f.opts.concat(f.other ? ['Other'] : []).map(o => `<span class="chk">${arr.includes(o) ? '☑' : '☐'} ${esc(o)}${o === 'Other' ? (d[f.k + 'Other'] && arr.includes(o) ? ': ' + esc(d[f.k + 'Other']) : ': <span class="line" style="min-width:140px"></span>') : ''}</span>`).join('')}</div></div>`); continue; }
    flush();
    if (f.t === 'h') html += `<h2>${esc(f.l)}</h2>${f.note ? `<p style="margin:2px 0 6px;color:#4a5a68">${esc(f.note)}</p>` : ''}`;
    else if (f.t === 'note') html += `<p><b>${esc(f.l)}</b></p>`;
    else if (f.t === 'sketch') html += v ? `<h3>${esc(f.l)}</h3><div class="sk"><img src="${v}" alt=""></div>` : '';
    else if (f.t === 'attend') { const arr = v || [], n = blank ? Math.max(arr.length + 5, 15) : arr.length;
      html += n ? `<table class="att"><thead><tr><th style="width:28px">#</th><th style="width:45%">Attendee (print)</th><th>Signature</th></tr></thead><tbody>${Array.from({ length: n }, (_, i) => { const a = arr[i], ps = a && !a.sig ? phoneSig(r.id, a) : null;
        return `<tr><td>${i + 1}</td><td>${a ? esc(a.name) : ''}</td><td>${a && a.sig ? img(a.sig, 'sig') : ps ? `${img(ps.sig, 'sig')} <small style="color:#6b7a87">signed on phone</small>` : blank ? '' : '<span style="color:#9aa">Not signed</span>'}</td></tr>`; }).join('')}</tbody></table>` : '<p style="color:#9aa">No attendees listed</p>'; }
    else if (f.t === 'photos') html += blank ? '' : (v || []).length ? `<h3>${esc(f.l)}</h3><div class="ph">${v.map(s => `<img src="${s}" alt="">`).join('')}</div>` : '';
    else if (f.t === 'ynna') html += f.sections.map(([sec, items]) => `<h3>${esc(sec)}</h3><table><thead><tr><th>Item</th><th style="width:60px">Answer</th><th>Comments / corrective actions</th></tr></thead><tbody>${items.map(it => { const c = getP(d, `${f.k}.${it.replace(/\./g, '')}`) || {}; return `<tr><td>${esc(it)}</td><td class="${c.v === 'No' ? 'no' : ''}">${val(c.v)}</td><td>${esc(c.c || '')}</td></tr>`; }).join('')}</tbody></table>`).join('');
    else if (f.t === 'okd') html += (d[f.by] || []).map(kd => `<h3>${esc(kd)}</h3><table><tbody>${(f.groups[kd] || []).map(it => { const c = getP(d, `${f.k}.${(kd + ': ' + it).replace(/\./g, '')}`) || ''; return `<tr><td>${esc(it)}</td><td style="width:70px" class="${c === 'Defect' ? 'no' : c === 'OK' ? 'ok' : ''}">${val(c)}</td></tr>`; }).join('')}</tbody></table>`).join('');
    else if (f.t === 'ticks') html += f.sections.map(([sec, items]) => `<h3>${esc(sec)}</h3><table><tbody>${items.map(it => { const c = getP(d, `${f.k}.${it.replace(/\./g, '')}`) || {}; return `<tr><td style="width:22px">${c.ok ? '☑' : '☐'}</td><td>${esc(it)}</td><td style="width:40%;color:#4a5a68">${esc(c.n || '')}</td></tr>`; }).join('')}</tbody></table>`).join('');
    else if (f.t === 'matrix') html += `<table><thead><tr><th></th>${f.cols.map(c => `<th style="text-align:center">${esc(c)}</th>`).join('')}<th>Notes</th></tr></thead><tbody>${f.rows.map((rw, ri) => `<tr><td>${esc(rw)}</td>${f.cols.map((c, ci) => `<td style="text-align:center">${getP(d, `${f.k}.r${ri}.c${ci}`) ? '☑' : '☐'}</td>`).join('')}<td>${esc(getP(d, `${f.k}.r${ri}.n`) || '')}</td></tr>`).join('')}</tbody></table>`;
    else if (f.t === 'fixed') html += `<table><thead><tr><th></th><th>${esc(f.col)}</th></tr></thead><tbody>${f.rows.map(rw => `<tr><td style="width:35%">${esc(rw)}</td><td>${esc(getP(d, `${f.k}.${rw.replace(/\./g, '')}`) || '')}</td></tr>`).join('')}</tbody></table>`;
    else if (f.t === 'table') { const rows = (v || []).filter(rw => f.cols.some(([k]) => rw[k])); if (blank) while (rows.length < Math.max(5, (v || []).length)) rows.push({});
      const cell = (rw, [k, , t]) => t === 'sig' ? img(rw[k], 'sig') : t === 'date' ? esc(dLong(rw[k])) : t.startsWith('rank:') ? (([, a, b]) => esc(rankTxt(rank(rw[a], rw[b]))))(t.split(':')) : `<span class="pre">${esc(rw[k] || '')}</span>`;
      html += `<h3>${esc(f.l)}</h3>${rows.length ? `<table class="${blank ? 'att' : ''}"><thead><tr>${f.cols.map(([, l]) => `<th>${esc(l)}</th>`).join('')}${f.action ? '<th>Completed</th>' : ''}</tr></thead><tbody>${rows.map(rw => `<tr>${f.cols.map(c => `<td>${cell(rw, c)}</td>`).join('')}${f.action ? `<td>${rw.done ? esc(dLong(rw.done)) + (rw.doneBy ? ', ' + esc(rw.doneBy) : '') : ''}</td>` : ''}</tr>`).join('')}</tbody></table>` : '<p style="color:#9aa">None</p>'}`; }
  }
  flush();
  const by = blank ? 'Fill in by hand at the meeting, then enter it in the HL office app afterwards (Safety → Safety forms)' : def.noStamp ? (r.byName ? `Entered by ${esc(r.byName)}` : '') : r.byName ? `Filled in by ${esc(r.byName)}${r.at ? ', ' + esc(new Date(r.at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })) : ''}` : '';
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(def.name)}${r.title ? ' – ' + esc(r.title) : ''}</title><style>${PCSS}</style></head><body><section class="pg">
    <header><img src="${new URL('logo.png', location.href).href}" alt=""><div><h1>${esc(def.name.toUpperCase())}</h1><div class="sub">${esc([r.title, dLong(recDate(r))].filter(Boolean).join(' · '))}</div></div>
    <div class="co"><b>${esc(co.name || 'Heninger Landscaping')}</b>${esc(co.address || '4605 1st Street SE, Calgary, AB')}<br>${esc(co.phone || '403-453-1466')}</div></header>
    ${html}<p class="foot">${by}${by ? '.' : ''}${def.noStamp || blank ? '' : ` Printed ${esc(new Date().toLocaleString('en-CA'))}.`}</p></section><script>window.onload=()=>setTimeout(()=>print(),400)<\/script></body></html>`);
  w.document.close();
}

// Safety meetings over the last 12 months: one row per month (red if none was held), attendance by person, open action items.
function printMeetingReport() {
  const co = X.company() || {}, w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups for this page to print', 'bad');
  const now = new Date(), months = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }).reverse();
  const mtgs = SF.list.filter(r => r.type === 'meeting' && months.includes(recDate(r).slice(0, 7))).sort((a, b) => recDate(a).localeCompare(recDate(b)));
  const moName = m => new Date(m + '-15T12:00').toLocaleDateString('en-CA', { month: 'long', year: 'numeric' });
  const held = months.filter(m => mtgs.some(r => recDate(r).startsWith(m))).length;
  const people = {}; mtgs.forEach(r => (r.data.att || []).forEach(a => { const k = a.pid || a.name; const p = people[k] = people[k] || { name: a.name, n: 0, signed: 0, last: '' }; p.n++; if (attSigned(r.id, a)) p.signed++; if (recDate(r) > p.last) p.last = recDate(r); }));
  const acts = mtgs.flatMap(r => actionsOf(r).map(a => ({ r, ...a })));
  const topics = r => (r.data.agenda || []).map(x => x === 'Other' && r.data.agendaOther ? r.data.agendaOther : x);
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Safety meeting report</title><style>${PCSS}.miss td{color:#a2410f;font-weight:700;background:#fdf1ec}</style></head><body><section class="pg">
    <header><img src="${new URL('logo.png', location.href).href}" alt=""><div><h1>SAFETY MEETING REPORT</h1><div class="sub">${esc(moName(months[0]))} to ${esc(moName(months[11]))} · ${held} of 12 months had a meeting</div></div>
    <div class="co"><b>${esc(co.name || 'Heninger Landscaping')}</b>${esc(co.address || '4605 1st Street SE, Calgary, AB')}<br>${esc(co.phone || '403-453-1466')}</div></header>
    <h2>Meetings by month</h2><table><thead><tr><th>Month</th><th>Date</th><th>Facilitator</th><th>Location</th><th>Attendees</th><th>Topics covered</th></tr></thead><tbody>
    ${months.map(m => { const ms = mtgs.filter(r => recDate(r).startsWith(m)); return ms.length ? ms.map((r, i) => { const att = r.data.att || [], sg = att.filter(a => attSigned(r.id, a)).length;
      return `<tr><td>${i ? '' : esc(moName(m))}</td><td>${esc(dLong(recDate(r)))}</td><td>${esc(r.data.fac || '')}</td><td>${esc(r.data.loc || '')}</td><td>${att.length}${sg < att.length ? ` (${sg} signed)` : ''}</td><td>${esc(topics(r).join('; '))}</td></tr>`; }).join('') : `<tr class="miss"><td>${esc(moName(m))}</td><td colspan="5">No meeting</td></tr>`; }).join('')}</tbody></table>
    <h2>Attendance by person</h2>${Object.keys(people).length ? `<table><thead><tr><th>Name</th><th>Meetings attended</th><th>Signed</th><th>Last attended</th></tr></thead><tbody>${Object.values(people).sort((a, b) => a.name.localeCompare(b.name)).map(p => `<tr><td>${esc(p.name)}</td><td>${p.n} of ${mtgs.length}</td><td>${p.signed}</td><td>${esc(dLong(p.last))}</td></tr>`).join('')}</tbody></table>` : '<p>No attendees recorded.</p>'}
    <h2>Open action items from meetings</h2>${acts.length ? `<table><thead><tr><th>Item</th><th>Person responsible</th><th>Target date</th><th>Meeting</th></tr></thead><tbody>${acts.map(({ r, row }) => `<tr><td>${esc(row.item || '')}</td><td>${esc(row.who || '')}</td><td>${esc(dLong(row.due))}</td><td>${esc(dLong(recDate(r)))}</td></tr>`).join('')}</tbody></table>` : '<p>None open.</p>'}
    </section><script>window.onload=()=>setTimeout(()=>print(),400)<\/script></body></html>`);
  w.document.close();
}

/* ---------- Crew app: sign a safety meeting on your own phone ----------
   Shows a banner at the top of the crew app for each meeting that lists this person and that they haven't signed yet. */
const CS = { mine: [], signed: {}, open: null, seen: null };
export function startCrewSign(ctx) {
  const host = document.getElementById('signbar'); if (!host) return () => {};
  const u1 = ctx.backend.watchList('sforms', [['ask', 'array-contains', ctx.me()]], rs => { CS.mine = rs.filter(r => r.type === 'meeting'); paintCrew(ctx, host); }, () => {});
  const u2 = ctx.backend.watchList('sfsigs', [['pid', '==', ctx.me()]], ss => { CS.signed = Object.fromEntries(ss.map(x => [x.formId, x])); paintCrew(ctx, host); }, () => {});
  return () => { u1(); u2(); host.innerHTML = ''; };
}
function paintCrew(ctx, host) {
  const todo = CS.mine.filter(r => !CS.signed[r.id]).sort((a, b) => recDate(b).localeCompare(recDate(a)));
  const key = todo.map(r => r.id).join(',');
  if (CS.seen !== null && todo.some(r => !CS.seen.includes(r.id))) { try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} }
  CS.seen = todo.map(r => r.id); void key;
  if (CS.open && !todo.some(r => r.id === CS.open)) CS.open = null;
  if (!todo.length) { host.innerHTML = ''; return; }
  const r = CS.open && todo.find(x => x.id === CS.open);
  if (!r) {
    host.innerHTML = `<div class="wrap">${todo.map(x => `<button type="button" class="banner info signask" data-sopen="${x.id}">✍️ <b>Sign the safety meeting</b> <span class="small">${esc(dLong(recDate(x)))}${x.data.loc ? ' · ' + esc(x.data.loc) : ''}</span> <span class="small">Tap to read and sign ›</span></button>`).join('')}</div>`;
    $$('[data-sopen]', host).forEach(b => b.onclick = () => { CS.open = b.dataset.sopen; paintCrew(ctx, host); });
    return;
  }
  const d = r.data, tp = (d.agenda || []).map(x => x === 'Other' && d.agendaOther ? d.agendaOther : x), acts = (d.actions || []).filter(a => a.item);
  const me = (ctx.people().find(p => p.id === ctx.me()) || {}).name || '';
  host.innerHTML = `<div class="wrap"><div class="card signcard"><h2 style="margin:0 0 4px">🗣️ Safety meeting</h2><p class="small muted" style="margin:0">${esc(dLong(recDate(r)))}${d.time ? ' · ' + esc(t12s(d.time)) : ''}${d.loc ? ' · ' + esc(d.loc) : ''}${d.fac ? ' · led by ' + esc(d.fac) : ''}</p>
    ${tp.length ? `<h3>What we covered</h3><ul>${tp.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${d.feedback ? `<h3>Feedback / safety concerns</h3><p style="white-space:pre-line">${esc(d.feedback)}</p>` : ''}
    ${acts.length ? `<h3>Action items</h3><ul>${acts.map(a => `<li>${esc(a.item)}${a.who ? ` <span class="small muted">(${esc(a.who)}${a.due ? ', by ' + esc(dLong(a.due)) : ''})</span>` : ''}</li>`).join('')}</ul>` : ''}
    ${d.notes ? `<h3>Other notes</h3><p style="white-space:pre-line">${esc(d.notes)}</p>` : ''}
    <p class="banner info small" style="font-weight:500">By signing, I confirm I attended this safety meeting, understood the information, and had the opportunity to ask questions.</p>
    <label class="f">Sign here, ${esc(me.split(' ')[0])}</label><canvas id="csPad" width="520" height="180" style="width:100%;aspect-ratio:520/180;border:1px solid var(--line);border-radius:8px;background:#fff;touch-action:none"></canvas>
    <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn" type="button" id="csBack">Later</button><button class="btn" type="button" id="csClr">Clear</button><button class="btn primary" type="button" id="csSign">Sign</button></div>
    <p class="small muted">Weren’t at this meeting? Tell the office.</p></div></div>`;
  const c = $('#csPad', host), g = c.getContext('2d'); g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#14202b';
  let on = false; const pt = e => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * c.width / b.width, (e.clientY - b.top) * c.height / b.height]; };
  c.onpointerdown = e => { on = true; c.setPointerCapture(e.pointerId); const [x, y] = pt(e); g.beginPath(); g.moveTo(x, y); };
  c.onpointermove = e => { if (!on) return; const [x, y] = pt(e); g.lineTo(x, y); g.stroke(); c.dataset.ink = '1'; };
  c.onpointerup = c.onpointercancel = () => { on = false; };
  $('#csBack', host).onclick = () => { CS.open = null; paintCrew(ctx, host); };
  $('#csClr', host).onclick = () => { g.clearRect(0, 0, c.width, c.height); c.dataset.ink = ''; };
  $('#csSign', host).onclick = async () => {
    if (!c.dataset.ink) return toast('Sign in the box first', 'bad');
    try { await ctx.backend.set(`sfsigs/${r.id}_${ctx.me()}`, { formId: r.id, pid: ctx.me(), name: me, sig: c.toDataURL('image/png'), at: Date.now() }); toast('✓ Signed. Thanks!'); CS.open = null; window.scrollTo(0, 0); }
    catch (e) { toast(errText(e), 'bad'); }
  };
  host.scrollIntoView({ block: 'start' });
}
