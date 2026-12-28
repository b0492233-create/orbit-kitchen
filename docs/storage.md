# طبقة التخزين — ويب و SQLite أوف لاين

## الواجهة الواحدة
كل الكود بيتعامل مع `js/storage.js` بس:

| الدالة | الوظيفة |
|---|---|
| `listProjects()` | قايمة المشاريع (id/name/updatedAt/unitCount) |
| `getProject(id)` | مشروع كامل |
| `saveProject(project)` | حفظ/تحديث |
| `deleteProject(id)` | حذف |
| `lastProject()` | آخر مشروع مفتوح |
| `exportProject(project)` | تصدير ملف `.orbitkitchen.json` |
| `importProject(file)` | استيراد ملف |

المحرك بيختار تلقائيًا:
- **متصفح** → `webAdapter` على localStorage (زي ما هو).
- **ديسكتوب** → `desktopAdapter` عبر `window.orbit` (IPC) → SQLite في الـmain process.

## قاعدة البيانات (Electron)
- الملف: `app.getPath('userData')/orbit-kitchen.db`
- `better-sqlite3` في الـmain process فقط. الواجهة مالهاش أي وصول مباشر للملف.
- `foreign_keys = ON` و `journal_mode = WAL`.
- Migrations مرقّمة في جدول `schema_migrations` (النسخة الحالية 1).

### السكيما
```
projects(id PK, name, client, updated_at, created_at, data JSON)
rooms(id PK, project_id FK→projects CASCADE, name, height_cm, floor_type, ceiling_type)
walls(id PK, room_id FK→rooms, project_id FK→projects, name, length_cm, angle_deg, sort_order)
units(id PK, project_id FK, wall_id FK→walls SET NULL, type, width_cm, depth_cm, height_cm,
      offset_cm, rot_deg, dy_cm, price, color, supplier)
items(id PK, project_id FK, kind, ref_id, qty, price, meta)
catalog_items(id PK, project_id FK, code, type, w_cm, d_cm, h_cm, price, supplier)
suppliers(id PK, project_id FK, name, point_value, buy_coef, sell_coef)
settings(project_id PK FK→projects CASCADE, data JSON)
meta(key PK, value)
```

`projects.data` هو المصدر الحقيقي للمشروع كامل (نفس صيغة ملف التصدير)، والجداول التانية مرايا مفهرسة للاستعلام والتقارير. الحفظ بيعمل الاتنين في transaction واحدة.

## النسخ الاحتياطي
- `window.orbit.db.backup()` → يفتح dialog ويحفظ نسخة `.db` في مكان يختاره المستخدم.
- `window.orbit.db.restore()` → يتحقق إن الملف SQLite سليم (SELECT على `projects`) قبل ما يستبدل القاعدة الحالية.
- `window.orbit.db.info()` → المحرك + المسار + نسخة السكيما.

## الأوف لاين
مفيش أي طلب شبكة في أي مسار من المسارات دي. ملفات الـHDRI بتتحمّل من `assets/hdri` جوّه التطبيق نفسه.

## لو better-sqlite3 مش متسطّب
`electron/db.js` بيرجع تلقائيًا لمخزن JSON على `Documents/OrbitKitchen/projects` (نفس المسار القديم) عشان التطبيق مايقفش. لتفعيل SQLite: `npm i better-sqlite3` وإعادة البناء للنسخة اللي بتتوزّع.
