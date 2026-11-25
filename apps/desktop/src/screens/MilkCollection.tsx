import { useEffect, useState } from 'react';
import {
  listFarmers,
  createMilkCollection,
  type Farmer,
} from '../api/endpoints';

export default function MilkCollection() {
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [farmerId, setFarmerId] = useState<number | ''>('');
  const [shift, setShift] = useState<'AM' | 'PM'>('AM');
  const [qtyLitres, setQty] = useState('');
  const [fatPercent, setFat] = useState('');
  const [rate, setRate] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void listFarmers()
      .then(setFarmers)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'));
  }, []);

  // Auto-fill rate from the selected farmer.
  function onFarmerChange(id: number | '') {
    setFarmerId(id);
    const f = farmers.find((x) => x.id === id);
    if (f) setRate(String(f.ratePerLitre));
  }

  const qtyNum = Number(qtyLitres) || 0;
  const rateNum = Number(rate) || 0;
  const amount = qtyNum * rateNum;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!farmerId) {
      setError('Select a farmer');
      return;
    }
    if (qtyNum <= 0) {
      setError('Enter quantity in litres');
      return;
    }
    setSaving(true);
    try {
      await createMilkCollection({
        farmerId: Number(farmerId),
        qtyLitres: qtyNum,
        fatPercent: Number(fatPercent) || 0,
        ratePerLitre: rateNum,
        shift,
      });
      setSuccess(
        `Collected ${qtyNum} L — amount ${amount.toFixed(2)}. Raw-milk stock updated.`
      );
      setQty('');
      setFat('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Collection failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <h2>Milk Collection</h2>
      </div>

      <form className="panel" onSubmit={handleSave}>
        {error && <div className="error">{error}</div>}
        {success && <div className="success-note">{success}</div>}

        <div className="row-2">
          <div className="field">
            <label>Farmer</label>
            <select
              value={farmerId}
              onChange={(e) =>
                onFarmerChange(e.target.value ? Number(e.target.value) : '')
              }
              required
            >
              <option value="">Select farmer…</option>
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.village ? `(${f.village})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Shift</label>
            <select value={shift} onChange={(e) => setShift(e.target.value as 'AM' | 'PM')}>
              <option value="AM">AM (Morning)</option>
              <option value="PM">PM (Evening)</option>
            </select>
          </div>
        </div>

        <div className="row-2">
          <div className="field">
            <label>Quantity (litres)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={qtyLitres}
              onChange={(e) => setQty(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label>Fat %</label>
            <input
              type="number"
              min="0"
              step="any"
              value={fatPercent}
              onChange={(e) => setFat(e.target.value)}
            />
          </div>
        </div>

        <div className="row-2">
          <div className="field">
            <label>Rate / litre</label>
            <input
              type="number"
              min="0"
              step="any"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Amount</label>
            <input value={amount.toFixed(2)} readOnly />
          </div>
        </div>

        <button className="btn" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Record collection'}
        </button>
      </form>
    </div>
  );
}
