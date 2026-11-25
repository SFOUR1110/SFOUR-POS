import { api, unwrap } from './client';

export interface Counter {
  id: number;
  name: string;
  pcIdentifier: string;
  isActive: boolean;
}

export interface User {
  id: number;
  username: string;
  name: string;
  role: 'OWNER' | 'CASHIER';
  counterId: number;
}

export interface LoginResult {
  token: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
}

export interface ShopSettings {
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  shopGstin: string;
  printerName: string;
  paperSize: string;
  currencySymbol: string;
  footerNote: string;
  businessType?: string;
  gstEnabled?: string;
  gstRate?: string;
  gstType?: string;
}

// ── Counters ──────────────────────────────────────────────────────
export function registerCounter(pcIdentifier: string, preferredName?: string) {
  return unwrap<Counter>(
    api.post('/api/counters/register', { pcIdentifier, preferredName })
  );
}

export function listCounters() {
  return unwrap<Counter[]>(api.get('/api/counters'));
}

export function getCounter(id: number) {
  return unwrap<Counter>(api.get(`/api/counters/${id}`));
}

// ── Auth ──────────────────────────────────────────────────────────
export function login(username: string, credential: string, counterId: number) {
  return unwrap<LoginResult>(
    api.post('/api/auth/login', { username, credential, counterId })
  );
}

export function logout() {
  return unwrap<null>(api.post('/api/auth/logout'));
}

// ── Settings ──────────────────────────────────────────────────────
export function getSettings() {
  return unwrap<ShopSettings>(api.get('/api/settings'));
}

export function updateSettings(updates: Partial<ShopSettings>) {
  return unwrap<ShopSettings>(api.put('/api/settings', updates));
}

// ════════════════════════════════════════════════════════════════
// Phase 2 — Masters, Stock & Procurement
// ════════════════════════════════════════════════════════════════

export interface Category {
  id: number;
  name: string;
  isActive: boolean;
}

export interface Product {
  id: number;
  name: string;
  printName: string | null;
  category: string;
  categoryId: number | null;
  unit: string;
  price: number;
  stockQty: number;
  lowStockAt: number;
  isRawMilk: boolean;
  isActive: boolean;
  quickQtys?: string | null;
  // Supermarket / barcode fields
  barcode?: string | null;
  mrp?: number | null;
  hsnCode?: string | null;
  taxSlab?: string | null;
  isBarcoded?: boolean;
}

export interface Supplier {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  balance: number;
  isActive: boolean;
}

export interface Farmer {
  id: number;
  name: string;
  phone: string | null;
  village: string | null;
  ratePerLitre: number;
  balance: number;
  isActive: boolean;
}

export interface LiveStockRow {
  id: number;
  name: string;
  unit: string;
  stockQty: number;
  lowStockAt: number;
  isLow: boolean;
  price: number;
}

export interface StockLedgerRow {
  id: number;
  productId: number;
  type: 'PURCHASE' | 'SALE' | 'WASTAGE' | 'ADJUSTMENT' | 'MILK_COLLECTION';
  qtyChange: number;
  balanceAfter: number;
  refType: string | null;
  refId: number | null;
  note: string | null;
  createdAt: string;
  product: { name: string; unit: string };
}

export interface PurchaseItemInput {
  productId: number;
  qty: number;
  costPrice: number;
  sellingPrice?: number;
  gstRate?: number;
}

export interface PurchaseLine {
  id: number;
  productId: number;
  qty: number;
  costPrice: number;
  subtotal: number;
  sellingPrice: number;
  gstRate: number;
  gstAmount: number;
  product: { id: number; name: string; unit: string; price: number };
}

export interface PurchaseRecord {
  id: number;
  invoiceNo: string | null;
  supplierId: number;
  total: number;
  gstAmount: number;
  invoiceTotal: number;
  notes: string | null;
  createdAt: string;
  supplier: { id: number; name: string };
  items: PurchaseLine[];
}

// ── Categories ────────────────────────────────────────────────────
export function listCategories() {
  return unwrap<Category[]>(api.get('/api/categories'));
}
export function createCategory(name: string) {
  return unwrap<Category>(api.post('/api/categories', { name }));
}
export function updateCategory(id: number, data: Partial<Category>) {
  return unwrap<Category>(api.put(`/api/categories/${id}`, data));
}

// ── Products ──────────────────────────────────────────────────────
export function listProducts(search?: string) {
  return unwrap<Product[]>(
    api.get('/api/products', { params: search ? { search } : {} })
  );
}
export function lookupProduct(params: { barcode?: string; q?: string }) {
  return unwrap<Product>(api.get('/api/products/lookup', { params }));
}
export function createProduct(data: Partial<Product>) {
  return unwrap<Product>(api.post('/api/products', data));
}
export function updateProduct(id: number, data: Partial<Product>) {
  return unwrap<Product>(api.put(`/api/products/${id}`, data));
}

// ── Customers ─────────────────────────────────────────────────────
export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  balance: number;
  isActive: boolean;
}

export interface CustomerBill {
  id: number;
  billNo: string;
  total: number;
  createdAt: string;
  payments: Array<{ method: string; amount: number }>;
}

export interface CustomerDetail extends Customer {
  bills: CustomerBill[];
}

export function listCustomers(search?: string) {
  return unwrap<Customer[]>(
    api.get('/api/customers', { params: search ? { search } : {} })
  );
}
export function getCustomer(id: number) {
  return unwrap<CustomerDetail>(api.get(`/api/customers/${id}`));
}
export function createCustomer(data: { name: string; phone?: string; address?: string }) {
  return unwrap<Customer>(api.post('/api/customers', data));
}
export function updateCustomer(id: number, data: { name?: string; phone?: string; address?: string }) {
  return unwrap<Customer>(api.put(`/api/customers/${id}`, data));
}

// ── Suppliers ─────────────────────────────────────────────────────
export function listSuppliers(search?: string) {
  return unwrap<Supplier[]>(
    api.get('/api/suppliers', { params: search ? { search } : {} })
  );
}
export function createSupplier(data: Partial<Supplier>) {
  return unwrap<Supplier>(api.post('/api/suppliers', data));
}
export function updateSupplier(id: number, data: Partial<Supplier>) {
  return unwrap<Supplier>(api.put(`/api/suppliers/${id}`, data));
}

// ── Farmers ───────────────────────────────────────────────────────
export function listFarmers(search?: string) {
  return unwrap<Farmer[]>(
    api.get('/api/farmers', { params: search ? { search } : {} })
  );
}
export function createFarmer(data: Partial<Farmer>) {
  return unwrap<Farmer>(api.post('/api/farmers', data));
}
export function updateFarmer(id: number, data: Partial<Farmer>) {
  return unwrap<Farmer>(api.put(`/api/farmers/${id}`, data));
}

// ── Purchases ─────────────────────────────────────────────────────
export function createPurchase(data: {
  supplierId: number;
  invoiceNo?: string;
  notes?: string;
  items: PurchaseItemInput[];
}) {
  return unwrap<PurchaseRecord>(api.post('/api/purchases', data));
}
export function listPurchases(params?: { supplierId?: number; from?: string; to?: string; invoice?: string }) {
  return unwrap<PurchaseRecord[]>(api.get('/api/purchases', { params }));
}
export function getPurchase(id: number) {
  return unwrap<PurchaseRecord>(api.get(`/api/purchases/${id}`));
}

// ── Milk collections ──────────────────────────────────────────────
export function createMilkCollection(data: {
  farmerId: number;
  qtyLitres: number;
  fatPercent?: number;
  ratePerLitre?: number;
  shift?: 'AM' | 'PM';
  productId?: number;
  notes?: string;
}) {
  return unwrap<unknown>(api.post('/api/milk-collections', data));
}
export function listMilkCollections() {
  return unwrap<unknown[]>(api.get('/api/milk-collections'));
}

// ── Stock ─────────────────────────────────────────────────────────
export function getLiveStock() {
  return unwrap<LiveStockRow[]>(api.get('/api/stock/live'));
}
export function getStockLedger(params?: { productId?: number; type?: string }) {
  return unwrap<StockLedgerRow[]>(api.get('/api/stock/ledger', { params }));
}
export function recordWastage(productId: number, qty: number, reason: string) {
  return unwrap<unknown>(api.post('/api/stock/wastage', { productId, qty, reason }));
}
export function adjustStock(productId: number, adjustment: number, reason: string) {
  return unwrap<unknown>(
    api.post('/api/stock/adjust', { productId, adjustment, reason })
  );
}

// ════════════════════════════════════════════════════════════════
// Phase 3 — Billing, Shifts, Print Profiles
// ════════════════════════════════════════════════════════════════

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
  isActive: boolean;
}

export interface ReceiptLine {
  type: string;
  text?: string;
  left?: string;
  right?: string;
  bold?: boolean;
  center?: boolean;
  double?: boolean;
}

export interface RenderedReceipt {
  lines: ReceiptLine[];
  tokenLines: ReceiptLine[];
  profile: PrintProfile;
  billNo: string;
  tokenNo: number | null;
}

export interface Shift {
  id: number;
  counterId: number;
  userId: number;
  openedAt: string;
  closedAt: string | null;
  openingCash: number;
  closingCash: number | null;
  totalSales: number;
  user?: { name: string };
}

export interface BillResult {
  id: number;
  billNo: string;
  tokenNo: number;
  total: number;
  change: number;
}

export interface BillItemInput {
  productId: number;
  qty: number;
  unitPrice: number;
}

export interface PaymentInput {
  method: 'CASH' | 'UPI' | 'CREDIT';
  amount: number;
}

export interface Bill {
  id: number;
  billNo: string;
  tokenNo: number | null;
  status: string;
  subtotal: number;
  discount: number;
  total: number;
  note: string | null;
  printCount: number;
  createdAt: string;
  customer: { id?: number; name: string; phone: string | null } | null;
  items: Array<{
    id: number;
    qty: number;
    unitPrice: number;
    subtotal: number;
    product: { name: string; printName: string | null; unit: string };
  }>;
  payments: Array<{ method: string; amount: number }>;
}

// ── Print Profiles ────────────────────────────────────────────────
export function listPrintProfiles() {
  return unwrap<PrintProfile[]>(api.get('/api/print-profiles'));
}
export function createPrintProfile(data: Partial<PrintProfile>) {
  return unwrap<PrintProfile>(api.post('/api/print-profiles', data));
}
export function updatePrintProfile(id: number, data: Partial<PrintProfile>) {
  return unwrap<PrintProfile>(api.put(`/api/print-profiles/${id}`, data));
}

// ── Shifts ────────────────────────────────────────────────────────
export function getCurrentShift() {
  return unwrap<Shift | null>(api.get('/api/shifts/current'));
}
export function openShift(openingCash?: number) {
  return unwrap<Shift>(api.post('/api/shifts/open', { openingCash }));
}
export function closeShift(id: number, closingCash: number, notes?: string) {
  return unwrap<Shift>(api.post(`/api/shifts/${id}/close`, { closingCash, notes }));
}

// ── Bills ─────────────────────────────────────────────────────────
export function createBill(data: {
  counterId: number;
  shiftId?: number;
  customerId?: number;
  items: BillItemInput[];
  payments: PaymentInput[];
  discount?: number;
  note?: string;
}) {
  return unwrap<BillResult>(api.post('/api/bills', data));
}
export function holdBill(data: {
  counterId: number;
  shiftId?: number;
  customerId?: number;
  items: BillItemInput[];
  discount?: number;
  note?: string;
}) {
  return unwrap<Bill>(api.post('/api/bills/hold', data));
}
export function getHeldBills() {
  return unwrap<Bill[]>(api.get('/api/bills/held'));
}
export function discardHeldBill(id: number) {
  return unwrap<null>(api.delete(`/api/bills/${id}/hold`));
}
export function getBillReceipt(billId: number, profileId?: number) {
  return unwrap<RenderedReceipt>(
    api.get(`/api/bills/${billId}/receipt`, { params: profileId ? { profileId } : {} })
  );
}
export function markBillPrinted(billId: number) {
  return unwrap<{ printCount: number }>(api.patch(`/api/bills/${billId}/print-count`));
}
export function listBills(params?: { status?: string; counterId?: number }) {
  return unwrap<Bill[]>(api.get('/api/bills', { params }));
}

// ════════════════════════════════════════════════════════════════
// Phase 4 — Reports
// ════════════════════════════════════════════════════════════════

export interface CounterBreakdown {
  counterId: number;
  counterName: string;
  billCount: number;
  total: number;
}

export interface SummaryReport {
  from: string;
  to: string;
  billCount: number;
  totalSales: number;
  avgBill: number;
  cancelledCount: number;
  payments: { CASH: number; UPI: number; CREDIT: number };
  counters: CounterBreakdown[];
}

export interface DailyRow {
  date: string;
  billCount: number;
  total: number;
  cash: number;
  upi: number;
  credit: number;
}

export interface MonthlyRow {
  month: string;
  billCount: number;
  total: number;
}

export interface CategorySalesRow {
  category: string;
  qtyTotal: number;
  revenue: number;
  pct: number;
}

export interface ProductSalesRow {
  productId: number;
  productName: string;
  category: string;
  unit: string;
  qtyTotal: number;
  revenue: number;
}

export interface StockReportRow {
  productId: number;
  name: string;
  category: string;
  unit: string;
  stockQty: number;
  lowStockAt: number;
  price: number;
  stockValue: number;
  status: 'OK' | 'LOW' | 'OUT';
  lastMovement: string | null;
}

export interface StockReportData {
  rows: StockReportRow[];
  totalValue: number;
  lowCount: number;
  outCount: number;
}

export interface DashboardReport {
  date: string;
  totalSales: number;
  billCount: number;
  avgBill: number;
  counters: CounterBreakdown[];
  payments: { CASH: number; UPI: number; CREDIT: number };
  topProducts: Array<{ productId: number; name: string; qtyTotal: number; revenue: number }>;
  lowStock: Array<{ id: number; name: string; unit: string; stockQty: number; lowStockAt: number }>;
}

export interface VerifyResult {
  allMatch: boolean;
  counters: Array<{
    counterId: number;
    counterName: string;
    billCount: number;
    sumOfBills: number;
    reportTotal: number;
    match: boolean;
  }>;
}

// ── Report fetchers ───────────────────────────────────────────────
export function getDashboardReport(date?: string) {
  return unwrap<DashboardReport>(
    api.get('/api/reports/dashboard', { params: date ? { date } : {} })
  );
}

export function getSummaryReport(params: { from?: string; to?: string; counterId?: number }) {
  return unwrap<SummaryReport>(api.get('/api/reports/summary', { params }));
}

export function getDailyReport(params: { from?: string; to?: string; counterId?: number }) {
  return unwrap<DailyRow[]>(api.get('/api/reports/daily', { params }));
}

export function getMonthlyReport(params: { year?: number; counterId?: number }) {
  return unwrap<MonthlyRow[]>(api.get('/api/reports/monthly', { params }));
}

export function getCategoryReport(params: { from?: string; to?: string; counterId?: number }) {
  return unwrap<CategorySalesRow[]>(api.get('/api/reports/by-category', { params }));
}

export function getProductReport(params: {
  from?: string; to?: string; counterId?: number; category?: string;
}) {
  return unwrap<ProductSalesRow[]>(api.get('/api/reports/by-product', { params }));
}

export function getStockReportData() {
  return unwrap<StockReportData>(api.get('/api/reports/stock'));
}

export function verifyCounterTotals(params?: { from?: string; to?: string }) {
  return unwrap<VerifyResult>(api.get('/api/reports/verify', { params }));
}

// ════════════════════════════════════════════════════════════════
// Phase 5 — Profit, Safety & Finance
// ════════════════════════════════════════════════════════════════

export interface ProfitProductRow {
  productId: number;
  productName: string;
  category: string;
  unit: string;
  qtySold: number;
  avgCostPrice: number;
  avgSellPrice: number;
  cogs: number;
  revenue: number;
  grossProfit: number;
  margin: number;
}

export interface ProfitReport {
  from: string;
  to: string;
  revenue: number;
  cogs: number;
  grossProfit: number;
  grossMargin: number;
  wastageValue: number;
  netProfit: number;
  purchaseTotal: number;
  purchaseCount: number;
  salesCount: number;
  cancelledCount: number;
  cancelledValue: number;
  products: ProfitProductRow[];
}

export interface CreditCustomer {
  id: number;
  name: string;
  phone: string | null;
  balance: number;
  bills: Array<{
    id: number;
    billNo: string;
    total: number;
    createdAt: string;
    payments: Array<{ method: string; amount: number }>;
  }>;
}

export interface CreditLedger {
  customers: CreditCustomer[];
  totalOutstanding: number;
}

export interface BackupInfo {
  filename: string;
  path: string;
  sizeBytes: number;
  createdAt: string;
}

// ── Profit ────────────────────────────────────────────────────────
export function getProfitReport(params: { from?: string; to?: string; counterId?: number }) {
  return unwrap<ProfitReport>(api.get('/api/reports/profit', { params }));
}

// ── Credit ledger ─────────────────────────────────────────────────
export function getCreditLedger() {
  return unwrap<CreditLedger>(api.get('/api/reports/credit-ledger'));
}

export function adjustCustomerBalance(id: number, adjustment: number, reason: string) {
  return unwrap<unknown>(api.patch(`/api/customers/${id}/balance`, { adjustment, reason }));
}

// ── Admin / backup ────────────────────────────────────────────────
export function triggerBackup() {
  return unwrap<BackupInfo>(api.post('/api/admin/backup'));
}

export function listBackups() {
  return unwrap<BackupInfo[]>(api.get('/api/admin/backups'));
}

// ── Excel export (downloads as blob) ─────────────────────────────
export async function downloadExcel(params: { from?: string; to?: string; counterId?: number }) {
  const resp = await api.get('/api/reports/export/excel', {
    params,
    responseType: 'arraybuffer',
  });
  return resp.data as ArrayBuffer;
}

// ── A4 invoice HTML ───────────────────────────────────────────────
export async function getA4Invoice(billId: number): Promise<string> {
  const resp = await api.get(`/api/bills/${billId}/a4`);
  return resp.data as string;
}

// ── Wizard helpers (no-auth) ──────────────────────────────────────
export function setupBulkCounters(counters: { name: string; billPrefix: string }[]) {
  return unwrap<Counter[]>(api.post('/api/counters/setup-bulk', { counters }));
}

/** Fetch counters without auth — used by wizard on counter-joining PCs */
export function listCountersPublic() {
  return unwrap<Counter[]>(api.get('/api/counters/list-public'));
}

/** Save shop/wizard settings — called after owner login on wizard final step */
export function saveWizardSettings(settings: Record<string, string>) {
  return unwrap<Record<string, string>>(api.put('/api/settings', settings));
}
