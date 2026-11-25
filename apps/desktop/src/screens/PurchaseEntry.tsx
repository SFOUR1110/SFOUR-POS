import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  listSuppliers, listProducts, createPurchase, getSettings,
  type Supplier, type Product,
} from '../api/endpoints';

interface Line {
  key: number;
  productId: number;
  qty: number;
  costPrice: number;
  sellingPrice: number;
  gstRate: number;
}

function money(n: number) {
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function blankLine(): Line {
  return { key: Date.now() + Math.random(), productId: 0, qty: 0, costPrice: 0, sellingPrice: 0, gstRate: 0 };
}

export default function PurchaseEntry() {
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [supplierId, setSupplierId] = useState<number | ''>('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>(() => [blankLine(), blankLine(), blankLine(), blankLine(), blankLine()]);
  const [gstOn, setGstOn] = useState(false);
  const [inclusive, setInclusive] = useState(true);
  const [shopRate, setShopRate] = useState(5);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const [s, p, settings] = await Promise.all([listSuppliers(), listProducts(), getSettings()]);
        setSuppliers(s);
        setProducts(p);
        const on = settings.gstEnabled === 'true';
        setGstOn(on);
        setInclusive((settings.gstType ?? 'INCLUSIVE') !== 'EXCLUSIVE');
        setShopRate(Number(settings.gstRate) || 0);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load');
      }
    })();
  }, []);

  function rateFor(product: Product) {
    if (!gstOn) return 0;
    if (product.taxSlab != null && product.taxSlab !== '' && Number.isFinite(Number(product.taxSlab))) {
      return Number(product.taxSlab);
    }
    return shopRate;
  }

  function updateLine(key: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function chooseProduct(key: number, productId: number) {
    const product = products.find((p) => p.id === productId);
    updateLine(key, {
      productId,
      sellingPrice: product ? product.price : 0,
      gstRate: product ? rateFor(product) : 0,
    });
  }

  function linePurchase(l: Line) {
    return l.qty * l.costPrice;
  }

  function lineGstAmount(l: Line) {
    const sub = linePurchase(l);
    if (!gstOn || l.gstRate <= 0 || sub <= 0) return 0;
    const raw = inclusive ? (sub * l.gstRate) / (100 + l.gstRate) : (sub * l.gstRate) / 100;
    return Math.round(raw * 100) / 100;
  }

  const purchaseValue = lines.reduce((sum, l) => sum + linePurchase(l), 0);
  const gstValue = lines.reduce((sum, l) => sum + lineGstAmount(l), 0);
  const invoiceTotal = inclusive || !gstOn ? purchaseValue : purchaseValue + gstValue;
  const sellingValue = lines.reduce((sum, l) => sum + l.qty * l.sellingPrice, 0);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!supplierId) {
      setError('Select a supplier');
      return;
    }
    const valid = lines.filter((l) => l.productId && l.qty > 0);
    if (valid.length === 0) {
      setError('Add at least one item with a quantity');
      return;
    }
    setSaving(true);
    try {
      await createPurchase({
        supplierId: Number(supplierId),
        invoiceNo: invoiceNo.trim() || undefined,
        notes: notes.trim() || undefined,
        items: valid.map((l) => ({
          productId: l.productId,
          qty: l.qty,
          costPrice: l.costPrice,
          sellingPrice: l.sellingPrice,
          gstRate: gstOn ? l.gstRate : 0,
        })),
      });
      navigate('/purchase');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <h2>Enter invoice</h2>
        <Link to="/purchase" className="btn btn-sm btn-secondary">← Back</Link>
      </div>

      <form onSubmit={handleSave}>
        {error && <div className="error">{error}</div>}

        <div className="row-2">
          <div className="field">
            <label>Supplier</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value ? Number(e.target.value) : '')}
              required
            >
              <option value="">Select supplier…</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Invoice no</label>
            <input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="Vendor invoice number" />
          </div>
        </div>
        <div className="field">
          <label>Note</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Qty</th>
                <th className="text-right">Purchase price</th>
                <th className="text-right">Selling price</th>
                {gstOn && <th className="text-right">GST %</th>}
                <th className="text-right">Purchase value</th>
                <th className="text-right">Selling value</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.key}>
                  <td>
                    <select className="input-sm" value={l.productId} onChange={(e) => chooseProduct(l.key, Number(e.target.value))}>
                      <option value={0}>Select…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input className="input-sm" type="number" min="0" step="any" style={{ width: 80 }}
                      value={l.qty || ''} onChange={(e) => updateLine(l.key, { qty: Number(e.target.value) })} />
                  </td>
                  <td>
                    <input className="input-sm" type="number" min="0" step="any" style={{ width: 100 }}
                      value={l.costPrice || ''} onChange={(e) => updateLine(l.key, { costPrice: Number(e.target.value) })} />
                  </td>
                  <td>
                    <input className="input-sm" type="number" min="0" step="any" style={{ width: 100 }}
                      value={l.sellingPrice || ''} onChange={(e) => updateLine(l.key, { sellingPrice: Number(e.target.value) })} />
                  </td>
                  {gstOn && (
                    <td>
                      <input className="input-sm" type="number" min="0" step="any" style={{ width: 70 }}
                        value={l.gstRate || ''} onChange={(e) => updateLine(l.key, { gstRate: Number(e.target.value) })} />
                    </td>
                  )}
                  <td className="text-right">{money(linePurchase(l))}</td>
                  <td className="text-right">{money(l.qty * l.sellingPrice)}</td>
                  <td>
                    <button type="button" className="link-btn" onClick={() => setLines((ls) => ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls)}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" className="link-btn" onClick={() => setLines((ls) => [...ls, blankLine()])}>+ Add line</button>

        <div style={{
          marginTop: 16, display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'center',
          background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px',
        }}>
          <span>Purchase value <strong>{money(purchaseValue)}</strong></span>
          {gstOn && (
            <span>{inclusive ? 'GST included' : 'GST'} <strong>{money(gstValue)}</strong></span>
          )}
          <span>Invoice total <strong>{money(invoiceTotal)}</strong></span>
          <span>Selling value <strong>{money(sellingValue)}</strong></span>
          <button className="btn btn-sm" type="submit" disabled={saving} style={{ marginLeft: 'auto' }}>
            {saving ? 'Saving…' : 'Save invoice'}
          </button>
        </div>
      </form>
    </div>
  );
}
