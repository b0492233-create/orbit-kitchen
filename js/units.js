// وحدات القياس: التخزين داخليًا بالسنتيمتر، والعرض/الإدخال حسب إعداد المستخدم.
export const UNITS = {
  cm: { key: 'cm', labelAr: 'سم', labelEn: 'cm', perCm: 1 },
  m: { key: 'm', labelAr: 'م', labelEn: 'm', perCm: 0.01 },
  inch: { key: 'inch', labelAr: 'بوصة', labelEn: 'in', perCm: 1 / 2.54 },
};

export function unitDef(units) {
  return UNITS[units] || UNITS.cm;
}

export function toDisplay(cm, units) {
  return (Number(cm) || 0) * unitDef(units).perCm;
}

export function toCm(value, units) {
  const f = unitDef(units).perCm;
  return f ? (Number(value) || 0) / f : 0;
}

export function fmtLen(cm, units, digits, lang) {
  const u = unitDef(units);
  const v = toDisplay(cm, units);
  const d = digits !== undefined ? digits : (u.key === 'cm' ? 0 : u.key === 'm' ? 2 : 1);
  const label = lang === 'en' ? u.labelEn : u.labelAr;
  return `${v.toFixed(d)} ${label}`;
}

export function fmtLenShort(cm, units) {
  return fmtLen(cm, units);
}

export function fmtArea(cm2, units) {
  const a = (Number(cm2) || 0) / 10000; // م²
  if (units === 'inch') return `${(a * 10.7639).toFixed(2)} قدم²`;
  return `${a.toFixed(2)} م²`;
}
