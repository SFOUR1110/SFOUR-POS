import { useEffect, useState } from 'react';
import {
  listPrintProfiles,
  createPrintProfile,
  updatePrintProfile,
  type PrintProfile,
} from '../api/endpoints';
import { ListPager, usePagedList } from '../components/ListPager';

type Draft = Partial<PrintProfile>;

const empty: Draft = {
  name: '',
  paperWidthMm: 80,
  charsPerLine: 48,
  autoCut: true,
  openDrawer: false,
  fontScale: 1,
  showLogo: false,
  showGstin: true,
  showTokenSlip: true,
  headerText: '',
  footerText: 'Thank you!',
  isDefault: false,
};

export default function PrintProfiles() {
  const [profiles, setProfiles] = useState<PrintProfile[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setProfiles(await listPrintProfiles());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    }
  }

  useEffect(() => { void load(); }, []);

  const paged = usePagedList(profiles, profiles.length);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setEditing((d) => (d ? { ...d, [key]: value } : d));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError('');
    setSaving(true);
    try {
      if (editing.id) {
        await updatePrintProfile(editing.id, editing);
      } else {
        await createPrintProfile(editing);
      }
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Print Profiles</h2>
        <button className="btn btn-sm" onClick={() => setEditing({ ...empty })}>
          + New profile
        </button>
      </div>
      <p className="muted" style={{ marginBottom: 16 }}>
        Each profile defines paper size, columns, auto-cut, and receipt layout. You can add custom profiles for any printer.
      </p>

      {error && <div className="error">{error}</div>}

      <div className="list-scroll">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Paper</th>
            <th>Chars/line</th>
            <th>Auto-cut</th>
            <th>Token slip</th>
            <th>Default</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {paged.pageItems.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td>{p.paperWidthMm}mm</td>
              <td>{p.charsPerLine}</td>
              <td>{p.autoCut ? '✓' : '—'}</td>
              <td>{p.showTokenSlip ? '✓' : '—'}</td>
              <td>{p.isDefault ? <span className="pill pill-in">Yes</span> : '—'}</td>
              <td>
                <button className="link-btn" onClick={() => setEditing({ ...p })}>
                  Edit
                </button>
              </td>
            </tr>
          ))}
          {paged.total === 0 && (
            <tr><td colSpan={7} className="muted">No print profiles yet.</td></tr>
          )}
        </tbody>
      </table>
      </div>
      <ListPager page={paged.page} pageCount={paged.pageCount} total={paged.total} from={paged.from} to={paged.to} onPage={paged.setPage} pageSize={paged.pageSize} onPageSize={paged.setPageSize} />

      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <h3>{editing.id ? 'Edit profile' : 'New print profile'}</h3>

            <div className="row-2">
              <div className="field">
                <label>Profile name</label>
                <input value={editing.name ?? ''} onChange={(e) => set('name', e.target.value)} required />
              </div>
              <div className="field">
                <label>Paper width (mm)</label>
                <input type="number" value={editing.paperWidthMm ?? 80}
                  onChange={(e) => set('paperWidthMm', Number(e.target.value))} />
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>Characters per line</label>
                <input type="number" value={editing.charsPerLine ?? 48}
                  onChange={(e) => set('charsPerLine', Number(e.target.value))} />
              </div>
              <div className="field">
                <label>Font scale (1–4)</label>
                <input type="number" min="1" max="4" value={editing.fontScale ?? 1}
                  onChange={(e) => set('fontScale', Number(e.target.value))} />
              </div>
            </div>

            <div className="row-2">
              <div className="field">
                <label>Auto-cut after print</label>
                <select value={editing.autoCut ? 'yes' : 'no'}
                  onChange={(e) => set('autoCut', e.target.value === 'yes')}>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </div>
              <div className="field">
                <label>Open cash drawer</label>
                <select value={editing.openDrawer ? 'yes' : 'no'}
                  onChange={(e) => set('openDrawer', e.target.value === 'yes')}>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </div>
            </div>

            <div className="row-2">
              <div className="field">
                <label>Show GSTIN on receipt</label>
                <select value={editing.showGstin ? 'yes' : 'no'}
                  onChange={(e) => set('showGstin', e.target.value === 'yes')}>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </div>
              <div className="field">
                <label>Print token slip</label>
                <select value={editing.showTokenSlip ? 'yes' : 'no'}
                  onChange={(e) => set('showTokenSlip', e.target.value === 'yes')}>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label>Header text (extra lines, \n for newline)</label>
              <input value={editing.headerText ?? ''}
                onChange={(e) => set('headerText', e.target.value)} />
            </div>
            <div className="field">
              <label>Footer text</label>
              <input value={editing.footerText ?? ''}
                onChange={(e) => set('footerText', e.target.value)} />
            </div>

            <div className="field">
              <label>Set as default profile</label>
              <select value={editing.isDefault ? 'yes' : 'no'}
                onChange={(e) => set('isDefault', e.target.value === 'yes')}>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </div>

            <div className="modal-actions">
              <button className="btn btn-sm" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save profile'}
              </button>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
