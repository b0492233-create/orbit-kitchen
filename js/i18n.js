// قاموس الواجهة (عربي افتراضي + إنجليزي) مع اتجاه الصفحة.
export const DICT = {
  ar: {
    dir: 'rtl',
    brand: 'أوربت كيتشن',
    undo: '↶ تراجع', newProj: 'جديد', open: 'فتح', save: 'حفظ', info: 'بيانات', docs: 'مستندات',
    settings: 'إعدادات', more: 'المزيد', projectName: 'مشروع جديد',
    tabRoom: 'الغرفة', tabCatalog: 'الكتالوج', tabQuote: 'الكميات',
    viewPlan: 'مسقط علوي', viewElev: 'واجهة', view3d: 'منظور 3D',
    quickShape: 'قالب سريع', straight: 'خط مستقيم', shapeL: 'شكل L', shapeU: 'شكل U', free: 'حر',
    wallHeight: 'ارتفاع الحيطة', walls: 'حيطان الغرفة', addWall: '+ حيطة',
    length: 'الطول', angle: 'الزاوية', wall: 'حيطة',
    openings: 'أبواب وشبابيك', addOpening: '+ فتحة', symbols: 'رموز فنية (كهرباء/سباكة/غاز)', addSymbol: '+ رمز',
    decorPlaced: 'ديكور موضوع في الغرفة', obstacles: 'أعمدة وعوائق', addObstacle: '+ عمود',
    floorCeil: 'الأرضية والسقف', floorType: 'نوع الأرضية', ceilingType: 'نوع السقف',
    roomSummary: 'ملخص الغرفة', area: 'المساحة', perimeter: 'محيط الغرفة', wallCount: 'عدد الحيطان',
    closed: 'الزوايا والحيطان مقفولة صح.', notClosed: 'الحيطان مش مقفولة',
    autoClose: 'إغلاق تلقائي',
    searchCatalog: 'بحث في الكتالوج...', myCatalog: 'كتالوجي (أصناف مخصصة)', addItem: '+ صنف',
    decorDevices: 'ديكور وأجهزة', usedUnits: 'الوحدات المستخدمة', customSize: 'مقاس مخصص', add: 'إضافة',
    width: 'العرض', depth: 'العمق', height: 'الارتفاع', offset: 'من بداية الحيطة', sill: 'عتبة', type: 'النوع',
    price: 'السعر', qty: 'العدد', total: 'الإجمالي', item: 'البند',
    floor: 'أرضي', wallUnit: 'علوي', tallUnit: 'طويل',
    printQuote: 'طباعة عرض السعر', linears: 'القطع الخطية', addExtra: '+ بند إضافي',
    selectHint: 'اضغط على حيطة أو وحدة لتحديدها', multiHint: 'وحدة محددة · Shift+ضغط لإضافة/إزالة',
    statusHint: 'اختر وحدة من الواجهة لتعديلها',
    saveOk: 'تم حفظ المشروع', imported: 'تم استيراد المشروع', badFile: 'الملف مش صالح',
    undoOk: 'تم التراجع', nothingUndo: 'مفيش تعديل أرجعه',
    docsTitle: 'المستندات', infoTitle: 'بيانات المشروع والعميل', settingsTitle: 'الإعدادات',
    statsTitle: 'إحصائيات المشروع', newTitle: 'مشروع جديد', openTitle: 'المشاريع المحفوظة',
    name: 'الاسم', client: 'العميل', company: 'الشركة', phone: 'الهاتف', address: 'العنوان', notes: 'ملاحظات',
    currency: 'العملة', adjustPrices: 'تعديل كل الأسعار', language: 'اللغة', unitsLabel: 'وحدة القياس',
    print: 'طباعة', cancel: 'إلغاء', close: 'إغلاق', delete: 'حذف', apply: 'حفظ', add2: 'إضافة',
    quote: 'عرض سعر', invoice: 'فاتورة', purchase: 'أمر شراء', parts: 'قائمة وحدات', cutting: 'قائمة قطع',
    worktop: 'رسم رخامة', csv: 'قائمة قطع CSV (تنزيل)', scaledPrint: 'طباعة هندسية بمقياس دقيق (A4/A3)',
    paper: 'الورقة', scale: 'المقياس', date: 'التاريخ', vat: 'ضريبة القيمة المضافة',
    pano: 'بانوراما ٣٦٠', vr: 'وضع VR', night: 'إضاءة ليل/نهار', shot: 'تصدير صورة',
  },
  en: {
    dir: 'ltr',
    brand: 'Orbit Kitchen',
    undo: '↶ Undo', newProj: 'New', open: 'Open', save: 'Save', info: 'Client', docs: 'Documents',
    settings: 'Settings', more: 'More', projectName: 'New project',
    tabRoom: 'Room', tabCatalog: 'Catalog', tabQuote: 'Quantities',
    viewPlan: 'Top view', viewElev: 'Elevation', view3d: '3D view',
    quickShape: 'Quick shape', straight: 'Straight', shapeL: 'L shape', shapeU: 'U shape', free: 'Free',
    wallHeight: 'Wall height', walls: 'Room walls', addWall: '+ Wall',
    length: 'Length', angle: 'Angle', wall: 'Wall',
    openings: 'Doors & windows', addOpening: '+ Opening', symbols: 'Technical symbols (power/water/gas)', addSymbol: '+ Symbol',
    decorPlaced: 'Placed decor', obstacles: 'Columns & obstacles', addObstacle: '+ Column',
    floorCeil: 'Floor & ceiling', floorType: 'Floor type', ceilingType: 'Ceiling type',
    roomSummary: 'Room summary', area: 'Area', perimeter: 'Perimeter', wallCount: 'Walls',
    closed: 'Walls and angles are closed.', notClosed: 'Walls are not closed',
    autoClose: 'Auto close',
    searchCatalog: 'Search catalog...', myCatalog: 'My catalog (custom items)', addItem: '+ Item',
    decorDevices: 'Decor & appliances', usedUnits: 'Placed units', customSize: 'Custom size', add: 'Add',
    width: 'Width', depth: 'Depth', height: 'Height', offset: 'From wall start', sill: 'Sill', type: 'Type',
    price: 'Price', qty: 'Qty', total: 'Total', item: 'Item',
    floor: 'Base', wallUnit: 'Wall', tallUnit: 'Tall',
    printQuote: 'Print quotation', linears: 'Linear items', addExtra: '+ Extra item',
    selectHint: 'Tap a wall or unit to select', multiHint: 'units selected · Shift+click to add/remove',
    statusHint: 'Pick a unit in the elevation to edit',
    saveOk: 'Project saved', imported: 'Project imported', badFile: 'Invalid file',
    undoOk: 'Undone', nothingUndo: 'Nothing to undo',
    docsTitle: 'Documents', infoTitle: 'Project & client details', settingsTitle: 'Settings',
    statsTitle: 'Project statistics', newTitle: 'New project', openTitle: 'Saved projects',
    name: 'Name', client: 'Client', company: 'Company', phone: 'Phone', address: 'Address', notes: 'Notes',
    currency: 'Currency', adjustPrices: 'Adjust all prices', language: 'Language', unitsLabel: 'Units',
    print: 'Print', cancel: 'Cancel', close: 'Close', delete: 'Delete', apply: 'Save', add2: 'Add',
    quote: 'Quotation', invoice: 'Invoice', purchase: 'Purchase order', parts: 'Parts list', cutting: 'Cutting list',
    worktop: 'Worktop drawing', csv: 'Cutting list CSV (download)', scaledPrint: 'Engineering print to scale (A4/A3)',
    paper: 'Paper', scale: 'Scale', date: 'Date', vat: 'VAT',
    pano: '360 panorama', vr: 'VR mode', night: 'Day/night lighting', shot: 'Export image',
  },
};

export function t(lang, key) {
  const d = DICT[lang] || DICT.ar;
  return d[key] !== undefined ? d[key] : (DICT.ar[key] !== undefined ? DICT.ar[key] : key);
}

import { EN_MAP } from './i18n-map.js';

let currentLang = 'ar';
let writing = false;
const originals = new WeakMap();

function translateTextNode(node) {
  if (!originals.has(node)) originals.set(node, node.nodeValue);
  const orig = originals.get(node);
  const trimmed = orig.trim();
  if (!trimmed) return;
  const next = currentLang === 'en' ? (EN_MAP[trimmed] || trimmed) : trimmed;
  if (node.nodeValue !== orig.replace(trimmed, next)) {
    writing = true;
    node.nodeValue = orig.replace(trimmed, next);
    writing = false;
  }
}

export function translateTree(root) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  const nodes = [];
  let n;
  while ((n = walker.nextNode())) nodes.push(n);
  nodes.forEach(translateTextNode);
  (root.querySelectorAll ? root.querySelectorAll('input[placeholder], [title]') : []).forEach(el => {
    if (el.placeholder) {
      if (!el.dataset.ph) el.dataset.ph = el.placeholder;
      const ph = currentLang === 'en' ? (EN_MAP[el.dataset.ph] || el.dataset.ph) : el.dataset.ph;
      if (el.placeholder !== ph) { el.placeholder = ph; }
    }
    if (el.title) {
      if (!el.dataset.tt) el.dataset.tt = el.title;
      const tt = currentLang === 'en' ? (EN_MAP[el.dataset.tt] || el.dataset.tt) : el.dataset.tt;
      if (el.title !== tt) el.title = tt;
    }
  });
}

export function currentLanguage() { return currentLang; }

export function setLang(lang, root) {
  currentLang = lang === 'en' ? 'en' : 'ar';
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === 'en' ? 'ltr' : 'rtl';
  translateTree(root || document.body);
}

export function observeDom() {
  const mo = new MutationObserver((muts) => {
    if (writing) return;
    for (const m of muts) {
      if (m.type === 'characterData') translateTextNode(m.target);
      else m.addedNodes && m.addedNodes.forEach(node => {
        if (node.nodeType === 3) translateTextNode(node);
        else if (node.nodeType === 1) translateTree(node);
      });
    }
  });
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
}

export function applyLang(lang) {
  const d = DICT[lang] || DICT.ar;
  document.documentElement.lang = lang;
  document.documentElement.dir = d.dir;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const k = el.dataset.i18n;
    if (d[k]) el.textContent = d[k];
  });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => {
    const k = el.dataset.i18nPh;
    if (d[k]) el.placeholder = d[k];
  });
}
