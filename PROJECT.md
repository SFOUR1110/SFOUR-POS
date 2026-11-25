# SFOUR — Project Document

SFOUR is a Windows desktop point-of-sale system for a shop that runs on a local network. One PC runs the API and the SQLite database. Each billing PC runs the desktop app, registers itself as a counter, and talks to that server over HTTP.

The same app can be set up as a general retail / kirana shop, a dairy, or a supermarket. Dairy-only screens (farmers, milk collection) and supermarket fields (barcode, MRP, HSN) turn on from the business type chosen at setup.

Version: **1.0.0**

---

## Technology stack

### Repository

| Layer | Choice |
| --- | --- |
| Layout | npm workspaces monorepo (`apps/*`, `packages/*`) |
| Language | TypeScript 5.7 |
| Package manager | npm |

Workspaces:

| Package | Path | Role |
| --- | --- | --- |
| `@sfour/desktop` | `apps/desktop` | Electron desktop client |
| `@sfour/server` | `apps/server` | REST API and database |
| `@sfour/shared` | `packages/shared` | Shared TypeScript types |

### Desktop app

| Piece | Library |
| --- | --- |
| Shell | Electron 33 |
| UI | React 18 |
| Bundler | Vite 6 |
| Routing | React Router 6 (`HashRouter`) |
| Client state | Zustand (auth, theme, sidebar, business type) |
| HTTP | Axios |
| Thermal printing | `node-thermal-printer` (ESC/POS) |
| Installer | electron-builder (`com.sfour.app`) |

The Electron main process stores the counter and server address in a local config file, prints receipts, exports PDF reports, and saves files through a native save dialog. The renderer never talks to the printer or the filesystem directly; it uses a preload bridge (`window.desktop`).

### API server

| Piece | Library |
| --- | --- |
| Runtime | Node.js |
| HTTP | Express 4 |
| Database | SQLite via Prisma 5 |
| Passwords | bcrypt |
| Sessions | JWT access token + refresh token |
| Validation | express-validator |
| Security headers | Helmet |
| Cross-origin | CORS (localhost in development, no-origin for the packaged app) |
| Rate limits | express-rate-limit (login and general API) |
| Logging | Winston + Morgan |
| Excel export | ExcelJS |
| Config | dotenv |

The server listens on `0.0.0.0:4000` so other counters on the LAN can reach it. A nightly SQLite backup runs while the server is up, and the owner can also take a backup from Settings. Up to 30 backup files are kept.

### Shared types

`packages/shared` defines roles (`OWNER`, `CASHIER`), payment methods (`CASH`, `UPI`, `CREDIT`), bill status, and the login request/response shapes used by both apps.

---

## How the pieces fit

```
Billing PC (Electron + React)
        │  HTTP + JWT
        ▼
API server (Express)  ──►  SQLite (Prisma)
        │
        └── nightly + manual .db backups
```

- First launch opens a setup wizard. The main PC creates counters. Extra PCs join an existing counter.
- Each PC remembers its counter id, counter name, and API address.
- Login is tied to that counter. The owner uses a password. A cashier uses a 4–6 digit PIN.
- Bills, stock, and reports are stored on the server, so every counter sees the same data.

---

## Business types

Chosen in the setup wizard and changeable later in Settings.

| Type | What it adds |
| --- | --- |
| General retail / kirana | Billing, stock, purchases, customers, reports |
| Dairy | Everything above, plus farmers and milk collection |
| Supermarket | Barcode lookup, MRP, HSN code, GST slab, and scan-to-add products |

---

## Roles

| Role | Access |
| --- | --- |
| Owner | Every screen, including masters, settings, print profiles, backups, user management, stock adjustments, and customer balance corrections |
| Cashier | Billing, dashboard, stock views, purchases, milk collection (dairy), customers, and reports |

Owner-only API routes are blocked with a role check, not only hidden in the menu.

---

## Features

### Setup and counters

- Five-step first-launch wizard: welcome, business type, shop details, counters, finish.
- Main-PC mode creates one or more counters, each with a name and a bill prefix (for example `C1`).
- Join mode on a second PC lists counters already on the server and attaches this machine to one of them.
- Each counter has its own bill sequence and token sequence.
- The counter name stays in the top bar on every screen after login.

### Login and security

- Username plus password (owner) or PIN (cashier), always for a specific counter.
- Access token and refresh token, stored session rows, and logout that revokes the session.
- bcrypt hashes for passwords and PINs.
- Audit log of actions (login, logout, bill create, bill cancel, product edits, and similar).
- Login rate limit: 20 attempts per 15 minutes. General API limit: 300 requests per minute.
- Helmet security headers and request logging.

Seed accounts (development):

| Role | Username | Credential |
| --- | --- | --- |
| Owner | `owner` | `owner123` |
| Cashier | `cashier1` | PIN `1234` |
| Cashier | `cashier2` | PIN `5678` |

### Billing

- Product grid with search and category filter.
- Quantity picker and an on-screen numeric keypad. Products can store quick-pick quantities.
- USB barcode scanner: barcoded products are added as soon as the code is scanned; other products open the quantity picker.
- Cart with line quantity edits, discount, and clear-cart confirmation.
- Customer search and attach. Credit sales update the customer balance.
- Payment modes: cash, UPI, and credit. Cash shows change. Common note denominations (10, 20, 50, 100, 200, 500) can be tapped in. Split payment across methods is supported.
- Hold a bill and resume it later on the same counter. A held bill can be discarded.
- Shift: open with opening cash, close with closing cash and notes. Bills are linked to the open shift.
- Bill numbers are unique per counter (`C1-0001` style) with a token number for the slip.
- Cancel a bill with a reason. Cancellation is stored separately and stock is reversed.
- Sidebar collapses while the billing screen is open so the cart has more room.

### Receipts and printing

- Print profiles: paper width, characters per line, auto paper cut, cash drawer, font scale, logo flag, GSTIN line, token slip, extra header and footer, and a default profile. Built-in sizes cover 58 mm, 80 mm, and A4.
- Thermal receipt is rendered as lines and sent to the named Windows printer. If that printer is missing, the app falls back and reports a warning.
- Optional separate token slip.
- A4 invoice HTML for a bill, suitable for a full-page print.
- Each print increments the bill’s print count.

### Products, categories, and stock

- Categories: create, rename, activate or deactivate.
- Products: name, short print name, category, unit (`L`, `kg`, `pcs`, `g`, and similar), selling price, opening stock, low-stock level, raw-milk flag, quick quantities, barcode, MRP, HSN code, GST slab, and barcoded flag.
- Search, barcode or name lookup, archive (soft delete), and owner stock adjustment with a reason.
- CSV export and CSV import of the product list (owner).
- Live stock screen highlights items at or below the low-stock level.
- Stock ledger records every movement: purchase, sale, wastage, manual adjustment, and milk collection. Each row stores the quantity change, the balance after the movement, and a link back to the source record.
- Wastage entry reduces stock and writes a ledger row.

### Purchases

- Purchase list with date, supplier, and invoice-number filters, plus totals for goods value, GST, and amount payable.
- New purchase: supplier, vendor invoice number, notes, and product lines with quantity, cost price, selling price, and GST rate.
- Saving a purchase increases stock and writes one ledger row per line in a single transaction.
- Purchase detail shows the saved invoice, including GST when it is turned on.
- Supplier balance tracks what the shop still owes.

### Dairy — farmers and milk collection

Shown only when the business type is Dairy.

- Farmer master: name, phone, village, rate per litre, and balance owed to the farmer.
- Milk collection: farmer, AM or PM shift, litres, fat percent, rate, and notes. Amount is calculated from litres and rate.
- Collected milk is added to the product marked as raw milk (loose milk / suta), and a `MILK_COLLECTION` ledger row is written.

### Customers and credit

- Customer master: name, phone, address, and outstanding balance (positive means the customer owes the shop).
- Search by name or phone. Customer detail shows past bills and payments.
- Record a payment against the balance, or (owner) adjust the balance with a reason.
- Credit ledger lists customers who still owe money and the shop-wide outstanding total.

### Reports

All sales reports can be filtered by date and, where it applies, by counter. Lists are paged. Reports can be exported to PDF from the desktop app. A combined Excel workbook (summary, daily, products, categories) can be downloaded from the API.

| Report | What it shows |
| --- | --- |
| Dashboard | Today’s sales, bill count, average bill, sales by counter, payment split (cash / UPI / credit), top products, low-stock items, and a check that each counter’s bill total matches the report |
| Sales | Period summary, daily rows, monthly rows, cancelled bills, and payment split |
| Product sales | Quantity and revenue per product, with an optional category filter; category share of revenue |
| Profit | Revenue, cost of goods, gross profit and margin, wastage value, net profit, purchase totals, and a per-product margin table |
| Stock | On-hand quantity, stock value, status (OK / low / out), and last movement |

### Settings

Owner only. Four tabs:

- **Shop** — name, address, phone, GSTIN, currency symbol, receipt footer, business type.
- **Printer** — Windows printer name and paper size (58 mm, 80 mm, A4).
- **GST** — GST on or off, rate, and whether tax is included in the price.
- **Backup** — create a database copy now and see the list of saved backups.

### Appearance

- Light theme by default, dark theme from the top bar. The choice is saved in the browser storage of the app and applied with a `data-theme` attribute.
- Sidebar can be collapsed to icons.

---

## Data stored in SQLite

| Table | Purpose |
| --- | --- |
| Users | Owner and cashier accounts |
| Counters | Billing PCs, bill prefix, bill and token sequences |
| Sessions | JWT sessions |
| Shifts | Opening and closing cash per counter |
| Customers | Walk-in credit accounts |
| Categories, Products | Sellable items, including barcode and GST fields |
| Suppliers, Purchases, Purchase items | Inward stock and cost |
| Farmers, Milk collections | Dairy procurement |
| Stock ledger | Every quantity change |
| Bills, Bill items, Payments | Sales |
| Cancellations | Who cancelled a bill and why |
| Settings | Shop, printer, GST, and business type as key/value rows |
| Print profiles | Receipt layout |
| Audit logs | Who did what, and when |

The database file is `apps/server/prisma/dairy.db`. Backups are written under `apps/server/backups/` as `sfour-YYYY-MM-DD-HH-MM-SS.db`.

---

## API surface

Base URL: `http://localhost:4000`. Almost every route needs `Authorization: Bearer <token>`. Open routes are `/health`, counter registration, bulk counter setup, and the public counter list used by the wizard.

| Prefix | What it covers |
| --- | --- |
| `/health` | Server is up |
| `/api/auth` | Login, refresh, logout, current user |
| `/api/users` | Create and edit users (owner) |
| `/api/counters` | Register, list, create, update |
| `/api/settings` | Read and update shop settings |
| `/api/categories` | Category master |
| `/api/products` | Products, barcode lookup, CSV import/export, stock patch |
| `/api/customers` | Customers and balance adjustment |
| `/api/suppliers` | Supplier master |
| `/api/farmers` | Farmer master |
| `/api/purchases` | Create, list, and open a purchase |
| `/api/milk-collections` | Record and list milk collection |
| `/api/stock` | Live stock, ledger, wastage, adjustment |
| `/api/bills` | Create, hold, discard, list, receipt, A4 invoice, print count, cancel |
| `/api/shifts` | Current shift, open, close, list |
| `/api/print-profiles` | List, create, update |
| `/api/reports` | Dashboard, summary, daily, monthly, category, product, stock, profit, credit ledger, counter verify, Excel export |
| `/api/admin` | Create a backup, list backups (owner) |

---

## Desktop screens

| Route | Screen | Who |
| --- | --- | --- |
| `/wizard` | First-launch setup | Before login |
| `/setup` | Counter registration | Before login |
| `/login` | Sign in | Before login |
| `/` | Dashboard | Any signed-in user |
| `/billing` | New bill | Any |
| `/reports/sales` | Sales report | Any |
| `/reports/products` | Product sales | Any |
| `/reports/profit` | Profit report | Any |
| `/reports/stock` | Stock report | Any |
| `/stock/live` | Live stock | Any |
| `/stock/ledger` | Stock ledger | Any |
| `/customers`, `/customers/:id` | Customers | Any |
| `/credit-ledger` | Credit outstanding | Any |
| `/purchase`, `/purchase/new`, `/purchase/:id` | Purchases | Any |
| `/milk` | Milk collection | Any, dairy only |
| `/masters/categories` | Categories | Owner |
| `/masters/products` | Products | Owner |
| `/masters/suppliers` | Suppliers | Owner |
| `/masters/farmers` | Farmers | Owner, dairy only |
| `/print-profiles` | Print profiles | Owner |
| `/settings` | Shop, printer, GST, backup | Owner |

---

## Run it locally

From the repository root:

```bash
npm install
npm run server          # API on http://localhost:4000
npm run desktop         # Electron window + Vite
```

Browser-only UI (no Electron window, so printing and the local counter file are unavailable):

```bash
npm run desktop:web     # http://localhost:5173
```

Database commands, from `apps/server`:

```bash
npx prisma migrate dev
npx prisma db seed
npx prisma studio
```

Production-style builds:

```bash
npm run build:server
npm run build:desktop
```

Point every extra counter at the server PC, for example `http://192.168.1.10:4000`, during setup. Each machine keeps its own counter in the Electron user-data folder.
