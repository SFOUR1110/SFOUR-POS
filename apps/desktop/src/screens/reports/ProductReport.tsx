import { useEffect, useState } from 'react';
import {
  getCategoryReport,
  getProductReport,
  listCategories,
  listCounters,
  type CategorySalesRow,
  type ProductSalesRow,
  type Category,
  type Counter,
} from '../../api/endpoints';
import ExportButton from '../../components/ExportButton';
import { ListPager, usePagedList } from '../../components/ListPager';

type Tab = 'category' | 'product';

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function todayStr() { return new Date().toISOString().slice(0, 10); }
function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export default function ProductReport() {
  const [tab, setTab] = useState<Tab>('category');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayStr());
  const [counterId, setCounterId] = useState<number | ''>('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [counters, setCounters] = useState<Counter[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [catRows, setCatRows] = useState<CategorySalesRow[]>([]);
  const [prodRows, setProdRows] = useState<ProductSalesRow[]>([]);
  const [sortBy, setSortBy] = useState<'revenue' | 'qty'>('revenue');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([listCounters(), listCategories()])
      .then(([c, cat]) => { setCounters(c); setCategories(cat); })
      .catch(() => undefined);
  }, []);

  async function load() {
    setLoading(true); setError('');
    try {
      const cid = counterId ? Number(counterId) : undefined;
      const params = { from, to, counterId: cid };

      if (tab === 'category') {
        setCatRows(await getCategoryReport(params));
      } else {
        setProdRows(await getProductReport({
          ...params,
          category: categoryFilter || undefined,
        }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false); }
  }

  useEffect(() => { void load(); }, [tab]);

  const sortedProd = [...prodRows].sort((a, b) =>
    sortBy === 'revenue' ? b.revenue - a.revenue : b.qtyTotal - a.qtyTotal
  );

  const totalRevenue = catRows.reduce((s, r) => s + r.revenue, 0);
  const cats = usePagedList(catRows, `${tab}|${from}|${to}|${counterId}`);
  const prods = usePagedList(sortedProd, `${tab}|${sortBy}|${from}|${to}|${counterId}|${categoryFilter}`);

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Product Sales Report</h2>
        <div className="toolbar">
          <ExportButton from={from} to={to} counterId={counterId ? Number(counterId) : undefined} />
          <button className="btn btn-sm btn-secondary" onClick={load} disabled={loading}>
            {loading ? 'Loading…' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {/* ── Filters ──────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16, alignItems: 'flex-end' }}>
        <div>
          <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>View</div>
          <div style={{ display: 'flex' }}>
            {(['category', 'product'] as Tab[]).map((t) => (
              <button
                key={t}
                className={`btn btn-sm ${tab === t ? '' : 'btn-secondary'}`}
                style={{ borderRadius: t === 'category' ? '8px 0 0 8px' : '0 8px 8px 0', width: 100 }}
                onClick={() => setTab(t)}
              >
                {t === 'category' ? 'By Category' : 'By Product'}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>From</div>
          <input type="date" className="input-sm" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>To</div>
          <input type="date" className="input-sm" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Counter</div>
          <select className="input-sm" value={counterId}
            onChange={(e) => setCounterId(e.target.value ? Number(e.target.value) : '')}>
            <option value="">All counters</option>
            {counters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {tab === 'product' && (
          <div>
            <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Category</div>
            <select className="input-sm" value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>
        )}
        <button className="btn btn-sm" onClick={load} disabled={loading} style={{ marginTop: 18 }}>
          Apply
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      {/* ── Category view ─────────────────────────────────── */}
      {tab === 'category' && (
        <>
          {totalRevenue > 0 && (
            <div className="muted" style={{ marginBottom: 10, fontSize: 13 }}>
              Total: {fmt(totalRevenue)}
            </div>
          )}
          <div className="list-scroll">
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th className="text-right">Qty sold</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">% of total</th>
                <th>Share</th>
              </tr>
            </thead>
            <tbody>
              {cats.pageItems.map((r) => (
                <tr key={r.category}>
                  <td>{r.category}</td>
                  <td className="text-right">{r.qtyTotal}</td>
                  <td className="text-right">{fmt(r.revenue)}</td>
                  <td className="text-right">{r.pct}%</td>
                  <td style={{ width: 120 }}>
                    <div style={{
                      height: 8, borderRadius: 4,
                      background: 'var(--surface-2)',
                      overflow: 'hidden',
                    }}>
                      <div style={{
                        height: '100%', width: `${r.pct}%`,
                        background: 'var(--accent)',
                        borderRadius: 4,
                      }} />
                    </div>
                  </td>
                </tr>
              ))}
              {cats.total === 0 && !loading && (
                <tr><td colSpan={5} className="muted">No data for this period.</td></tr>
              )}
            </tbody>
          </table>
          </div>
          <ListPager page={cats.page} pageCount={cats.pageCount} total={cats.total} from={cats.from} to={cats.to} onPage={cats.setPage} pageSize={cats.pageSize} onPageSize={cats.setPageSize} />
        </>
      )}

      {/* ── Product view ──────────────────────────────────── */}
      {tab === 'product' && (
        <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
            <span className="muted" style={{ fontSize: 13 }}>Sort by:</span>
            {(['revenue', 'qty'] as const).map((s) => (
              <button
                key={s}
                className={`pill ${sortBy === s ? 'pill-in' : ''}`}
                style={{ cursor: 'pointer' }}
                onClick={() => setSortBy(s)}
              >
                {s === 'revenue' ? 'Revenue' : 'Quantity'}
              </button>
            ))}
            <span className="muted">{prodRows.length} products</span>
          </div>
          <div className="list-scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Product</th>
                <th>Category</th>
                <th className="text-right">Qty sold</th>
                <th>Unit</th>
                <th className="text-right">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {prods.pageItems.map((r, i) => (
                <tr key={r.productId}>
                  <td className="muted">{prods.from + i}</td>
                  <td>{r.productName}</td>
                  <td className="muted">{r.category}</td>
                  <td className="text-right">{r.qtyTotal}</td>
                  <td className="muted">{r.unit}</td>
                  <td className="text-right">{fmt(r.revenue)}</td>
                </tr>
              ))}
              {prods.total === 0 && !loading && (
                <tr><td colSpan={6} className="muted">No data for this period.</td></tr>
              )}
            </tbody>
          </table>
          </div>
          <ListPager page={prods.page} pageCount={prods.pageCount} total={prods.total} from={prods.from} to={prods.to} onPage={prods.setPage} pageSize={prods.pageSize} onPageSize={prods.setPageSize} />
        </>
      )}
    </div>
  );
}
