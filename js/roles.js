// أدوار المستخدمين محليًا: مدير / مبيعات / ورشة — الصلاحيات بتتحفظ على الجهاز
const ROLE_KEY = 'orbitKitchen.role.v1';
const PIN_KEY = 'orbitKitchen.rolePins.v1';

export const ROLES = [
  { key: 'admin', label: 'مدير', desc: 'كل حاجة: تصميم، أسعار، تكلفة، مخزون، ورشة' },
  { key: 'sales', label: 'مبيعات', desc: 'تصميم وعرض سعر — من غير تكلفة ولا مخزون' },
  { key: 'workshop', label: 'ورشة', desc: 'قائمة ألواح وليبلات وحفر — من غير أسعار ولا هامش' },
];

export const PERMS = {
  admin: { design: true, prices: true, cost: true, stock: true, crm: true, settings: true, clientExport: true, rules: true },
  sales: { design: true, prices: true, cost: false, stock: false, crm: true, settings: false, clientExport: true, rules: true },
  workshop: { design: false, prices: false, cost: false, stock: false, crm: false, settings: false, clientExport: false, rules: true },
};

// المستندات الممنوعة لكل دور
export const BLOCKED_DOCS = {
  admin: [],
  sales: ['cost', 'offcuts'],
  workshop: ['quote', 'invoice', 'po', 'crm', 'cost', 'offcuts'],
};

export const roleLabel = (k) => (ROLES.find((r) => r.key === k) || ROLES[0]).label;

export function currentRole() {
  try {
    const r = localStorage.getItem(ROLE_KEY);
    return PERMS[r] ? r : 'admin';
  } catch (e) { return 'admin'; }
}

export function setRole(role) {
  const r = PERMS[role] ? role : 'admin';
  try { localStorage.setItem(ROLE_KEY, r); } catch (e) { /* مش متاح */ }
  return r;
}

export function can(perm, role) {
  const r = role || currentRole();
  return !!(PERMS[r] && PERMS[r][perm]);
}

export function docAllowed(key, role) {
  const r = role || currentRole();
  return !(BLOCKED_DOCS[r] || []).includes(key);
}

function pins() {
  try { return JSON.parse(localStorage.getItem(PIN_KEY) || '{}') || {}; } catch (e) { return {}; }
}

function savePins(o) {
  try { localStorage.setItem(PIN_KEY, JSON.stringify(o)); } catch (e) { /* مش متاح */ }
}

export const hasPin = (role) => !!pins()[role];

async function hash(text) {
  const t = String(text);
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ok:' + t));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    // احتياطي لو المتصفح مش بيدعم crypto.subtle
    let h = 5381;
    for (let i = 0; i < t.length; i += 1) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0;
    return 'f' + h.toString(16);
  }
}

export async function setPin(role, pin) {
  const o = pins();
  if (!pin) delete o[role];
  else o[role] = await hash(pin);
  savePins(o);
}

export async function checkPin(role, pin) {
  const o = pins();
  if (!o[role]) return true;
  return o[role] === (await hash(pin));
}
