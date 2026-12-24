import express from 'express';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';

const app = express();
// على الإنترنت: لا يعمل التطبيق بدون كلمة مرور
const password = process.env.APP_PASSWORD;
if (process.env.RENDER && !password) throw new Error('APP_PASSWORD is required');
app.use((req, res, next) => {
  if (!password) return next();
  const [, encoded = ''] = (req.headers.authorization ?? '').split(' ');
  const decoded = Buffer.from(encoded, 'base64').toString();
  if (decoded === `admin:${password}`) return next();
  res.set('WWW-Authenticate', 'Basic realm="jard"').status(401).send('Login required');
});
app.use(express.json());
// ملفات الواجهة بعد بنائها
app.use(express.static(fileURLToPath(new URL('../client/dist', import.meta.url))));

const fail = (res, msg) => res.status(400).json({ error: msg });

app.get('/api/products', (req, res) => {
  res.json(db.prepare('SELECT * FROM products ORDER BY id').all());
});

app.post('/api/products', (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  if (!name) return fail(res, 'اكتب اسم الصنف');
  const price = req.body?.price;
  if (!Number.isInteger(price) || price < 0) return fail(res, 'السعر غير صحيح');
  if (db.prepare('SELECT 1 FROM products WHERE name = ?').get(name))
    return fail(res, 'الصنف موجود مسبقاً');
  db.prepare('INSERT INTO products (name, price) VALUES (?, ?)').run(name, price);
  res.status(201).json({ ok: true });
});

app.post('/api/movements', (req, res) => {
  const { productId, type, qty, date } = req.body ?? {};
  if (!['in', 'out', 'count'].includes(type)) return fail(res, 'نوع الحركة غير صحيح');
  if (!Number.isInteger(qty) || qty < 0 || (type !== 'count' && qty === 0))
    return fail(res, 'الكمية يجب أن تكون عدداً صحيحاً موجباً');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return fail(res, 'التاريخ غير صحيح');
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!product) return fail(res, 'اختر صنفاً');
  if (!product.stocked && type !== 'out') return fail(res, 'المشروبات تسجَّل كصرف (بيع) فقط');

  const { atDate, total } = db.prepare(`
    SELECT COALESCE(SUM(CASE WHEN date <= ? THEN qty END), 0) AS atDate,
           COALESCE(SUM(qty), 0) AS total
    FROM movements WHERE product_id = ?`).get(date, productId);

  if (type === 'out' && product.stocked && qty > Math.min(atDate, total)) return fail(res, 'الرصيد لا يكفي');

  // في الجرد الفعلي نخزن الفرق بين المعدود ورصيد النظام
  const signed = type === 'in' ? qty : type === 'out' ? -qty : qty - atDate;
  db.prepare('INSERT INTO movements (product_id, type, qty, date, price) VALUES (?,?,?,?,?)')
    .run(productId, type, signed, date, product.price);
  res.status(201).json({ ok: true });
});

// period = 2026-12-24 (يومي) أو 2026-12 (شهري) أو 2026 (سنوي)
app.get('/api/report', (req, res) => {
  const period = String(req.query.period ?? '');
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(period)) return fail(res, 'الفترة غير صحيحة');

  res.json(db.prepare(`
    SELECT p.id, p.name, p.stocked,
      COALESCE(SUM(CASE WHEN m.date LIKE $p || '%' AND m.type = 'out' THEN -m.qty * m.price END), 0) AS value,
      COALESCE(SUM(CASE WHEN m.date < $p THEN m.qty END), 0) AS opening,
      COALESCE(SUM(CASE WHEN m.date LIKE $p || '%' AND m.type = 'in' THEN m.qty END), 0) AS added,
      COALESCE(SUM(CASE WHEN m.date LIKE $p || '%' AND m.type = 'out' THEN -m.qty END), 0) AS removed,
      COALESCE(SUM(CASE WHEN m.date LIKE $p || '%' AND m.type = 'count' THEN m.qty END), 0) AS diff,
      COALESCE(SUM(CASE WHEN m.date < $p OR m.date LIKE $p || '%' THEN m.qty END), 0) AS closing
    FROM products p LEFT JOIN movements m ON m.product_id = p.id
    GROUP BY p.id ORDER BY p.id`).all({ $p: period }));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'خطأ في الخادم' });
});

const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`API على http://localhost:${port}`));
