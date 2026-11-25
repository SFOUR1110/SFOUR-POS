import { useEffect, useState } from 'react';

// Unit conversion table: display unit → multiplier to get base unit qty
const UNIT_CONVERSIONS: Record<string, { base: string; factor: number }> = {
  ml:  { base: 'L',  factor: 0.001 },
  L:   { base: 'L',  factor: 1 },
  g:   { base: 'kg', factor: 0.001 },
  kg:  { base: 'kg', factor: 1 },
  pcs: { base: 'pcs', factor: 1 },
};

// Which display units to offer for a given base unit
const DISPLAY_UNITS: Record<string, string[]> = {
  L:   ['ml', 'L'],
  kg:  ['g', 'kg'],
  pcs: ['pcs'],
  g:   ['g'],   // fallback for products declared as 'g'
};

interface NumericKeypadProps {
  productName: string;
  baseUnit: string;          // product's storage unit (L, kg, pcs)
  initialQty?: number;       // in base units
  price: number;
  onConfirm: (qtyInBaseUnit: number, displayLabel: string) => void;
  onCancel: () => void;
}

export default function NumericKeypad({
  productName,
  baseUnit,
  initialQty = 0,
  price,
  onConfirm,
  onCancel,
}: NumericKeypadProps) {
  const displayUnits = DISPLAY_UNITS[baseUnit] ?? [baseUnit];
  const [displayUnit, setDisplayUnit] = useState<string>(
    // Default to last display unit (e.g. L rather than ml)
    displayUnits[displayUnits.length - 1]
  );

  // Raw string input shown on screen
  const [raw, setRaw] = useState(() => {
    if (!initialQty) return '';
    const conv = UNIT_CONVERSIONS[displayUnit];
    if (!conv) return String(initialQty);
    return String(Math.round((initialQty / conv.factor) * 1000) / 1000);
  });

  const displayNum = parseFloat(raw) || 0;
  const conv = UNIT_CONVERSIONS[displayUnit] ?? { base: baseUnit, factor: 1 };
  const qtyInBase = displayNum * conv.factor;
  const lineTotal = qtyInBase * price;

  // When user switches display unit, convert the current number
  function switchUnit(unit: string) {
    const fromConv = UNIT_CONVERSIONS[displayUnit] ?? { factor: 1 };
    const toConv   = UNIT_CONVERSIONS[unit] ?? { factor: 1 };
    if (displayNum > 0) {
      const baseQty = displayNum * fromConv.factor;
      const newDisplay = baseQty / toConv.factor;
      setRaw(String(Math.round(newDisplay * 1000) / 1000));
    }
    setDisplayUnit(unit);
  }

  function press(key: string) {
    if (key === '⌫') {
      setRaw((r) => r.slice(0, -1));
    } else if (key === '.') {
      if (!raw.includes('.')) setRaw((r) => (r || '0') + '.');
    } else {
      if (raw === '0') setRaw(key);
      else setRaw((r) => (r.length < 8 ? r + key : r));
    }
  }

  function confirm() {
    if (qtyInBase <= 0) return;
    const label = `${displayNum}${displayUnit}`;
    onConfirm(qtyInBase, label);
  }

  // Keyboard support
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { onCancel(); return; }
      if (e.key === 'Enter') { confirm(); return; }
      if (e.key === 'Backspace') { press('⌫'); return; }
      if ('0123456789.'.includes(e.key)) press(e.key);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, displayUnit]);

  return (
    <div className="numpad-overlay" onClick={onCancel}>
      <div className="numpad" onClick={(e) => e.stopPropagation()}>
        <div className="numpad-title">{productName}</div>
        <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
          ₹{price}/{baseUnit}
        </div>

        {/* Display */}
        <div className="numpad-display">
          <span>{raw || '0'}</span>
          <span style={{ fontSize: 16, color: 'var(--text-dim)' }}>{displayUnit}</span>
        </div>

        {/* Line total preview */}
        {qtyInBase > 0 && (
          <div style={{ textAlign: 'right', fontSize: 13, color: 'var(--accent)', marginBottom: 8 }}>
            {displayNum}{displayUnit} × ₹{price} = ₹{lineTotal.toFixed(2)}
          </div>
        )}

        {/* Unit switcher — only show if multiple display units */}
        {displayUnits.length > 1 && (
          <div className="numpad-unit-row">
            {displayUnits.map((u) => (
              <button
                key={u}
                className={`numpad-unit-btn ${displayUnit === u ? 'active' : ''}`}
                onClick={() => switchUnit(u)}
              >
                {u}
              </button>
            ))}
          </div>
        )}

        {/* Number grid */}
        <div className="numpad-grid">
          {['7','8','9','4','5','6','1','2','3'].map((k) => (
            <button key={k} className="numpad-key" onClick={() => press(k)}>{k}</button>
          ))}
          <button className="numpad-key" onClick={() => press('.')}>.</button>
          <button className="numpad-key" onClick={() => press('0')}>0</button>
          <button className="numpad-key numpad-key-backspace" onClick={() => press('⌫')}>⌫</button>
          <button
            className="numpad-key-confirm"
            onClick={confirm}
            disabled={qtyInBase <= 0}
          >
            ✓ Confirm {qtyInBase > 0 ? `(₹${lineTotal.toFixed(2)})` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
