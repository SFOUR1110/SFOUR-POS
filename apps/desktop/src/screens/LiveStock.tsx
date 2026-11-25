import { useEffect, useState } from 'react';
import { getLiveStock, type LiveStockRow } from '../api/endpoints';
import { ListPager, usePagedList } from '../components/ListPager';

export default function LiveStock() {
  const [rows, setRows] = useState<LiveStockRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      setRows(await getLiveStock());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const paged = usePagedList(rows, rows.length);

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Live Stock</h2>
        <div className="toolbar">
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
              <th>Product</th>
              <th className="text-right">Stock</th>
              <th>Unit</th>
              <th className="text-right">Low at</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {paged.pageItems.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td>
                <td className="text-right">{r.stockQty}</td>
                <td>{r.unit}</td>
                <td className="text-right">{r.lowStockAt}</td>
                <td>
                  <span className={r.isLow ? 'pill pill-low' : 'pill pill-in'}>
                    {r.isLow ? 'Low' : 'OK'}
                  </span>
                </td>
              </tr>
            ))}
            {paged.total === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  No products yet.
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
