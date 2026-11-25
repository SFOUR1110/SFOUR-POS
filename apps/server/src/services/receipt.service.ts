import { prisma } from '../utils/prisma';

export interface ReceiptSettings {
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  shopGstin: string;
  currencySymbol: string;
  footerNote: string;
}

export interface PrintProfile {
  id: number;
  name: string;
  paperWidthMm: number;
  charsPerLine: number;
  autoCut: boolean;
  openDrawer: boolean;
  fontScale: number;
  showLogo: boolean;
  showGstin: boolean;
  showTokenSlip: boolean;
  headerText: string | null;
  footerText: string | null;
  isDefault: boolean;
}

export interface ReceiptLine {
  type: 'HEADER' | 'DIVIDER' | 'ITEM' | 'SUBTOTAL' | 'DISCOUNT' | 'TOTAL' | 'PAYMENT' | 'CHANGE' | 'FOOTER' | 'BLANK' | 'TOKEN';
  text?: string;
  left?: string;
  right?: string;
  bold?: boolean;
  center?: boolean;
  double?: boolean; // double height/width for totals
}

export interface RenderedReceipt {
  lines: ReceiptLine[];
  tokenLines: ReceiptLine[];
  profile: PrintProfile;
  billNo: string;
  tokenNo: number | null;
}

/** Fetch settings as a flat record. */
async function getSettings(): Promise<ReceiptSettings> {
  const rows = await prisma.setting.findMany();
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value ?? '']));
  return {
    shopName: m['shopName'] ?? 'My Dairy Shop',
    shopAddress: m['shopAddress'] ?? '',
    shopPhone: m['shopPhone'] ?? '',
    shopGstin: m['shopGstin'] ?? '',
    currencySymbol: m['currencySymbol'] ?? '₹',
    footerNote: m['footerNote'] ?? 'Thank you, visit again!',
  };
}

/** Get the active print profile (default or by id). */
export async function getActivePrintProfile(profileId?: number): Promise<PrintProfile | null> {
  if (profileId) {
    return prisma.printProfile.findUnique({ where: { id: profileId } }) as Promise<PrintProfile | null>;
  }
  return prisma.printProfile.findFirst({
    where: { isDefault: true, isActive: true },
  }) as Promise<PrintProfile | null>;
}

function pad(left: string, right: string, width: number): string {
  const space = width - left.length - right.length;
  return space > 0 ? left + ' '.repeat(space) + right : left.slice(0, width - right.length - 1) + ' ' + right;
}

function center(text: string, width: number): string {
  const pad = Math.max(0, Math.floor((width - text.length) / 2));
  return ' '.repeat(pad) + text;
}

function divider(width: number, char = '-'): string {
  return char.repeat(width);
}

/**
 * Renders a bill into structured receipt lines based on the print profile.
 * This is the single place that knows about formatting — change it here to
 * change how all receipts look.
 */
export async function renderReceipt(billId: number, profileId?: number): Promise<RenderedReceipt> {
  const bill = await prisma.bill.findUnique({
    where: { id: billId },
    include: {
      items: { include: { product: { select: { name: true, printName: true, unit: true } } } },
      payments: true,
      customer: { select: { name: true, phone: true } },
      counter: { select: { name: true } },
      user: { select: { name: true } },
    },
  });

  if (!bill) throw new Error('Bill not found');

  const settings = await getSettings();
  const profile = await getActivePrintProfile(profileId);
  if (!profile) throw new Error('No print profile configured. Add one in Settings → Print Profiles.');

  const W = profile.charsPerLine;
  const sym = settings.currencySymbol;

  const lines: ReceiptLine[] = [];

  // ── Header ──────────────────────────────────────────────────────
  lines.push({ type: 'HEADER', text: center(settings.shopName, W), bold: true, center: true });
  if (settings.shopAddress) lines.push({ type: 'HEADER', text: center(settings.shopAddress, W), center: true });
  if (settings.shopPhone) lines.push({ type: 'HEADER', text: center(`Ph: ${settings.shopPhone}`, W), center: true });
  if (profile.showGstin && settings.shopGstin) {
    lines.push({ type: 'HEADER', text: center(`GSTIN: ${settings.shopGstin}`, W), center: true });
  }
  if (profile.headerText) {
    for (const l of profile.headerText.split('\n')) {
      lines.push({ type: 'HEADER', text: center(l, W), center: true });
    }
  }

  lines.push({ type: 'DIVIDER', text: divider(W) });

  // ── Bill meta ────────────────────────────────────────────────────
  const dateStr = new Date(bill.createdAt).toLocaleString('en-IN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
  lines.push({ type: 'HEADER', left: `Bill: ${bill.billNo}`, right: `Token: ${bill.tokenNo ?? '—'}` });
  lines.push({ type: 'HEADER', text: dateStr, center: true });
  if (bill.customer) lines.push({ type: 'HEADER', left: `Customer: ${bill.customer.name}`, right: bill.customer.phone ?? '' });
  lines.push({ type: 'HEADER', left: `Counter: ${bill.counter.name}`, right: `Cashier: ${bill.user.name}` });

  lines.push({ type: 'DIVIDER', text: divider(W) });
  lines.push({ type: 'ITEM', left: 'Item', right: 'Qty  Rate  Amount', bold: true });
  lines.push({ type: 'DIVIDER', text: divider(W, '-') });

  // ── Items ────────────────────────────────────────────────────────
  // Get business type setting to decide if MRP/HSN should show
  const bizSetting = await prisma.setting.findUnique({ where: { key: 'businessType' } });
  const isSuper = bizSetting?.value === 'SUPERMARKET';

  for (const item of bill.items) {
    const displayName = item.product.printName ?? item.product.name;
    const unit = item.product.unit;
    const qtyStr = `${item.qty}${unit}`;
    const rateStr = `${item.unitPrice}`;
    const amtStr = `${sym}${item.subtotal.toFixed(2)}`;
    const nameW = W - qtyStr.length - rateStr.length - amtStr.length - 3;
    const name = displayName.length > nameW ? displayName.slice(0, nameW - 1) + '…' : displayName;
    lines.push({ type: 'ITEM', left: name, right: `${qtyStr} ${rateStr} ${amtStr}` });

    // Show MRP and HSN on supermarket receipts if the product has them
    const pAny = item.product as Record<string, unknown>;
    if (isSuper) {
      if (pAny['mrp'] && Number(pAny['mrp']) > 0) {
        lines.push({ type: 'ITEM', text: `  MRP: ${sym}${Number(pAny['mrp']).toFixed(2)}`, center: false });
      }
      if (pAny['hsnCode']) {
        lines.push({ type: 'ITEM', text: `  HSN: ${pAny['hsnCode']}`, center: false });
      }
    }
  }

  lines.push({ type: 'DIVIDER', text: divider(W) });

  // ── Totals ───────────────────────────────────────────────────────
  lines.push({ type: 'SUBTOTAL', left: 'Subtotal', right: `${sym}${bill.subtotal.toFixed(2)}` });
  if (bill.discount > 0) {
    lines.push({ type: 'DISCOUNT', left: 'Discount', right: `-${sym}${bill.discount.toFixed(2)}` });
  }
  lines.push({ type: 'TOTAL', left: 'TOTAL', right: `${sym}${bill.total.toFixed(2)}`, bold: true, double: true });

  lines.push({ type: 'DIVIDER', text: divider(W) });

  // ── Payments ─────────────────────────────────────────────────────
  for (const pay of bill.payments) {
    lines.push({ type: 'PAYMENT', left: pay.method, right: `${sym}${pay.amount.toFixed(2)}` });
  }
  const totalPaid = bill.payments.reduce((s, p) => s + p.amount, 0);
  const change = Math.max(0, totalPaid - bill.total);
  if (change > 0) {
    lines.push({ type: 'CHANGE', left: 'Change', right: `${sym}${change.toFixed(2)}` });
  }

  lines.push({ type: 'DIVIDER', text: divider(W) });

  // ── Footer ───────────────────────────────────────────────────────
  lines.push({ type: 'FOOTER', text: center(settings.footerNote, W), center: true });
  if (profile.footerText) {
    for (const l of profile.footerText.split('\n')) {
      lines.push({ type: 'FOOTER', text: center(l, W), center: true });
    }
  }
  lines.push({ type: 'BLANK', text: '' });

  // Short token for the customer. The bill above already has the shop, date, and items.
  const tokenLines: ReceiptLine[] = [];
  if (profile.showTokenSlip && bill.tokenNo) {
    tokenLines.push({ type: 'TOKEN', text: `TOKEN ${bill.tokenNo}`, bold: true, center: true });
    tokenLines.push({ type: 'TOKEN', left: bill.billNo, right: `${sym}${bill.total.toFixed(2)}` });
  }

  return {
    lines,
    tokenLines,
    profile,
    billNo: bill.billNo,
    tokenNo: bill.tokenNo,
  };
}

/**
 * Renders an A4 HTML invoice for a bill.
 * The returned HTML string is sent to Electron's webContents.printToPDF().
 */
export async function renderA4Invoice(billId: number): Promise<string> {
  const bill = await prisma.bill.findUnique({
    where: { id: billId },
    include: {
      items: { include: { product: { select: { name: true, printName: true, unit: true } } } },
      payments: true,
      customer: { select: { name: true, phone: true, address: true } },
      counter: { select: { name: true } },
      user: { select: { name: true } },
    },
  });
  if (!bill) throw new Error('Bill not found');

  const settings = await getSettings();
  const dateStr = new Date(bill.createdAt).toLocaleString('en-IN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });

  // Check GST settings
  const gstEnabled = (await prisma.setting.findUnique({ where: { key: 'gstEnabled' } }))?.value === 'true';
  const gstRate = parseFloat((await prisma.setting.findUnique({ where: { key: 'gstRate' } }))?.value ?? '5');
  const sym = settings.currencySymbol;

  let gstLines = '';
  if (gstEnabled && bill.total > 0) {
    const gstAmount = Math.round((bill.total * gstRate / (100 + gstRate)) * 100) / 100;
    const halfGst = Math.round(gstAmount / 2 * 100) / 100;
    gstLines = `
      <tr><td colspan="3" style="text-align:right">CGST (${gstRate / 2}%)</td><td>${sym}${halfGst}</td></tr>
      <tr><td colspan="3" style="text-align:right">SGST (${gstRate / 2}%)</td><td>${sym}${halfGst}</td></tr>`;
  }

  const itemRows = bill.items.map((it, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${it.product.printName ?? it.product.name}</td>
      <td style="text-align:right">${it.qty} ${it.product.unit}</td>
      <td style="text-align:right">${sym}${it.unitPrice.toFixed(2)}</td>
      <td style="text-align:right">${sym}${it.subtotal.toFixed(2)}</td>
    </tr>`).join('');

  const payRows = bill.payments.map((p) =>
    `<tr><td colspan="4" style="text-align:right">${p.method}</td><td style="text-align:right">${sym}${p.amount.toFixed(2)}</td></tr>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  body { font-family: Arial, sans-serif; font-size: 12px; margin: 20mm; color: #111; }
  h1 { font-size: 20px; margin: 0; }
  .sub { color: #555; font-size: 11px; }
  .header { display: flex; justify-content: space-between; margin-bottom: 16px; }
  .bill-meta { font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  th { border-bottom: 2px solid #333; padding: 6px 4px; text-align: left; font-size: 11px; }
  td { border-bottom: 1px solid #ddd; padding: 5px 4px; }
  .total-row td { font-weight: bold; border-top: 2px solid #333; border-bottom: 2px solid #333; }
  .footer { text-align: center; margin-top: 24px; font-size: 11px; color: #555; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
<div class="header">
  <div>
    <h1>${settings.shopName}</h1>
    <div class="sub">${settings.shopAddress}</div>
    <div class="sub">Ph: ${settings.shopPhone}</div>
    ${settings.shopGstin ? `<div class="sub">GSTIN: ${settings.shopGstin}</div>` : ''}
  </div>
  <div style="text-align:right">
    <div style="font-size:18px;font-weight:bold">INVOICE</div>
    <div class="sub">Bill: <b>${bill.billNo}</b></div>
    <div class="sub">Token: ${bill.tokenNo ?? '—'}</div>
    <div class="sub">${dateStr}</div>
  </div>
</div>

<div class="bill-meta">
  <b>Counter:</b> ${bill.counter.name} &nbsp; <b>Cashier:</b> ${bill.user.name}
  ${bill.customer ? `<br><b>Customer:</b> ${bill.customer.name}${bill.customer.phone ? ` | ${bill.customer.phone}` : ''}` : ''}
</div>

<table>
  <thead>
    <tr>
      <th>#</th><th>Item</th><th style="text-align:right">Qty</th>
      <th style="text-align:right">Rate</th><th style="text-align:right">Amount</th>
    </tr>
  </thead>
  <tbody>
    ${itemRows}
  </tbody>
  <tfoot>
    ${bill.discount > 0 ? `<tr><td colspan="4" style="text-align:right">Discount</td><td style="text-align:right">-${sym}${bill.discount.toFixed(2)}</td></tr>` : ''}
    ${gstLines}
    <tr class="total-row">
      <td colspan="4" style="text-align:right">TOTAL</td>
      <td style="text-align:right">${sym}${bill.total.toFixed(2)}</td>
    </tr>
    ${payRows}
  </tfoot>
</table>

<div class="footer">
  ${settings.footerNote}<br>
  Powered by SFOUR POS
</div>
</body>
</html>`;
}
