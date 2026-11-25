import { useEffect, useState } from 'react';
import {
  listSuppliers,
  createSupplier,
  updateSupplier,
  type Supplier,
} from '../../api/endpoints';
import { ListPager, usePagedList } from '../../components/ListPager';

type Draft = Partial<Supplier>;

export default function Suppliers() {
  const [rows, setRows] = useState<Supplier[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setRows(await listSuppliers());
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
        address: editing.address,
      };
      if (editing.id) await updateSupplier(editing.id, payload);
      else await createSupplier(payload);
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
        <h2>Suppliers</h2>
        <button className="btn btn-sm" onClick={() => setEditing({ name: '' })}>
          + New supplier
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="list-scroll">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Phone</th>
            <th>Address</th>
            <th className="text-right">Balance (payable)</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {paged.pageItems.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td className="muted">{s.phone ?? '—'}</td>
              <td className="muted">{s.address ?? '—'}</td>
              <td className="text-right">{s.balance.toFixed(2)}</td>
              <td>
                <button className="link-btn" onClick={() => setEditing({ ...s })}>
                  Edit
                </button>
              </td>
            </tr>
          ))}
          {paged.total === 0 && (
            <tr>
              <td colSpan={5} className="muted">
                No suppliers yet.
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
            <h3>{editing.id ? 'Edit supplier' : 'New supplier'}</h3>
            <div className="field">
              <label>Name</label>
              <input
                value={editing.name ?? ''}
                onChange={(e) => set('name', e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Phone</label>
              <input
                value={editing.phone ?? ''}
                onChange={(e) => set('phone', e.target.value)}
              />
            </div>
            <div className="field">
              <label>Address</label>
              <input
                value={editing.address ?? ''}
                onChange={(e) => set('address', e.target.value)}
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
