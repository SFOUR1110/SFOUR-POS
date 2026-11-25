import { useEffect, useState } from 'react';
import {
  getCreditLedger,
  adjustCustomerBalance,
  type CreditCustomer,
} from '../api/endpoints';
import { ListPager, usePagedList } from '../components/ListPager';

function fmt(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function CreditLedger() {
  const [customers, setCustomers] = useState<CreditCustomer[]>([]);
  const [totalOutstanding, setTotalOutstanding] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [paying, setPaying] = useState<number | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payReason, setPayReason] = useState('Customer payment received');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true); setError('');
    try {
      const d = await getCreditLedger();
      setCustomers(d.customers);
      setTotalOutstanding(d.totalOutstanding);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  const paged = usePagedList(customers, customers.length);

  async function handlePayment(customerId: number) {
    const amount = parseFloat(payAmount);
    if (!amount || amount <= 0) { setError('Enter a valid amount'); return; }
    setSaving(true); setError(''); setSuccess('');
    try {
      // Negative adjustment = customer paying off credit
      await adjustCustomerBalance(customerId, -amount, payReason);
      setSuccess(`Payment of ${fmt(amount)} recorded.`);
      setPaying(null);
      setPayAmount('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment failed');
    } finally { setSaving(false); }
  }

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Credit Ledger</h2>
        <button className="btn btn-sm btn-secondary" onClick={load} disabled={loading}>
          {loading ? 'Loading…' : '↻ Refresh'}
        </button>
      </div>

      {/* Summary */}
      <div style={{
        background: 'var(--surface)', border: '1px solid rgba(209,36,47,0.4)',
        borderRadius: 'var(--radius)', padding: '14px 20px', marginBottom: 20,
        display: 'flex', gap: 32, alignItems: 'center',
      }}>
        <div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>Total Outstanding</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--danger)' }}>{fmt(totalOutstanding)}</div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>Customers with credit</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{customers.length}</div>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {success && <div className="success-note">{success}</div>}

      <div className="list-scroll">
      {loading ? <p className="muted">Loading…</p> : (
        <>
          {customers.length === 0 && (
            <p className="muted" style={{ color: 'var(--accent)' }}>✓ No outstanding credit balances.</p>
          )}

          {paged.pageItems.map((c) => (
            <div key={c.id} style={{
              background: 'var(--surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius)', marginBottom: 12, overflow: 'hidden',
            }}>
              {/* Customer row */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 16,
                padding: '12px 16px', cursor: 'pointer',
              }}
                onClick={() => setExpanded(expanded === c.id ? null : c.id)}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{c.name}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{c.phone ?? '—'}</div>
                </div>
                <div style={{ fontWeight: 700, color: 'var(--danger)', fontSize: 16 }}>
                  {fmt(c.balance)}
                </div>
                <button
                  className="btn btn-sm"
                  style={{ background: 'var(--accent)' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPaying(paying === c.id ? null : c.id);
                    setPayAmount(String(c.balance));
                  }}
                >
                  💰 Receive
                </button>
                <span className="muted" style={{ fontSize: 12 }}>
                  {expanded === c.id ? '▲' : '▼'}
                </span>
              </div>

              {/* Payment form */}
              {paying === c.id && (
                <div style={{
                  padding: '12px 16px', background: 'var(--surface-2)',
                  borderTop: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'flex-end',
                }}>
                  <div className="field" style={{ marginBottom: 0, flex: 1 }}>
                    <label>Amount received</label>
                    <input
                      type="number" step="any" min="0"
                      value={payAmount} onChange={(e) => setPayAmount(e.target.value)}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0, flex: 2 }}>
                    <label>Note</label>
                    <input value={payReason} onChange={(e) => setPayReason(e.target.value)} />
                  </div>
                  <button
                    className="btn btn-sm" disabled={saving}
                    onClick={() => handlePayment(c.id)}
                  >
                    {saving ? 'Saving…' : 'Record payment'}
                  </button>
                  <button
                    className="btn btn-sm btn-secondary"
                    onClick={() => setPaying(null)}
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Bill history */}
              {expanded === c.id && (
                <div style={{ padding: '0 16px 12px' }}>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 8, marginTop: 8 }}>
                    Credit bills
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>Bill No</th>
                        <th>Date</th>
                        <th className="text-right">Total</th>
                        <th className="text-right">Credit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.bills.filter((b) => b.payments.some((p) => p.method === 'CREDIT')).map((b) => {
                        const credit = b.payments.filter((p) => p.method === 'CREDIT').reduce((s, p) => s + p.amount, 0);
                        return (
                          <tr key={b.id}>
                            <td>{b.billNo}</td>
                            <td className="muted">{new Date(b.createdAt).toLocaleDateString()}</td>
                            <td className="text-right">{fmt(b.total)}</td>
                            <td className="text-right" style={{ color: 'var(--danger)' }}>{fmt(credit)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </>
      )}
      </div>
      {!loading && (
        <ListPager page={paged.page} pageCount={paged.pageCount} total={paged.total} from={paged.from} to={paged.to} onPage={paged.setPage} pageSize={paged.pageSize} onPageSize={paged.setPageSize} />
      )}
    </div>
  );
}
