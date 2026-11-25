import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getPurchase, type PurchaseRecord } from '../api/endpoints';

function money(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function sellPrice(it: PurchaseRecord['items'][number]) {
  return it.sellingPrice > 0 ? it.sellingPrice : it.product?.price ?? 0;
}

export default function PurchaseDetail() {
  const { id } = useParams();
  const purchaseId = Number(id);
  const [purchase, setPurchase] = useState<PurchaseRecord | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!Number.isInteger(purchaseId) || purchaseId <= 0) {
      setError('Invoice not found');
      setLoading(false);
      return;
    }
    setLoading(true);
    void getPurchase(purchaseId)
      .then(setPurchase)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [purchaseId]);

  const selling = purchase?.items.reduce((sum, it) => sum + sellPrice(it) * it.qty, 0) ?? 0;
  const payable = purchase ? (purchase.invoiceTotal > 0 ? purchase.invoiceTotal : purchase.total) : 0;
  const showGst = (purchase?.gstAmount ?? 0) > 0;

  return (
    <div>
      <div className="page-head">
        <h2>{purchase?.invoiceNo ? `Invoice ${purchase.invoiceNo}` : 'Purchase invoice'}</h2>
        <Link to="/purchase" className="btn btn-sm btn-secondary">← Back to purchases</Link>
      </div>

      {error && <div className="error">{error}</div>}
      {loading && <p className="muted">Loading invoice…</p>}

      {purchase && (
        <>
          <p className="muted" style={{ marginTop: 0 }}>
            {new Date(purchase.createdAt).toLocaleString()} · {purchase.supplier?.name}
            {purchase.notes ? ` · ${purchase.notes}` : ''}
          </p>
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 16 }}>
            <span>Purchase value <strong>{money(purchase.total)}</strong></span>
            {showGst && <span>GST <strong>{money(purchase.gstAmount)}</strong></span>}
            <span>Invoice total <strong>{money(payable)}</strong></span>
            <span>Selling value <strong>{money(selling)}</strong></span>
          </div>

          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Qty</th>
                <th className="text-right">Purchase price</th>
                <th className="text-right">Selling price</th>
                {showGst && <th className="text-right">GST %</th>}
                <th className="text-right">Purchase value</th>
                {showGst && <th className="text-right">GST</th>}
                <th className="text-right">Selling value</th>
              </tr>
            </thead>
            <tbody>
              {purchase.items.map((it) => (
                <tr key={it.id}>
                  <td>{it.product?.name} <span className="muted">{it.product?.unit}</span></td>
                  <td className="text-right">{it.qty}</td>
                  <td className="text-right">{money(it.costPrice)}</td>
                  <td className="text-right">{money(sellPrice(it))}</td>
                  {showGst && <td className="text-right">{it.gstRate}</td>}
                  <td className="text-right">{money(it.subtotal)}</td>
                  {showGst && <td className="text-right">{money(it.gstAmount || 0)}</td>}
                  <td className="text-right">{money(sellPrice(it) * it.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
