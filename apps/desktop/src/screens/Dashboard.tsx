import { useEffect, useState, useCallback } from 'react';
import { getDashboardReport, verifyCounterTotals, type DashboardReport, type VerifyResult } from '../api/endpoints';
import { ListPager, usePagedList } from '../components/ListPager';

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
      padding: '16px 20px',
      minWidth: 140,
    }}>
      <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700 }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<DashboardReport | null>(null);
  const [verify, setVerify] = useState<VerifyResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const today = new Date().toISOString().slice(0, 10);
      const [d, v] = await Promise.all([
        getDashboardReport(today),
        verifyCounterTotals(),
      ]);
      setData(d);
      setVerify(v);
      setLastRefresh(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    // Auto-refresh every 60 seconds
    const interval = setInterval(() => void load(), 60_000);
    return () => clearInterval(interval);
  }, [load]);

  const top = usePagedList(data?.topProducts ?? [], data?.date);
  const low = usePagedList(data?.lowStock ?? [], data?.date);

  if (loading && !data) {
    return <div className="center-screen">Loading dashboard…</div>;
  }

  return (
    <div style={{ maxWidth: 900 }}>
      {/* ── Header ──────────────────────────────────────── */}
      <div className="page-head">
        <div>
          <h2>Dashboard</h2>
          <div className="muted" style={{ fontSize: 12 }}>
            Today — {data?.date} &nbsp;·&nbsp; Last updated {lastRefresh}
          </div>
        </div>
        <button className="btn btn-sm btn-secondary" onClick={load} disabled={loading}>
          {loading ? 'Loading…' : '↻ Refresh'}
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      {data && (
        <>
          {/* ── Top KPIs ──────────────────────────────────── */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
            <KpiCard label="Today's Sales" value={fmt(data.totalSales)} sub={`${data.billCount} bills`} />
            <KpiCard label="Avg Bill" value={fmt(data.avgBill)} />
            <KpiCard label="Cash" value={fmt(data.payments.CASH)} />
            <KpiCard label="UPI" value={fmt(data.payments.UPI)} />
            <KpiCard label="Credit" value={fmt(data.payments.CREDIT)} />
          </div>

          {/* ── Counter breakdown ─────────────────────────── */}
          {data.counters.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, color: 'var(--text-dim)' }}>
                COUNTER BREAKDOWN
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {data.counters.map((c) => (
                  <div key={c.counterId} style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)',
                    padding: '12px 18px',
                    minWidth: 160,
                  }}>
                    <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 2 }}>
                      {c.counterName}
                    </div>
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{fmt(c.total)}</div>
                    <div className="muted">{c.billCount} bills</div>
                    {/* Verification badge */}
                    {verify && (() => {
                      const vc = verify.counters.find((x) => x.counterId === c.counterId);
                      return vc ? (
                        <span
                          className={`pill ${vc.match ? 'pill-in' : 'pill-low'}`}
                          style={{ marginTop: 6, display: 'inline-block' }}
                          title={vc.match ? 'Sum of all bills matches counter total' : `Mismatch: sum ${vc.sumOfBills} vs report ${vc.reportTotal}`}
                        >
                          {vc.match ? '✓ Verified' : '✗ Mismatch'}
                        </span>
                      ) : null;
                    })()}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Bottom split: top products + low stock ─────── */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

            {/* Top products */}
            <div className="list-card" style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: '16px',
            }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: 'var(--text-dim)' }}>
                TOP PRODUCTS TODAY
              </div>
              {data.topProducts.length === 0 ? (
                <p className="muted">No sales today.</p>
              ) : (
                <div className="list-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Product</th>
                      <th className="text-right">Qty</th>
                      <th className="text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {top.pageItems.map((p, i) => (
                      <tr key={p.productId}>
                        <td className="muted">{top.from + i}</td>
                        <td>{p.name}</td>
                        <td className="text-right">{p.qtyTotal}</td>
                        <td className="text-right">{fmt(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
              <ListPager page={top.page} pageCount={top.pageCount} total={top.total} from={top.from} to={top.to} onPage={top.setPage} pageSize={top.pageSize} onPageSize={top.setPageSize} />
            </div>

            {/* Low stock */}
            <div className="list-card" style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: '16px',
            }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, color: 'var(--text-dim)' }}>
                LOW STOCK ALERTS
              </div>
              {data.lowStock.length === 0 ? (
                <p className="muted" style={{ color: 'var(--accent)' }}>✓ All stock levels OK</p>
              ) : (
                <div className="list-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th className="text-right">Stock</th>
                      <th className="text-right">Threshold</th>
                    </tr>
                  </thead>
                  <tbody>
                    {low.pageItems.map((p) => (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        <td className="text-right">
                          <span className={`pill ${p.stockQty === 0 ? 'pill-low' : 'pill-low'}`}>
                            {p.stockQty}{p.unit}
                          </span>
                        </td>
                        <td className="text-right muted">{p.lowStockAt}{p.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
              <ListPager page={low.page} pageCount={low.pageCount} total={low.total} from={low.from} to={low.to} onPage={low.setPage} pageSize={low.pageSize} onPageSize={low.setPageSize} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
