import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  listPurchases, listSuppliers,
  type PurchaseRecord, type Supplier,
} from '../api/endpoints';
import { ListPager, usePagedList } from '../components/ListPager';

function money(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayBounds(date: string) {
  return {
    from: new Date(`${date}T00:00:00`).toISOString(),
    to: new Date(`${date}T23:59:59.999`).toISOString(),
  };
}

function sellValue(p: PurchaseRecord) {
  return p.items.reduce((sum, it) => {
    const price = it.sellingPrice > 0 ? it.sellingPrice : it.product?.price ?? 0;
    return sum + price * it.qty;
  }, 0);
}

function payable(p: PurchaseRecord) {
  return p.invoiceTotal > 0 ? p.invoiceTotal : p.total;
}

export default function Purchases() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<PurchaseRecord[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [invoice, setInvoice] = useState('');
  const [supplierId, setSupplierId] = useState<number | ''>('');
  const [date, setDate] = useState(todayStr());
  const [applied, setApplied] = useState(todayStr());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load(nextDate = date, nextSupplier = supplierId, nextInvoice = invoice) {
    setLoading(true);
    setError('');
    setApplied(nextDate);
    try {
      const bounds = nextDate ? dayBounds(nextDate) : {};
      setRows(await listPurchases({
        ...bounds,
        supplierId: nextSupplier ? Number(nextSupplier) : undefined,
        invoice: nextInvoice.trim() || undefined,
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void listSuppliers().then(setSuppliers).catch(() => undefined);
    void load(todayStr(), '', '');
  }, []);

  const paged = usePagedList(rows, `${applied}|${supplierId}|${invoice}|${rows.length}`);
  const qty = rows.reduce((sum, p) => sum + p.items.reduce((s, it) => s + it.qty, 0), 0);
  const purchaseValue = rows.reduce((sum, p) => sum + p.total, 0);
  const gst = rows.reduce((sum, p) => sum + (p.gstAmount || 0), 0);
  const invoiceValue = rows.reduce((sum, p) => sum + payable(p), 0);
  const selling = rows.reduce((sum, p) => sum + sellValue(p), 0);

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Purchases</h2>
        <button className="btn btn-sm" onClick={() => navigate('/purchase/new')}>+ Create</button>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <input
          className="input-sm"
          placeholder="Invoice no"
          value={invoice}
          onChange={(e) => setInvoice(e.target.value)}
          style={{ width: 140 }}
        />
        <select
          className="input-sm"
          value={supplierId}
          onChange={(e) => setSupplierId(e.target.value ? Number(e.target.value) : '')}
        >
          <option value="">All suppliers</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input className="input-sm" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="btn btn-sm btn-secondary" onClick={() => void load()}>Filter</button>
        <button className="btn btn-sm btn-secondary" onClick={() => { setDate(''); setInvoice(''); setSupplierId(''); void load('', '', ''); }}>
          All invoices
        </button>
      </div>

      <div style={{
        display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 16,
        background: 'var(--surface)', border: '1px solid var(--border)',
        borderRadius: 'var(--radius)', padding: '12px 16px',
      }}>
        <Summary label={applied ? `Stock received on ${applied}` : 'Invoices shown'} value={String(rows.length)} />
        <Summary label="Quantity in" value={String(qty)} />
        <Summary label="Purchase value" value={money(purchaseValue)} />
        <Summary label="GST" value={money(gst)} />
        <Summary label="Invoice total" value={money(invoiceValue)} />
        <Summary label="Selling value" value={money(selling)} />
      </div>

      {error && <div className="error">{error}</div>}
      <div className="list-scroll">
      {loading ? <p className="muted">Loading…</p> : (
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Invoice</th>
              <th>Supplier</th>
              <th className="text-right">Items</th>
              <th className="text-right">Qty</th>
              <th className="text-right">Purchase</th>
              <th className="text-right">GST</th>
              <th className="text-right">Invoice total</th>
              <th className="text-right">Selling value</th>
            </tr>
          </thead>
          <tbody>
            {paged.pageItems.map((p) => (
              <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/purchase/${p.id}`)}>
                <td className="muted">{new Date(p.createdAt).toLocaleString()}</td>
                <td>{p.invoiceNo || '—'}</td>
                <td>{p.supplier?.name}</td>
                <td className="text-right">{p.items.length}</td>
                <td className="text-right">{p.items.reduce((s, it) => s + it.qty, 0)}</td>
                <td className="text-right">{money(p.total)}</td>
                <td className="text-right">{money(p.gstAmount || 0)}</td>
                <td className="text-right">{money(payable(p))}</td>
                <td className="text-right">{money(sellValue(p))}</td>
              </tr>
            ))}
            {paged.total === 0 && (
              <tr><td colSpan={9} className="muted">No invoices for this filter.</td></tr>
            )}
          </tbody>
        </table>
      )}
      </div>
      {!loading && (
        <ListPager
          page={paged.page}
          pageCount={paged.pageCount}
          total={paged.total}
          from={paged.from}
          to={paged.to}
          pageSize={paged.pageSize}
          onPage={paged.setPage}
          onPageSize={paged.setPageSize}
        />
      )}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{label}</div>
      <div style={{ fontWeight: 700 }}>{value}</div>
    </div>
  );
}
