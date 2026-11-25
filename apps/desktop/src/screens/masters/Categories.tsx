import { useEffect, useState } from 'react';
import {
  listCategories,
  createCategory,
  updateCategory,
  type Category,
} from '../../api/endpoints';
import { ListPager, usePagedList } from '../../components/ListPager';

export default function Categories() {
  const [rows, setRows] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setRows(await listCategories());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const paged = usePagedList(rows, rows.length);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setError('');
    setSaving(true);
    try {
      await createCategory(name.trim());
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add');
    } finally {
      setSaving(false);
    }
  }

  async function archive(c: Category) {
    try {
      await updateCategory(c.id, { isActive: false });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to archive');
    }
  }

  return (
    <div className="list-screen">
      <div className="page-head">
        <h2>Categories</h2>
      </div>

      {error && <div className="error">{error}</div>}

      <form className="toolbar" style={{ marginBottom: 20 }} onSubmit={handleAdd}>
        <input
          className="input-sm"
          placeholder="New category name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn btn-sm" type="submit" disabled={saving}>
          {saving ? 'Adding…' : 'Add category'}
        </button>
      </form>

      <div className="list-scroll">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th style={{ width: 120 }}></th>
          </tr>
        </thead>
        <tbody>
          {paged.pageItems.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td>
                <button className="link-btn" onClick={() => archive(c)}>
                  Archive
                </button>
              </td>
            </tr>
          ))}
          {paged.total === 0 && (
            <tr>
              <td colSpan={2} className="muted">
                No categories yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      </div>
      <ListPager page={paged.page} pageCount={paged.pageCount} total={paged.total} from={paged.from} to={paged.to} onPage={paged.setPage} pageSize={paged.pageSize} onPageSize={paged.setPageSize} />
    </div>
  );
}
