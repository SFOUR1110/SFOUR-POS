import { useState } from 'react';
import type { Product } from '../api/endpoints';
import NumericKeypad from './NumericKeypad';

// Format a quantity value for display on the quick-pick button
function formatQty(qty: number, unit: string): string {
  if (unit === 'L') {
    if (qty < 1) return `${qty * 1000}ml`;
    return `${qty}L`;
  }
  if (unit === 'kg') {
    if (qty < 1) return `${qty * 1000}g`;
    return `${qty}kg`;
  }
  return `${qty} ${unit}`;
}

interface QtyPickerProps {
  product: Product;
  onConfirm: (qtyInBaseUnit: number, displayLabel: string) => void;
  onCancel: () => void;
}

export default function QtyPicker({ product, onConfirm, onCancel }: QtyPickerProps) {
  const [showKeypad, setShowKeypad] = useState(false);

  // Parse quickQtys from the product (comma-separated numbers)
  const quickQtys: number[] = (product.quickQtys ?? '')
    .split(',')
    .map((s) => parseFloat(s.trim()))
    .filter((n) => !isNaN(n) && n > 0);

  function handleQuick(qty: number) {
    const label = formatQty(qty, product.unit);
    onConfirm(qty, label);
  }

  if (showKeypad) {
    return (
      <NumericKeypad
        productName={product.printName ?? product.name}
        baseUnit={product.unit}
        price={product.price}
        onConfirm={onConfirm}
        onCancel={() => setShowKeypad(false)}
      />
    );
  }

  return (
    <div className="qty-picker-overlay" onClick={onCancel}>
      <div className="qty-picker" onClick={(e) => e.stopPropagation()}>
        <div className="qty-picker-title">{product.printName ?? product.name}</div>
        <div className="qty-picker-sub">
          ₹{product.price}/{product.unit} &nbsp;·&nbsp; Stock: {product.stockQty}{product.unit}
        </div>

        {quickQtys.length > 0 ? (
          <>
            <div className="qty-quick-grid">
              {quickQtys.map((q) => (
                <button
                  key={q}
                  className="qty-quick-btn"
                  onClick={() => handleQuick(q)}
                >
                  {formatQty(q, product.unit)}
                  <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>
                    ₹{(q * product.price).toFixed(2)}
                  </div>
                </button>
              ))}
              <button
                className="qty-quick-btn"
                style={{ gridColumn: quickQtys.length % 3 === 0 ? 'span 3' : 'auto' }}
                onClick={() => setShowKeypad(true)}
              >
                Custom…
              </button>
            </div>
          </>
        ) : (
          // No quick qtys configured — go straight to keypad layout inline
          <NumericKeypad
            productName={product.printName ?? product.name}
            baseUnit={product.unit}
            price={product.price}
            onConfirm={onConfirm}
            onCancel={onCancel}
          />
        )}

        <button
          className="btn btn-sm btn-secondary"
          style={{ width: '100%', marginTop: 4 }}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
