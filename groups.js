// User groups: who can do what. Each person has one group (people/{id}.group). Settings live in meta/groups and are edited by the Owner.
// The office app is open to groups with `office`; everyone can use the crew app (clock, routes, purchase orders).
export const GROUPS = [
  { id: 'owner', name: 'Owner', office: true, limit: null, poAll: true, poBooks: true, poReceive: true, manage: true, assets: true, tickets: true },
  { id: 'cfo', name: 'CFO', office: true, limit: null, poAll: true, poBooks: true, poReceive: false, manage: false, assets: false, tickets: false },
  { id: 'office', name: 'Office Manager', office: true, limit: 5000, poAll: true, poBooks: true, poReceive: true, manage: false, assets: true, tickets: true },
  { id: 'ops', name: 'Operations Manager', office: true, limit: 5000, poAll: true, poBooks: false, poReceive: true, manage: false, assets: true, tickets: true },
  { id: 'shop', name: 'Shop Foreman', office: false, limit: 500, poAll: true, poBooks: false, poReceive: true, manage: false, assets: true, tickets: true },
  { id: 'crew', name: 'Crew', office: false, limit: 0, poAll: false, poBooks: false, poReceive: false, manage: false, assets: false, tickets: false }
];
// What each setting means (shown in the Groups card).
export const GROUP_FLAGS = [['office', 'Office app'], ['poAll', 'Sees all POs'], ['poReceive', 'Receives orders'], ['poBooks', 'Marks POs entered in QuickBooks'], ['assets', 'Assets & work orders'], ['tickets', 'Edits field tickets'], ['manage', 'Changes groups']];
export function groupsCfg(m) {
  return GROUPS.map(g => { const o = (m && m.groups && m.groups[g.id]) || {}; return { ...g, ...o, id: g.id }; });
}
export const groupId = p => (p && p.group) || (p && p.role === 'admin' ? 'office' : 'crew');
export const groupOf = (cfg, p) => cfg.find(g => g.id === groupId(p)) || cfg[cfg.length - 1];
// Approval limit in dollars: null = no limit, 0 = can't approve.
export const canApprove = (cfg, p, amount) => { const g = groupOf(cfg, p); return g.limit == null || (g.limit > 0 && amount <= g.limit + 0.005); };
export const limitTxt = l => l == null ? 'No limit' : l > 0 ? '$' + Number(l).toLocaleString() : 'Can’t approve';
