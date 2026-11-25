import { useState, useEffect, useRef } from 'react';
import {
  getProfitReport,
  listCounters,
  type ProfitReport,
  type Counter,
} from '../../api/endpoints';
import ExportButton from '../../components/ExportButton';
import { ListPager, usePagedList } from '../../components/ListPager';

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function pct(n: number) { return n.toFixed(1) + '%'; }

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}
function todayStr() { return new Date().toISOString().slice(0, 10); }

/** Build a simple HTML string of the profit report for PDF export */
function buildProfitHtml(data: ProfitReport, from: string, to: string): string {
  const rows = data.products.map((p, i) => `
    <tr>
      <td>${i + 1}</td><td>${p.productName}</td><td>${p.category}</td>
      <td style="text-align:right">${p.qtySold}${p.unit}</td>
      <td style="text-align:right">₹${p.avgCostPrice}</td>
      <td style="text-align:right">₹${p.avgSellPrice}</td>
      <td style="text-align:right">₹${p.cogs}</td>
      <td style="text-align:right">₹${p.revenue}</td>
      <td style="text-align:right">₹${p.grossProfit}</td>
      <td style="text-align:right">${p.margin}%</td>
    </tr>`).join('');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<style>
  body{font-family:Arial,sans-serif;font-size:11px;margin:15mm}
  h2{font-size:16px;margin-bottom:4px}
  table{width:100%;border-collapse:collapse;margin-top:12px}
  th{border-bottom:2px solid #333;padding:5px 4px;font-size:10px;text-align:left}
  td{border-bottom:1px solid #ddd;padding:4px}
  .sum{background:#f5f5f5;font-weight:bold}
</style></head><body>
<h2>Profit Report</h2>
<p>Period: ${from} to ${to}</p>
<table>
  <tr class="sum">
    <td colspan="8">Revenue</td><td>₹${data.revenue}</td><td></td>
  </tr>
  <tr class="sum">
    <td colspan="8">COGS</td><td>₹${data.cogs}</td><td></td>
  </tr>
  <tr class="sum">
    <td colspan="8">Gross Profit</td><td>₹${data.grossProfit}</td><td>${data.grossMargin}%</td>
  </tr>
  <tr class="sum">
    <td colspan="8">Wastage</td><td>₹${data.wastageValue}</td><td></td>
  </tr>
  <tr class="sum">
    <td colspan="8">Net Profit</td><td>₹${data.netProfit}</td><td></td>
  </tr>
</table>
<table>
  <thead><tr>
    <th>#</th><th>Product</th><th>Category</th><th>Qty Sold</th>
    <th>Avg Cost</th><th>Avg Sell</th><th>COGS</th><th>Revenue</th><th>Gross Profit</th><th>Margin</th>
  </tr></thead>
  <tbody>${rows}</tbody>
</table>
</body></html>`;
}

export default function ProfitReportScreen() {
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayStr());
  const [counterId, setCounterId] = useState<number | ''>('');
  const [counters, setCounters] = useState<Counter[]>([]);
  const [data, setData] = useState<ProfitReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void listCounters().then(setCounters).catch(() => undefined);
  }, []);

  async function load() {
    setLoading(true); setError('');
    try {
      setData(await getProfitReport({
        from, to,
        counterId: counterId ? Number(counterId) : undefined,
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  const pdfHtml = data ? buildProfitHtml(data, from, to) : undefined;
  const products = usePagedList(data?.products ?? [], `${from}|${to}|${counterId}`);

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Profit Report</h2>
        <div className="toolbar">
          <ExportButton from={from} to={to}
            counterId={counterId ? Number(counterId) : undefined}
            pdfHtml={pdfHtml}
            pdfFilename={`profit-${from}.pdf`}
          />
          <button className="btn btn-sm btn-secondary" onClick={load} disabled={loading}>
            {loading ? 'Loading…' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20, alignItems: 'flex-end' }}>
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
        <button className="btn btn-sm" onClick={load} disabled={loading} style={{ marginTop: 18 }}>
          Apply
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      {data && (
        <>
          {/* Summary KPI cards */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
            {[
              { label: 'Revenue', value: fmt(data.revenue), accent: false },
              { label: 'COGS', value: fmt(data.cogs), accent: false },
              { label: 'Gross Profit', value: fmt(data.grossProfit), accent: true },
              { label: 'Gross Margin', value: pct(data.grossMargin), accent: true },
              { label: 'Wastage', value: fmt(data.wastageValue), accent: false },
              { label: 'Net Profit', value: fmt(data.netProfit), accent: true },
              { label: 'Purchase Total', value: fmt(data.purchaseTotal), accent: false },
              { label: 'Sales Count', value: String(data.salesCount), accent: false },
              { label: 'Cancelled', value: `${data.cancelledCount} (${fmt(data.cancelledValue)})`, accent: false },
            ].map(({ label, value, accent }) => (
              <div key={label} style={{
                background: 'var(--surface)',
                border: `1px solid ${accent ? 'rgba(46,160,67,0.5)' : 'var(--border)'}`,
                borderRadius: 'var(--radius)',
                padding: '12px 16px', minWidth: 130,
              }}>
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{label}</div>
                <div style={{ fontSize: 17, fontWeight: 700, color: accent ? 'var(--accent)' : 'var(--text)' }}>
                  {value}
                </div>
              </div>
            ))}
          </div>

          {/* Profit identity check */}
          <div style={{
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius)', padding: '12px 16px', marginBottom: 20,
            fontSize: 13,
          }}>
            <span style={{ fontWeight: 600 }}>Identity check: </span>
            <span className="muted">Revenue − COGS = Gross Profit → </span>
            <span style={{ fontWeight: 700 }}>
              {fmt(data.revenue)} − {fmt(data.cogs)} = {fmt(Math.round((data.revenue - data.cogs) * 100) / 100)}
            </span>
            <span className={`pill pill-in`} style={{ marginLeft: 10 }}>
              {Math.abs(data.grossProfit - Math.round((data.revenue - data.cogs) * 100) / 100) < 0.02
                ? '✓ Verified' : '✗ Rounding diff'}
            </span>
          </div>

          {/* Per-product table */}
          <div className="list-scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Product</th>
                <th>Category</th>
                <th className="text-right">Qty Sold</th>
                <th className="text-right">Avg Cost</th>
                <th className="text-right">Avg Sell</th>
                <th className="text-right">COGS</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">Gross Profit</th>
                <th className="text-right">Margin</th>
              </tr>
            </thead>
            <tbody>
              {products.pageItems.map((p, i) => (
                <tr key={p.productId}>
                  <td className="muted">{products.from + i}</td>
                  <td>{p.productName}</td>
                  <td className="muted">{p.category}</td>
                  <td className="text-right">{p.qtySold}{p.unit}</td>
                  <td className="text-right muted">{fmt(p.avgCostPrice)}</td>
                  <td className="text-right muted">{fmt(p.avgSellPrice)}</td>
                  <td className="text-right muted">{fmt(p.cogs)}</td>
                  <td className="text-right">{fmt(p.revenue)}</td>
                  <td className="text-right" style={{ color: p.grossProfit >= 0 ? 'var(--accent)' : 'var(--danger)', fontWeight: 600 }}>
                    {fmt(p.grossProfit)}
                  </td>
                  <td className="text-right">{pct(p.margin)}</td>
                </tr>
              ))}
              {products.total === 0 && (
                <tr><td colSpan={10} className="muted">No sales data for this period.</td></tr>
              )}
            </tbody>
          </table>
          </div>
          <ListPager page={products.page} pageCount={products.pageCount} total={products.total} from={products.from} to={products.to} onPage={products.setPage} pageSize={products.pageSize} onPageSize={products.setPageSize} />
        </>
      )}
    </div>
  );
}
