import { useEffect, useState } from 'react';
import {
  getSummaryReport,
  getDailyReport,
  getMonthlyReport,
  verifyCounterTotals,
  listCounters,
  type SummaryReport,
  type DailyRow,
  type MonthlyRow,
  type VerifyResult,
  type Counter,
} from '../../api/endpoints';
import ExportButton from '../../components/ExportButton';
import { ListPager, usePagedList } from '../../components/ListPager';

type View = 'daily' | 'monthly';

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export default function SalesReport() {
  const [view, setView] = useState<View>('daily');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayStr());
  const [year, setYear] = useState(new Date().getFullYear());
  const [counterId, setCounterId] = useState<number | ''>('');
  const [counters, setCounters] = useState<Counter[]>([]);
  const [summary, setSummary] = useState<SummaryReport | null>(null);
  const [dailyRows, setDailyRows] = useState<DailyRow[]>([]);
  const [monthlyRows, setMonthlyRows] = useState<MonthlyRow[]>([]);
  const [verify, setVerify] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void listCounters().then(setCounters).catch(() => undefined);
  }, []);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const cid = counterId ? Number(counterId) : undefined;
      const params = { from, to, counterId: cid };

      const [s, v] = await Promise.all([
        getSummaryReport(params),
        verifyCounterTotals({ from, to }),
      ]);
      setSummary(s);
      setVerify(v);

      if (view === 'daily') {
        setDailyRows(await getDailyReport(params));
      } else {
        setMonthlyRows(await getMonthlyReport({ year, counterId: cid }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []); // initial load

  const daily = usePagedList(dailyRows, `${from}|${to}|${counterId}`);
  const monthly = usePagedList(monthlyRows, `${year}|${counterId}`);

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Sales Report</h2>
        <div className="toolbar">
          <ExportButton from={from} to={to} counterId={counterId ? Number(counterId) : undefined} />
          <button className="btn btn-sm btn-secondary" onClick={load} disabled={loading}>
            {loading ? 'Loading…' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {/* ── Filters ──────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20, alignItems: 'flex-end' }}>
        <div>
          <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>View</div>
          <div style={{ display: 'flex', gap: 0 }}>
            {(['daily', 'monthly'] as View[]).map((v) => (
              <button
                key={v}
                className={`btn btn-sm ${view === v ? '' : 'btn-secondary'}`}
                style={{ borderRadius: v === 'daily' ? '8px 0 0 8px' : '0 8px 8px 0', width: 90 }}
                onClick={() => setView(v)}
              >
                {v === 'daily' ? 'Daily' : 'Monthly'}
              </button>
            ))}
          </div>
        </div>

        {view === 'daily' ? (
          <>
            <div>
              <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>From</div>
              <input
                type="date" className="input-sm"
                value={from} onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div>
              <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>To</div>
              <input
                type="date" className="input-sm"
                value={to} onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </>
        ) : (
          <div>
            <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Year</div>
            <input
              type="number" className="input-sm" style={{ width: 100 }}
              value={year} onChange={(e) => setYear(Number(e.target.value))}
            />
          </div>
        )}

        <div>
          <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Counter</div>
          <select
            className="input-sm"
            value={counterId}
            onChange={(e) => setCounterId(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">All counters</option>
            {counters.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <button className="btn btn-sm" onClick={load} disabled={loading} style={{ marginTop: 18 }}>
          Apply
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      {/* ── Summary cards ─────────────────────────────────── */}
      {summary && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
          {[
            { label: 'Total Sales', value: fmt(summary.totalSales) },
            { label: 'Bills', value: String(summary.billCount) },
            { label: 'Avg Bill', value: fmt(summary.avgBill) },
            { label: 'Cancelled', value: String(summary.cancelledCount) },
            { label: 'Cash', value: fmt(summary.payments.CASH) },
            { label: 'UPI', value: fmt(summary.payments.UPI) },
            { label: 'Credit', value: fmt(summary.payments.CREDIT) },
          ].map(({ label, value }) => (
            <div key={label} style={{
              background: 'var(--surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius)', padding: '12px 16px', minWidth: 110,
            }}>
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{label}</div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{value}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Counter breakdown + verification ──────────────── */}
      {summary && summary.counters.length > 0 && (
        <div style={{
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius)', padding: '16px', marginBottom: 20,
        }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
            Counter Breakdown
            {verify && (
              <span
                className={`pill ${verify.allMatch ? 'pill-in' : 'pill-low'}`}
                style={{ marginLeft: 10 }}
              >
                {verify.allMatch ? '✓ All counters verified' : '✗ Mismatch detected'}
              </span>
            )}
          </div>
          <table>
            <thead>
              <tr>
                <th>Counter</th>
                <th className="text-right">Bills</th>
                <th className="text-right">Total</th>
                <th>Verification</th>
              </tr>
            </thead>
            <tbody>
              {summary.counters.map((c) => {
                const vc = verify?.counters.find((x) => x.counterId === c.counterId);
                return (
                  <tr key={c.counterId}>
                    <td>{c.counterName}</td>
                    <td className="text-right">{c.billCount}</td>
                    <td className="text-right">{fmt(c.total)}</td>
                    <td>
                      {vc ? (
                        <span
                          className={`pill ${vc.match ? 'pill-in' : 'pill-low'}`}
                          title={vc.match
                            ? `Sum of ${vc.billCount} bills = ${vc.sumOfBills}`
                            : `Sum of bills (${vc.sumOfBills}) ≠ report total (${vc.reportTotal})`
                          }
                        >
                          {vc.match ? `✓ ${fmt(vc.sumOfBills)}` : `✗ ${fmt(vc.sumOfBills)} vs ${fmt(vc.reportTotal)}`}
                        </span>
                      ) : '—'}
                    </td>
                  </tr>
                );
              })}
              {/* Combined row */}
              <tr style={{ fontWeight: 700 }}>
                <td>Combined</td>
                <td className="text-right">{summary.billCount}</td>
                <td className="text-right">{fmt(summary.totalSales)}</td>
                <td>
                  {verify && (
                    <span className={`pill ${verify.allMatch ? 'pill-in' : 'pill-low'}`}>
                      {verify.allMatch ? '✓ Verified' : '✗ Check above'}
                    </span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* ── Daily / Monthly table ─────────────────────────── */}
      {view === 'daily' && dailyRows.length > 0 && (
        <>
        <div className="list-scroll">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th className="text-right">Bills</th>
              <th className="text-right">Total</th>
              <th className="text-right">Cash</th>
              <th className="text-right">UPI</th>
              <th className="text-right">Credit</th>
            </tr>
          </thead>
          <tbody>
            {daily.pageItems.map((r) => (
              <tr key={r.date}>
                <td>{r.date}</td>
                <td className="text-right">{r.billCount}</td>
                <td className="text-right">{fmt(r.total)}</td>
                <td className="text-right muted">{fmt(r.cash)}</td>
                <td className="text-right muted">{fmt(r.upi)}</td>
                <td className="text-right muted">{fmt(r.credit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <ListPager page={daily.page} pageCount={daily.pageCount} total={daily.total} from={daily.from} to={daily.to} onPage={daily.setPage} pageSize={daily.pageSize} onPageSize={daily.setPageSize} />
        </>
      )}

      {view === 'monthly' && monthlyRows.length > 0 && (
        <>
        <div className="list-scroll">
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th className="text-right">Bills</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {monthly.pageItems.map((r) => (
              <tr key={r.month}>
                <td>{r.month}</td>
                <td className="text-right">{r.billCount}</td>
                <td className="text-right">{fmt(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <ListPager page={monthly.page} pageCount={monthly.pageCount} total={monthly.total} from={monthly.from} to={monthly.to} onPage={monthly.setPage} pageSize={monthly.pageSize} onPageSize={monthly.setPageSize} />
        </>
      )}

      {!loading && (view === 'daily' ? dailyRows.length === 0 : monthlyRows.length === 0) && (
        <p className="muted" style={{ marginTop: 20 }}>No sales data for the selected range.</p>
      )}
    </div>
  );
}
