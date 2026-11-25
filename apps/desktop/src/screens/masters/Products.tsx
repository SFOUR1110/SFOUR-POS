import { useEffect, useRef, useState } from 'react';
import {
  listProducts, createProduct, updateProduct, listCategories,
  lookupProduct,
  type Product, type Category,
} from '../../api/endpoints';
import { api } from '../../api/client';
import { looksLikeBarcode, useBarcodeScanner } from '../../hooks/useBarcodeScanner';
import { ListPager, usePagedList } from '../../components/ListPager';

type Draft = Partial<Product> & { quickQtys?: string | null };

const emptyDraft: Draft = {
  name: '', printName: '', category: 'GENERAL', unit: 'pcs',
  price: 0, stockQty: 0, lowStockAt: 10, isRawMilk: false, quickQtys: '',
  barcode: '', mrp: undefined, hsnCode: '', taxSlab: '', isBarcoded: false,
};

const DEFAULT_QUICK_QTYS: Record<string, string> = {
  L: '0.25,0.5,1,1.5,2,3',
  kg: '0.25,0.5,1,2',
  g: '100,250,500',
  pcs: '1,2,5',
};

export default function Products() {
  const [rows, setRows] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  // ── Scan-to-create: persistent scan input on the product list page ──
  const [scanInput, setScanInput] = useState('');
  const [scanLooking, setScanLooking] = useState(false);
  const [quickAdd, setQuickAdd] = useState(false);
  const scanRef = useRef<HTMLInputElement>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const editingRef = useRef<Draft | null>(null);
  const scanInputRef = useRef('');
  const draftSnapshot = useRef<Draft | null>(null);
  const scanSnapshot = useRef('');
  const barcodeCheckRef = useRef(0);
  const modalSession = useRef(0);
  const [modalSessionId, setModalSessionId] = useState(0);
  /** True while a scanner burst is being redirected into the barcode field. */
  const scanLock = useRef(false);
  /** Enter that belongs to a scan already handled (scanner suffix after idle commit). */
  const consumeEnter = useRef(false);
  editingRef.current = editing;
  scanInputRef.current = scanInput;

  async function load() {
    try {
      const [p, c] = await Promise.all([listProducts(), listCategories()]);
      setRows(p);
      setCategories(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    }
  }

  useEffect(() => { void load(); }, []);

  const paged = usePagedList(rows, rows.length);

  function closeModal() {
    setEditing(null);
    setQuickAdd(false);
    setError('');
  }

  function openEditor(draft: Draft, quick: boolean) {
    modalSession.current += 1;
    setModalSessionId(modalSession.current);
    setQuickAdd(quick);
    setError('');
    setEditing(draft);
  }

  // ── Auto-focus: barcode when creating, name when the code is already filled ──
  useEffect(() => {
    if (!editing || editing.id) return;
    const hasBarcode = Boolean(String(editing.barcode ?? '').trim());
    const nameEmpty = !String(editing.name ?? '').trim();
    const t = window.setTimeout(() => {
      if (hasBarcode && nameEmpty) {
        document.querySelector<HTMLInputElement>('input[name="productName"]')?.focus();
      } else if (!hasBarcode) {
        barcodeInputRef.current?.focus();
      }
    }, 80);
    return () => window.clearTimeout(t);
    // Re-run when a modal opens, or when a scan turns it into quick-add.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalSessionId, quickAdd]);

  // The first scanner character may already have changed the focused field
  // (including replacing a selected number). Put that field back, then the
  // barcode progress update writes the code into the barcode box.
  function revertLeak(target: EventTarget | null, _ch: string) {
    scanLock.current = true;
    const field = (target as HTMLInputElement | null)?.name;
    if (field === 'pageScan') setScanInput(scanSnapshot.current);
    const snap = draftSnapshot.current;
    if (snap) setEditing({ ...snap });
    else if (field !== 'pageScan') setScanInput(scanSnapshot.current);
  }

  function restoreSnapshot() {
    scanLock.current = false;
    if (draftSnapshot.current && editingRef.current) setEditing({ ...draftSnapshot.current });
    else setScanInput(scanSnapshot.current);
  }

  function noteScanHandled() {
    consumeEnter.current = true;
    window.setTimeout(() => { consumeEnter.current = false; }, 300);
    window.setTimeout(() => { scanLock.current = false; }, 0);
  }

  function applyScannedBarcode(code: string) {
    setEditing((d) => d ? {
      ...d,
      barcode: code,
      isBarcoded: d.id ? (d.isBarcoded ?? false) : true,
    } : d);
  }

  // ── Handle Enter on the scan-to-create input (top of page) ───────
  async function handleScanInput(value: string) {
    const barcode = value.trim();
    if (!barcode) return;
    setScanLooking(true);
    setError('');
    setScanInput('');
    try {
      const existing = await lookupProduct({ barcode });
      openEditor({ ...existing, quickQtys: existing.quickQtys ?? '' }, false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/not found/i.test(msg)) {
        openEditor({ ...emptyDraft, barcode, isBarcoded: true }, true);
      } else {
        setError(msg || 'Barcode lookup failed');
      }
    } finally {
      setScanLooking(false);
    }
  }

  // Warn when this barcode already belongs to a different product.
  async function confirmBarcodeAvailable(barcode: string) {
    const token = ++barcodeCheckRef.current;
    try {
      const existing = await lookupProduct({ barcode });
      if (token !== barcodeCheckRef.current) return;
      if (editingRef.current?.id && existing.id === editingRef.current.id) return;
      setQuickAdd(false);
      setError(`Barcode "${barcode}" is already used by "${existing.name}". Use a different barcode.`);
      setEditing((d) => (d ? { ...d, barcode: '' } : d));
    } catch (err) {
      if (token !== barcodeCheckRef.current) return;
      const msg = err instanceof Error ? err.message : '';
      if (/not found/i.test(msg)) {
        setError('');
        if (!editingRef.current?.id) setQuickAdd(true);
      } else setError(msg || 'Barcode lookup failed');
    }
  }

  function focusAfterBarcodeFill() {
    const nameEmpty = !editingRef.current?.name?.trim();
    window.setTimeout(() => {
      if (nameEmpty) {
        document.querySelector<HTMLInputElement>('input[name="productName"]')?.focus();
      } else {
        barcodeInputRef.current?.focus();
        barcodeInputRef.current?.select();
      }
    }, 0);
  }

  // Scanner works with focus on any field: list page opens or creates,
  // the product modal writes the code into the barcode box.
  useBarcodeScanner(true, {
    onPrime: () => {
      draftSnapshot.current = editingRef.current ? { ...editingRef.current } : null;
      scanSnapshot.current = scanInputRef.current;
    },
    onLeak: revertLeak,
    onProgress: (code) => {
      if (!looksLikeBarcode(code)) return;
      if (editingRef.current) applyScannedBarcode(code);
      else setScanInput(code);
    },
    onScan: (code) => {
      noteScanHandled();
      if (editingRef.current) {
        applyScannedBarcode(code);
        void confirmBarcodeAvailable(code);
        focusAfterBarcodeFill();
      } else {
        void handleScanInput(code);
      }
    },
    onAbort: restoreSnapshot,
  });

  // ── Handle Enter on the barcode field inside the edit modal ──────
  function handleBarcodeScan(value: string) {
    const barcode = value.trim();
    if (!barcode || !looksLikeBarcode(barcode)) return;
    void confirmBarcodeAvailable(barcode);
  }

  function handleUnitChange(unit: string) {
    if (scanLock.current) return;
    setEditing((d) => d ? {
      ...d,
      unit,
      quickQtys: d.quickQtys || DEFAULT_QUICK_QTYS[unit] || '1,2,5',
    } : d);
  }

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    if (scanLock.current) return;
    setEditing((d) => (d ? { ...d, [key]: value } : d));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError(''); setSaving(true);
    try {
      const payload: Draft = {
        name: editing.name, printName: editing.printName,
        category: editing.category, unit: editing.unit,
        price: Number(editing.price), stockQty: Number(editing.stockQty),
        lowStockAt: Number(editing.lowStockAt), isRawMilk: editing.isRawMilk,
        quickQtys: editing.quickQtys || null,
        barcode: editing.barcode || null,
        mrp: editing.mrp !== undefined && editing.mrp !== null ? Number(editing.mrp) : undefined,
        hsnCode: editing.hsnCode || null,
        taxSlab: editing.taxSlab || null,
        isBarcoded: editing.isBarcoded ?? false,
      };
      if (editing.id) await updateProduct(editing.id, payload);
      else await createProduct(payload);
      setEditing(null);
      setQuickAdd(false);
      setSuccess(editing.id ? 'Product updated.' : 'Product created.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally { setSaving(false); }
  }

  async function handleExport() {
    try {
      const resp = await api.get('/api/products/export', { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([resp.data as BlobPart], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url; a.download = 'products.csv'; a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    }
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true); setError(''); setSuccess('');
    try {
      const text = await file.text();
      const res = await api.post('/api/products/import', { csv: text });
      const { created, updated, skipped, errors } = res.data.data as {
        created: number; updated: number; skipped: number; errors: string[];
      };
      setSuccess(`Import done: ${created} created, ${updated} updated, ${skipped} skipped.`);
      if (errors.length > 0) setError(errors.slice(0, 3).join(' | '));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
      if (importRef.current) importRef.current.value = '';
    }
  }

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Products</h2>
        <div className="toolbar">
          <button className="btn btn-sm btn-secondary" onClick={handleExport}>⬇ Export CSV</button>
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => importRef.current?.click()}
            disabled={importing}
          >
            {importing ? 'Importing…' : '⬆ Import CSV'}
          </button>
          <input ref={importRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={handleImport} />
          <button className="btn btn-sm" onClick={() => openEditor({ ...emptyDraft }, false)}>+ New product</button>
        </div>
      </div>

      {/* ── Scan-to-create / scan-to-open bar ─────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '10px 14px',
        background: 'var(--surface)',
        border: '1px solid var(--accent)',
        borderRadius: 'var(--radius)',
        marginBottom: 16,
      }}>
        <span style={{ fontSize: 18 }}>🔍</span>
        <input
          ref={scanRef}
          className="input-sm"
          style={{ flex: 1 }}
          name="pageScan"
          placeholder="Scan a barcode — opens the product, or starts a new one if it is unknown"
          value={scanInput}
          onChange={(e) => { if (!scanLock.current) setScanInput(e.target.value); }}
          autoComplete="off"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (consumeEnter.current) return;
              void handleScanInput(scanInput);
            }
          }}
          autoFocus
        />
        {scanLooking && <span className="muted" style={{ fontSize: 12 }}>Looking up…</span>}
        <span className="muted" style={{ fontSize: 11 }}>Scanner works even when this box is not focused</span>
      </div>

      {error && <div className="error">{error}</div>}
      {success && <div className="success-note">{success}</div>}

      <p className="muted" style={{ marginBottom: 12, fontSize: 12 }}>
        Scan anywhere on this page. A known barcode opens that product. An unknown barcode opens “New product — fill details” with the code already filled in. Export CSV → edit in Excel → Import CSV for bulk setup.
      </p>

      <div className="list-scroll">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Print name</th>
            <th>Category</th>
            <th>Unit</th>
            <th className="text-right">Price</th>
            <th className="text-right">Stock</th>
            <th>Barcode</th>
            <th>Quick qtys</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {paged.pageItems.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td className="muted">{p.printName ?? '—'}</td>
              <td>{p.category}</td>
              <td>{p.unit}</td>
              <td className="text-right">{p.price}</td>
              <td className="text-right">{p.stockQty}</td>
              <td className="muted" style={{ fontSize: 12 }}>
                {p.barcode ? (
                  <span style={{ fontFamily: 'monospace' }}>{p.barcode}</span>
                ) : (
                  <span style={{ color: 'var(--border)' }}>—</span>
                )}
              </td>
              <td className="muted">{(p as Product & { quickQtys?: string }).quickQtys ?? '—'}</td>
              <td>
                <button className="link-btn" onClick={() => openEditor({ ...p, quickQtys: p.quickQtys ?? '' }, false)}>
                  Edit
                </button>
              </td>
            </tr>
          ))}
          {paged.total === 0 && (
            <tr><td colSpan={9} className="muted">No products yet. Scan a barcode above to add one.</td></tr>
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

      {/* ── Edit / New product modal ──────────────────────────── */}
      {editing && (
        <div className="modal-overlay" onClick={closeModal}>
          <form
            className="modal"
            style={{ maxWidth: 540 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={save}
          >
            <h3>{editing.id ? 'Edit product' : quickAdd ? 'New product — fill details' : 'New product'}</h3>

            {quickAdd && !editing.id && (
              <div className="success-note" style={{ marginBottom: 12 }}>
                Barcode <strong style={{ fontFamily: 'monospace' }}>{editing.barcode}</strong> is not in the catalog. Fill in the name, price, and stock.
              </div>
            )}

            {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}

            {/* ── Barcode section — shown FIRST for quick scan workflow ── */}
            <div style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '12px 14px',
              marginBottom: 16,
            }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--text-dim)' }}>
                BARCODE
                <span style={{ fontWeight: 400, marginLeft: 8 }}>
                  — a scan fills this box from any field
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  ref={barcodeInputRef}
                  style={{
                    flex: 1,
                    padding: '10px 13px',
                    background: 'var(--surface)',
                    border: '2px solid var(--accent)',
                    borderRadius: 8,
                    color: 'var(--text)',
                    fontSize: 15,
                    fontFamily: 'monospace',
                    outline: 'none',
                  }}
                  name="barcode"
                  value={editing.barcode ?? ''}
                  onChange={(e) => { set('barcode', e.target.value); setError(''); }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (consumeEnter.current) return;
                      void handleBarcodeScan(editing.barcode ?? '');
                      const nameInput = document.querySelector<HTMLInputElement>('input[name="productName"]');
                      nameInput?.focus();
                    }
                  }}
                  placeholder="Scan barcode here, or type manually"
                  autoComplete="off"
                />
                <select
                  style={{
                    padding: '10px 8px',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    color: 'var(--text)',
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                  value={editing.isBarcoded ? 'yes' : 'no'}
                  onChange={(e) => set('isBarcoded', e.target.value === 'yes')}
                  title="Is barcoded item (auto-add on scan at billing)"
                >
                  <option value="no">Qty picker</option>
                  <option value="yes">Auto-add</option>
                </select>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 6 }}>
                {editing.isBarcoded
                  ? '✓ Auto-add — scanning at billing counter adds 1 unit directly to cart'
                  : '◦ Qty picker — scanning at billing opens the quantity selector'}
              </div>
            </div>

            {/* ── Product details ───────────────────────────────── */}
            <div className="field">
              <label>Product name *</label>
              <input
                name="productName"
                autoComplete="off"
                value={editing.name ?? ''}
                onChange={(e) => set('name', e.target.value)}
                required
                placeholder="e.g. India Gate Basmati Rice 1kg"
              />
            </div>
            <div className="field">
              <label>Print name (short, for receipt)</label>
              <input
                name="printName"
                autoComplete="off"
                value={editing.printName ?? ''}
                onChange={(e) => set('printName', e.target.value)}
                placeholder="e.g. Basmati Rice 1kg"
              />
            </div>
            <div className="row-2">
              <div className="field">
                <label>Category</label>
                <select value={editing.category ?? 'GENERAL'} onChange={(e) => set('category', e.target.value)}>
                  {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Unit</label>
                <input
                  name="unit"
                  value={editing.unit ?? 'pcs'}
                  onChange={(e) => handleUnitChange(e.target.value)}
                />
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>Selling price (₹)</label>
                <input type="number" step="any" name="price"
                  value={editing.price ?? 0}
                  onChange={(e) => set('price', Number(e.target.value))} />
              </div>
              <div className="field">
                <label>MRP (₹) — optional</label>
                <input type="number" step="any" min="0" name="mrp"
                  value={editing.mrp ?? ''}
                  onChange={(e) => set('mrp', e.target.value ? Number(e.target.value) : undefined)}
                  placeholder="Max retail price" />
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>Stock qty</label>
                <input type="number" step="any" name="stockQty"
                  value={editing.stockQty ?? 0}
                  onChange={(e) => set('stockQty', Number(e.target.value))} />
              </div>
              <div className="field">
                <label>Low stock alert at</label>
                <input type="number" step="any" name="lowStockAt"
                  value={editing.lowStockAt ?? 10}
                  onChange={(e) => set('lowStockAt', Number(e.target.value))} />
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>HSN Code</label>
                <input name="hsnCode" value={editing.hsnCode ?? ''} onChange={(e) => set('hsnCode', e.target.value)} placeholder="e.g. 1006" />
              </div>
              <div className="field">
                <label>GST Tax Slab</label>
                <select value={editing.taxSlab ?? ''} onChange={(e) => set('taxSlab', e.target.value)}>
                  <option value="">None</option>
                  <option value="0">0%</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                  <option value="28">28%</option>
                </select>
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>Raw milk (dairy only)</label>
                <select value={editing.isRawMilk ? 'yes' : 'no'} onChange={(e) => set('isRawMilk', e.target.value === 'yes')}>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>
              <div className="field">
                <label>Quick quantities</label>
                <input
                  name="quickQtys"
                  value={editing.quickQtys ?? ''}
                  onChange={(e) => set('quickQtys', e.target.value)}
                  placeholder={DEFAULT_QUICK_QTYS[editing.unit ?? 'pcs'] ?? '1,2,5'}
                />
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn btn-sm" type="submit" disabled={saving}>
                {saving ? 'Saving…' : (editing.id ? 'Update product' : 'Create product')}
              </button>
              <button type="button" className="btn btn-sm btn-secondary" onClick={closeModal}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
