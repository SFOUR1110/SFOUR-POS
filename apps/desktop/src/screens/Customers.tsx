import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  listCustomers, createCustomer, updateCustomer,
  type Customer,
} from '../api/endpoints';
import { ListPager, usePagedList } from '../components/ListPager';

type Draft = { id?: number; name: string; phone: string; address: string };

const emptyDraft: Draft = { name: '', phone: '', address: '' };

function money(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function Customers() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  async function load(q = search) {
    const next = q.trim();
    setQuery(next);
    try {
      setRows(await listCustomers(next || undefined));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    }
  }

  useEffect(() => { void load(''); }, []);

  const paged = usePagedList(rows, query);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: editing.name.trim(),
        phone: editing.phone.trim() || undefined,
        address: editing.address.trim() || undefined,
      };
      const saved = editing.id
        ? await updateCustomer(editing.id, payload)
        : await createCustomer(payload);
      setEditing(null);
      if (editing.id) {
        setSuccess('Customer updated.');
        await load();
      } else {
        navigate(`/customers/${saved.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Customers</h2>
        <div className="toolbar">
          <Link to="/credit-ledger" className="btn btn-sm btn-secondary">Credit ledger</Link>
          <button className="btn btn-sm" onClick={() => { setEditing({ ...emptyDraft }); setError(''); }}>+ New customer</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <input
          className="input-sm"
          style={{ flex: 1 }}
          placeholder="Search name or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void load(); }}
        />
        <button className="btn btn-sm btn-secondary" onClick={() => void load()}>Search</button>
      </div>

      {error && <div className="error">{error}</div>}
      {success && <div className="success-note">{success}</div>}

      <div className="list-scroll">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Phone</th>
            <th>Address</th>
            <th className="text-right">Credit due</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {paged.pageItems.map((c) => (
            <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/customers/${c.id}`)}>
              <td>{c.name}</td>
              <td className="muted">{c.phone ?? '—'}</td>
              <td className="muted">{c.address ?? '—'}</td>
              <td className="text-right" style={{ color: c.balance > 0 ? 'var(--danger)' : undefined }}>
                {money(c.balance)}
              </td>
              <td>
                <button className="link-btn" onClick={(e) => { e.stopPropagation(); setEditing({ id: c.id, name: c.name, phone: c.phone ?? '', address: c.address ?? '' }); }}>
                  Edit
                </button>
              </td>
            </tr>
          ))}
          {paged.total === 0 && (
            <tr><td colSpan={5} className="muted">No customers yet.</td></tr>
          )}
        </tbody>
      </table>
      </div>
      <ListPager
        page={paged.page}
        pageCount={paged.pageCount}
        total={paged.total}
        from={paged.from}
        to={paged.to}
        onPage={paged.setPage} pageSize={paged.pageSize} onPageSize={paged.setPageSize}
      />

      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <h3>{editing.id ? 'Edit customer' : 'New customer'}</h3>
            <div className="field">
              <label>Name *</label>
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required />
            </div>
            <div className="field">
              <label>Phone</label>
              <input value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} placeholder="10-digit mobile" />
            </div>
            <div className="field">
              <label>Address</label>
              <input value={editing.address} onChange={(e) => setEditing({ ...editing, address: e.target.value })} />
            </div>
            <div className="modal-actions">
              <button className="btn btn-sm" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
