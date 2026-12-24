import { useEffect, useState } from 'react';

async function api(url, body) {
  const res = await fetch(url, body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'تعذر الاتصال بالخادم');
  return data;
}

const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD بتوقيتك المحلي
const LENGTH = { day: 10, month: 7, year: 4 };
const LABELS = { day: 'يومي', month: 'شهري', year: 'سنوي' };

export default function App() {
  const [products, setProducts] = useState([]);
  const [rows, setRows] = useState([]);
  const [mode, setMode] = useState('day');
  const [viewDate, setViewDate] = useState(today);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [form, setForm] = useState({ productId: '', type: 'in', qty: '', date: today });
  const [message, setMessage] = useState('');

  const period = viewDate.slice(0, LENGTH[mode]);

  async function load() {
    try {
      const [p, r] = await Promise.all([
        api('/api/products'),
        api(`/api/report?period=${period}`),
      ]);
      setProducts(p);
      setRows(r);
    } catch (e) {
      setMessage(e.message);
    }
  }

  useEffect(() => { load(); }, [period]);

  async function save(e, url, body, reset) {
    e.preventDefault();
    try {
      await api(url, body);
      reset();
      setMessage('تم الحفظ');
      await load();
    } catch (err) {
      setMessage(err.message);
    }
  }

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <main>
      <h1>دفتر الجرد</h1>

      <form onSubmit={(e) => save(e, '/api/products',
        { name, price: Number(price) }, () => { setName(''); setPrice(''); })}>
        <input placeholder="اسم صنف جديد" value={name} onChange={(e) => setName(e.target.value)} required />
        <input type="number" min="0" step="1" placeholder="السعر بالقرش" value={price} onChange={(e) => setPrice(e.target.value)} required />
        <button>إضافة صنف</button>
      </form>

      <form onSubmit={(e) => save(e, '/api/movements',
        { ...form, productId: Number(form.productId), qty: Number(form.qty) },
        () => setForm({ ...form, qty: '' }))}>
        <select value={form.productId} onChange={set('productId')} required>
          <option value="">اختر الصنف</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.price} قرش)</option>)}
        </select>
        <select value={form.type} onChange={set('type')}>
          <option value="in">إدخال</option>
          <option value="out">صرف / بيع</option>
          <option value="count">جرد فعلي (العدد الموجود)</option>
        </select>
        <input type="number" min="0" step="1" placeholder="الكمية" value={form.qty} onChange={set('qty')} required />
        <input type="date" value={form.date} onChange={set('date')} required />
        <button>حفظ الحركة</button>
      </form>

      <p role="status">{message}</p>

      <nav>
        {Object.entries(LABELS).map(([key, label]) => (
          <button key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>
        ))}
        <input type="date" value={viewDate} onChange={(e) => e.target.value && setViewDate(e.target.value)} />
        <strong>تقرير {period}</strong>
      </nav>

      <div className="scroll">
        <table>
          <thead>
            <tr><th>الصنف</th><th>أول المدة</th><th>إدخال</th><th>صرف</th><th>فرق الجرد</th><th>آخر المدة</th><th>قيمة المبيعات (دينار)</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td>
                <td>{r.stocked ? r.opening : '—'}</td>
                <td>{r.stocked ? r.added : '—'}</td>
                <td>{r.removed}</td>
                <td className={r.diff < 0 ? 'short' : ''} dir="ltr">{r.stocked ? r.diff : '—'}</td>
                <td><b>{r.stocked ? r.closing : '—'}</b></td>
                <td>{(r.value / 100).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>مجموع المبيعات: <b>{(rows.reduce((sum, r) => sum + r.value, 0) / 100).toFixed(2)} دينار</b></p>
      {rows.length === 0 && <p>أضف أول صنف ليظهر التقرير.</p>}
    </main>
  );
}
