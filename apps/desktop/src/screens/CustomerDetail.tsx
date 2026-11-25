import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  getCustomer, updateCustomer, adjustCustomerBalance,
  type CustomerDetail,
} from '../api/endpoints';
import { ListPager, usePagedList } from '../components/ListPager';

type Draft = { name: string; phone: string; address: string };

function money(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function CustomerDetailPage() {
  const { id } = useParams();
  const customerId = Number(id);
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('Customer payment received');

  async function load() {
    if (!Number.isInteger(customerId) || customerId <= 0) {
      setCustomer(null);
      setError('Customer not found');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const detail = await getCustomer(customerId);
      setCustomer(detail);
      setPayAmount(detail.balance > 0 ? String(detail.balance) : '');
    } catch (e) {
      setCustomer(null);
      setError(e instanceof Error ? e.message : 'Failed to load customer');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [customerId]);

  const bills = usePagedList(customer?.bills ?? [], customer?.id);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !customer) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await updateCustomer(customer.id, {
        name: editing.name.trim(),
        phone: editing.phone.trim() || undefined,
        address: editing.address.trim() || undefined,
      });
      setEditing(null);
      setSuccess('Customer updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function receivePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!customer) return;
    const amount = parseFloat(payAmount);
    if (!amount || amount <= 0) {
      setError('Enter a valid amount');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await adjustCustomerBalance(customer.id, -amount, payNote.trim() || 'Customer payment received');
      setSuccess(`Payment of ${money(amount)} recorded for ${customer.name}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>{customer?.name ?? 'Customer'}</h2>
        <div className="toolbar">
          <Link to="/customers" className="btn btn-sm btn-secondary">← Back to customers</Link>
          {customer && (
            <button
              className="btn btn-sm"
              onClick={() => setEditing({
                name: customer.name,
                phone: customer.phone ?? '',
                address: customer.address ?? '',
              })}
            >
              Edit
            </button>
          )}
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {success && <div className="success-note">{success}</div>}
      {loading && <p className="muted">Loading customer…</p>}

      {customer && (
        <>
          <p className="muted" style={{ marginTop: 0 }}>
            {customer.phone ?? 'No phone'} · {customer.address ?? 'No address'} · Credit due {money(customer.balance)}
          </p>

          <form onSubmit={receivePayment} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginBottom: 16, flexWrap: 'wrap' }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Amount received</label>
              <input type="number" step="any" min="0" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </div>
            <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 180 }}>
              <label>Note</label>
              <input value={payNote} onChange={(e) => setPayNote(e.target.value)} />
            </div>
            <button className="btn btn-sm" type="submit" disabled={saving || customer.balance <= 0}>
              {saving ? 'Saving…' : 'Record payment'}
            </button>
          </form>

          <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>Recent bills</div>
          <div className="list-scroll">
          <table>
            <thead>
              <tr>
                <th>Bill</th>
                <th>Date</th>
                <th className="text-right">Total</th>
                <th>Payment</th>
              </tr>
            </thead>
            <tbody>
              {bills.pageItems.map((b) => (
                <tr key={b.id}>
                  <td>{b.billNo}</td>
                  <td className="muted">{new Date(b.createdAt).toLocaleString()}</td>
                  <td className="text-right">{money(b.total)}</td>
                  <td className="muted">{b.payments.map((p) => `${p.method} ${money(p.amount)}`).join(', ') || '—'}</td>
                </tr>
              ))}
              {bills.total === 0 && (
                <tr><td colSpan={4} className="muted">No bills for this customer yet.</td></tr>
              )}
            </tbody>
          </table>
          </div>
          <ListPager
            page={bills.page}
            pageCount={bills.pageCount}
            total={bills.total}
            from={bills.from}
            to={bills.to}
            onPage={bills.setPage} pageSize={bills.pageSize} onPageSize={bills.setPageSize}
          />
        </>
      )}

      {editing && customer && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <h3>Edit customer</h3>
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
