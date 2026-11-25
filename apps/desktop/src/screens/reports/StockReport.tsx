import { useEffect, useState } from 'react';
import { getStockReportData, type StockReportData } from '../../api/endpoints';
import { ListPager, usePagedList } from '../../components/ListPager';

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function StockReport() {
  const [data, setData] = useState<StockReportData | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'LOW' | 'OUT'>('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true); setError('');
    try {
      setData(await getStockReportData());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const rows = (data?.rows ?? []).filter((r) => {
    if (filter === 'LOW' && r.status !== 'LOW') return false;
    if (filter === 'OUT' && r.status !== 'OUT') return false;
    if (search && !r.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const totalShown = rows.reduce((s, r) => s + r.stockValue, 0);
  const paged = usePagedList(rows, `${filter}|${search}`);

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Stock Report</h2>
        <button className="btn btn-sm btn-secondary" onClick={load} disabled={loading}>
          {loading ? 'Loading…' : '↻ Refresh'}
        </button>
      </div>

      {/* ── Summary cards ────────────────────────────────── */}
      {data && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
          {[
            { label: 'Total Stock Value', value: fmt(data.totalValue) },
            { label: 'Products', value: String(data.rows.length) },
            { label: 'Low Stock', value: String(data.lowCount), warn: data.lowCount > 0 },
            { label: 'Out of Stock', value: String(data.outCount), warn: data.outCount > 0 },
          ].map(({ label, value, warn }) => (
            <div key={label} style={{
              background: 'var(--surface)',
              border: `1px solid ${warn ? 'rgba(209,36,47,0.4)' : 'var(--border)'}`,
              borderRadius: 'var(--radius)',
              padding: '12px 16px', minWidth: 140,
            }}>
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{label}</div>
              <div style={{ fontSize: 20, fontWeight: 700, color: warn ? 'var(--danger)' : 'var(--text)' }}>
                {value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Filters ──────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          className="input-sm"
          placeholder="Search product…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: 200 }}
        />
        {(['ALL', 'LOW', 'OUT'] as const).map((f) => (
          <button
            key={f}
            className={`pill ${filter === f ? 'pill-in' : ''}`}
            style={{ cursor: 'pointer' }}
            onClick={() => setFilter(f)}
          >
            {f === 'ALL' ? 'All' : f === 'LOW' ? '⚠ Low stock' : '✗ Out of stock'}
          </button>
        ))}
        {filter !== 'ALL' || search ? (
          <span className="muted">{rows.length} shown · {fmt(totalShown)}</span>
        ) : null}
      </div>

      {error && <div className="error">{error}</div>}

      <div className="list-scroll">
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Category</th>
            <th className="text-right">Stock</th>
            <th>Unit</th>
            <th className="text-right">Threshold</th>
            <th>Status</th>
            <th className="text-right">Price</th>
            <th className="text-right">Stock Value</th>
            <th>Last Movement</th>
          </tr>
        </thead>
        <tbody>
          {paged.pageItems.map((r) => (
            <tr key={r.productId}>
              <td>{r.name}</td>
              <td className="muted">{r.category}</td>
              <td className="text-right" style={{ fontWeight: 600 }}>{r.stockQty}</td>
              <td className="muted">{r.unit}</td>
              <td className="text-right muted">{r.lowStockAt}</td>
              <td>
                <span className={`pill ${
                  r.status === 'OUT' ? 'pill-low' :
                  r.status === 'LOW' ? 'pill-low' : 'pill-in'
                }`}>
                  {r.status === 'OUT' ? '✗ Out' : r.status === 'LOW' ? '⚠ Low' : '✓ OK'}
                </span>
              </td>
              <td className="text-right muted">{fmt(r.price)}</td>
              <td className="text-right">{fmt(r.stockValue)}</td>
              <td className="muted" style={{ fontSize: 12 }}>
                {r.lastMovement
                  ? new Date(r.lastMovement).toLocaleDateString()
                  : '—'}
              </td>
            </tr>
          ))}
          {paged.total === 0 && !loading && (
            <tr><td colSpan={9} className="muted">No products match.</td></tr>
          )}
        </tbody>
      </table>
      </div>
      <ListPager page={paged.page} pageCount={paged.pageCount} total={paged.total} from={paged.from} to={paged.to} onPage={paged.setPage} pageSize={paged.pageSize} onPageSize={paged.setPageSize} />
    </div>
  );
}
