import { useEffect, useState } from 'react';
import {
  listFarmers,
  createFarmer,
  updateFarmer,
  type Farmer,
} from '../../api/endpoints';
import { ListPager, usePagedList } from '../../components/ListPager';

type Draft = Partial<Farmer>;

export default function Farmers() {
  const [rows, setRows] = useState<Farmer[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setRows(await listFarmers());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const paged = usePagedList(rows, rows.length);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError('');
    setSaving(true);
    try {
      const payload = {
        name: editing.name,
        phone: editing.phone,
        village: editing.village,
        ratePerLitre: Number(editing.ratePerLitre) || 0,
      };
      if (editing.id) await updateFarmer(editing.id, payload);
      else await createFarmer(payload);
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setEditing((d) => (d ? { ...d, [key]: value } : d));
  }

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Farmers</h2>
        <button
          className="btn btn-sm"
          onClick={() => setEditing({ name: '', ratePerLitre: 0 })}
        >
          + New farmer
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="list-scroll">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Village</th>
            <th>Phone</th>
            <th className="text-right">Rate / L</th>
            <th className="text-right">Balance (payable)</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {paged.pageItems.map((f) => (
            <tr key={f.id}>
              <td>{f.name}</td>
              <td className="muted">{f.village ?? '—'}</td>
              <td className="muted">{f.phone ?? '—'}</td>
              <td className="text-right">{f.ratePerLitre}</td>
              <td className="text-right">{f.balance.toFixed(2)}</td>
              <td>
                <button className="link-btn" onClick={() => setEditing({ ...f })}>
                  Edit
                </button>
              </td>
            </tr>
          ))}
          {paged.total === 0 && (
            <tr>
              <td colSpan={6} className="muted">
                No farmers yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      </div>
      <ListPager page={paged.page} pageCount={paged.pageCount} total={paged.total} from={paged.from} to={paged.to} onPage={paged.setPage} pageSize={paged.pageSize} onPageSize={paged.setPageSize} />

      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <h3>{editing.id ? 'Edit farmer' : 'New farmer'}</h3>
            <div className="field">
              <label>Name</label>
              <input
                value={editing.name ?? ''}
                onChange={(e) => set('name', e.target.value)}
                required
              />
            </div>
            <div className="row-2">
              <div className="field">
                <label>Village</label>
                <input
                  value={editing.village ?? ''}
                  onChange={(e) => set('village', e.target.value)}
                />
              </div>
              <div className="field">
                <label>Phone</label>
                <input
                  value={editing.phone ?? ''}
                  onChange={(e) => set('phone', e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label>Rate per litre</label>
              <input
                type="number"
                step="any"
                value={editing.ratePerLitre ?? 0}
                onChange={(e) => set('ratePerLitre', Number(e.target.value))}
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-sm" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
