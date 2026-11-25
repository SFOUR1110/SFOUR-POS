import { useEffect, useState } from 'react';
import { getSettings, updateSettings, triggerBackup, listBackups, type ShopSettings } from '../api/endpoints';
import type { BackupInfo } from '../api/endpoints';
import { useAuth } from '../store/auth';
import { useNavigate } from 'react-router-dom';
import { useBusiness } from '../store/business';

const PAPER_SIZES = ['58mm', '80mm', 'A4'];

const TABS = [
  { id: 'shop', label: 'Shop details' },
  { id: 'printer', label: 'Printer' },
  { id: 'gst', label: 'GST' },
  { id: 'backup', label: 'Backup' },
] as const;

type SettingsTab = (typeof TABS)[number]['id'];

interface FullSettings extends ShopSettings {
  gstEnabled: string;
  gstRate: string;
  gstType: string;
  businessType: string;
}

export default function Settings() {
  const navigate = useNavigate();
  const role = useAuth((s) => s.user?.role);
  const { setType: setBizType } = useBusiness();
  const [form, setForm] = useState<FullSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');
  const [tab, setTab] = useState<SettingsTab>('shop');

  useEffect(() => {
    if (role && role !== 'OWNER') { navigate('/'); return; }
    void getSettings()
      .then((s) => setForm(s as FullSettings))
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
    void listBackups().then(setBackups).catch(() => undefined);
  }, [role, navigate]);

  function update<K extends keyof FullSettings>(key: K, value: FullSettings[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    setSaved(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setError(''); setLoading(true);
    try {
      const updated = await updateSettings(form as unknown as ShopSettings);
      setForm(updated as FullSettings);
      const bt = (updated as unknown as Record<string, string>)['businessType'];
      if (bt === 'DAIRY' || bt === 'SUPERMARKET' || bt === 'GENERAL') setBizType(bt);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally { setLoading(false); }
  }

  async function handleBackupNow() {
    setBackupBusy(true); setBackupMsg('');
    try {
      const b = await triggerBackup();
      setBackupMsg(`✓ Backup created: ${b.filename} (${(b.sizeBytes / 1024).toFixed(0)} KB)`);
      setBackups(await listBackups());
    } catch (e) {
      setBackupMsg(e instanceof Error ? e.message : 'Backup failed');
    } finally { setBackupBusy(false); }
  }

  if (!form) return <div className="panel">Loading settings…</div>;

  return (
    <form className="panel" style={{ maxWidth: 700 }} onSubmit={handleSave}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`btn btn-sm ${tab === item.id ? '' : 'btn-secondary'}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && <div className="error">{error}</div>}
      {saved && tab !== 'backup' && <div className="success-note">Settings saved.</div>}

      {tab === 'shop' && (
        <>
      <h2>Shop details</h2>
      <div className="field">
        <label>Shop name</label>
        <input value={form.shopName} onChange={(e) => update('shopName', e.target.value)} required />
      </div>
      <div className="field">
        <label>Address</label>
        <input value={form.shopAddress} onChange={(e) => update('shopAddress', e.target.value)} />
      </div>
      <div className="row-2">
        <div className="field">
          <label>Phone</label>
          <input value={form.shopPhone} onChange={(e) => update('shopPhone', e.target.value)} />
        </div>
        <div className="field">
          <label>GSTIN</label>
          <input value={form.shopGstin} onChange={(e) => update('shopGstin', e.target.value)} />
        </div>
      </div>
      <div className="row-2">
        <div className="field">
          <label>Currency symbol</label>
          <input value={form.currencySymbol} onChange={(e) => update('currencySymbol', e.target.value)} />
        </div>
        <div className="field">
          <label>Receipt footer note</label>
          <input value={form.footerNote} onChange={(e) => update('footerNote', e.target.value)} />
        </div>
      </div>
        </>
      )}

      {tab === 'printer' && (
        <>
      <h2>Printer</h2>
      <div className="row-2">
        <div className="field">
          <label>Printer name</label>
          <input
            value={form.printerName}
            onChange={(e) => update('printerName', e.target.value)}
            placeholder="System default if blank"
          />
        </div>
        <div className="field">
          <label>Paper size</label>
          <select value={form.paperSize} onChange={(e) => update('paperSize', e.target.value)}>
            {PAPER_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>
        </>
      )}

      {tab === 'gst' && (
        <>
      <h2>GST</h2>
      <p className="muted" style={{ marginBottom: 12, fontSize: 12 }}>
        When enabled, GST breakdown (CGST + SGST) appears on A4 invoices.
      </p>
      <div className="row-2">
        <div className="field">
          <label>GST enabled</label>
          <select value={form.gstEnabled ?? 'false'} onChange={(e) => update('gstEnabled', e.target.value)}>
            <option value="false">No (default)</option>
            <option value="true">Yes</option>
          </select>
        </div>
        <div className="field">
          <label>GST rate (%)</label>
          <input type="number" step="0.1" min="0" max="28"
            value={form.gstRate ?? '5'} onChange={(e) => update('gstRate', e.target.value)} />
        </div>
      </div>
      <div className="row-2">
        <div className="field">
          <label>GST type</label>
          <select value={form.gstType ?? 'INCLUSIVE'} onChange={(e) => update('gstType', e.target.value)}>
            <option value="INCLUSIVE">Inclusive (GST included in price)</option>
            <option value="EXCLUSIVE">Exclusive (GST added on top)</option>
          </select>
        </div>
      </div>
        </>
      )}

      {tab !== 'backup' && (
        <button className="btn" type="submit" disabled={loading} style={{ marginTop: 8 }}>
          {loading ? 'Saving…' : 'Save settings'}
        </button>
      )}

      {tab === 'backup' && (
        <>
      <h2>Backup</h2>
      <p className="muted" style={{ marginBottom: 12, fontSize: 12 }}>
        The database is backed up automatically every night at 11:55 PM. Up to 30 daily backups are kept.
      </p>
      <div style={{ display: 'flex', gap: 10, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-sm" onClick={handleBackupNow} disabled={backupBusy}>
          {backupBusy ? 'Backing up…' : '💾 Backup Now'}
        </button>
        {backupMsg && <span className="muted" style={{ fontSize: 12 }}>{backupMsg}</span>}
      </div>
      {backups.length > 0 && (
        <div style={{
          background: 'var(--surface-2)', border: '1px solid var(--border)',
          borderRadius: 8, padding: '12px 16px', maxHeight: 220, overflowY: 'auto',
        }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: 'var(--text-dim)' }}>
            {backups.length} backup{backups.length > 1 ? 's' : ''} available
          </div>
          {backups.map((b) => (
            <div key={b.filename} style={{
              display: 'flex', justifyContent: 'space-between',
              fontSize: 12, padding: '4px 0', borderBottom: '1px solid var(--border)',
            }}>
              <span>{b.filename}</span>
              <span className="muted">
                {(b.sizeBytes / 1024).toFixed(0)} KB · {new Date(b.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
      <div style={{
        marginTop: 12, padding: '10px 13px',
        background: 'rgba(209,36,47,0.08)', borderRadius: 8,
        fontSize: 12, color: 'var(--text-dim)',
      }}>
        <strong>Restore:</strong> Stop the server, replace <code>apps/server/prisma/sfour.db</code> with a
        backup file from the <code>backups/</code> folder, then restart. Data since the backup date will be lost.
      </div>
        </>
      )}
    </form>
  );
}
