import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

// الربط مع قاعدة البيانات: ملف واحد يُنشأ تلقائياً بجانب هذا الملف
export const db = new DatabaseSync(
  process.env.DB_PATH || fileURLToPath(new URL('./inventory.db', import.meta.url)));

db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS products (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    price   INTEGER NOT NULL DEFAULT 0,  -- بالقرش
    stocked INTEGER NOT NULL DEFAULT 1   -- 0 = مشروب يُحضّر عند الطلب
  );
  CREATE TABLE IF NOT EXISTS movements (
    id         INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    type       TEXT NOT NULL CHECK (type IN ('in','out','count')),
    qty        INTEGER NOT NULL,          -- موجب للإضافة وسالب للصرف
    date       TEXT NOT NULL,             -- YYYY-MM-DD
    price      INTEGER NOT NULL DEFAULT 0 -- السعر وقت الحركة
  );
  CREATE INDEX IF NOT EXISTS idx_mov ON movements(product_id, date);
`);

// المشروبات الساخنة من قائمة الكافتيريا (الأسعار بالقرش)
const drinks = [
  ['قهوة تركية', 60], ['3 in 1', 50], ['2 in 1', 50], ['كابتشينو', 50], ['موكا', 50],
  ['اسبريسو', 35], ['بلاك', 35], ['زهورات', 35], ['شاي', 25],
];
const add = db.prepare('INSERT OR IGNORE INTO products (name, price, stocked) VALUES (?, ?, 0)');
for (const [name, price] of drinks) add.run(name, price);
