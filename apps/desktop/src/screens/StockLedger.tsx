import { useEffect, useState } from 'react';
import { getStockLedger, type StockLedgerRow } from '../api/endpoints';
import { ListPager, usePagedList } from '../components/ListPager';

const TYPES = ['', 'PURCHASE', 'SALE', 'WASTAGE', 'ADJUSTMENT', 'MILK_COLLECTION'];

export default function StockLedger() {
  const [rows, setRows] = useState<StockLedgerRow[]>([]);
  const [type, setType] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError('');
    try {
      setRows(await getStockLedger(type ? { type } : undefined));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const paged = usePagedList(rows, type);

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Stock Ledger</h2>
        <div className="toolbar">
          <select
            className="input-sm"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t === '' ? 'All types' : t}
              </option>
            ))}
          </select>
          <button className="btn btn-sm btn-secondary" onClick={load}>
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      <div className="list-scroll">
      {loading ? (
        <p className="muted">Loading…</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Product</th>
              <th>Type</th>
              <th className="text-right">Change</th>
              <th className="text-right">Balance</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {paged.pageItems.map((r) => (
              <tr key={r.id}>
                <td className="muted">
                  {new Date(r.createdAt).toLocaleString()}
                </td>
                <td>{r.product?.name}</td>
                <td>
                  <span className="pill">{r.type}</span>
                </td>
                <td className="text-right">
                  <span className={r.qtyChange >= 0 ? 'pill pill-in' : 'pill pill-out'}>
                    {r.qtyChange >= 0 ? '+' : ''}
                    {r.qtyChange}
                  </span>
                </td>
                <td className="text-right">{r.balanceAfter}</td>
                <td className="muted">{r.note ?? '—'}</td>
              </tr>
            ))}
            {paged.total === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  No stock movements yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      </div>
      {!loading && (
        <ListPager page={paged.page} pageCount={paged.pageCount} total={paged.total} from={paged.from} to={paged.to} onPage={paged.setPage} pageSize={paged.pageSize} onPageSize={paged.setPageSize} />
      )}
    </div>
  );
}
