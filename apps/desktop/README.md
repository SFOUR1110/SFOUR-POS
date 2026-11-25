# SFOUR — Desktop App

Electron + React + Vite desktop client for SFOUR POS.

## What's here (Phase 1)

- **Counter setup screen** — auto-detects the PC's hostname, registers it as a
  counter with the server, and remembers it locally (per machine).
- **Login screen** — shows the registered counter name; owner logs in with a
  password, cashier with a PIN.
- **Dashboard** — the top bar shows the counter name on every screen. This is
  the Phase 1 "done when": each PC logs in and sees its counter name.
- **Settings screen** (owner only) — shop details, printer name, paper size,
  currency symbol, receipt footer.

## Run in development

From the **repo root** (recommended — it's a workspace):

```bash
# 1. Start the API server (separate terminal)
npm run server

# 2. Start the desktop app (Electron window + Vite)
npm run desktop
```

Or just the web renderer in a browser (no Electron window):

```bash
npm run desktop:web   # open http://localhost:5173
```

> On Windows with Avast, if any npm/electron step throws a certificate error,
> set `NODE_OPTIONS=--use-system-ca` first (run `setx NODE_OPTIONS "--use-system-ca"` once).

## First launch flow

1. App opens on **Counter Setup** (no counter saved yet).
2. Hostname is auto-filled. Give the counter a name, confirm the server address
   (`http://localhost:4000` by default), click **Register counter**.
3. On the **Login** screen you'll see the counter name. Sign in:
   - Owner: `owner` / `owner123`
   - Cashier: `cashier1` / `1234`
4. The **Dashboard** opens with the counter name in the top bar.
5. As owner, open **Settings** to edit shop/printer/paper-size config.

## Two-PC setup

- Each PC registers once with its own hostname → its own counter row.
- Point both at the same server address (the PC running `npm run server`),
  e.g. `http://192.168.1.10:4000` on the LAN.
- Each PC remembers its counter via a local config file in the Electron
  `userData` folder (`counter-config.json`).

## Build

```bash
npm run build:desktop      # type-check + vite build + compile electron
```

## Structure

```
electron/        Electron main process + preload bridge
src/
  api/           axios client + typed endpoints
  store/         zustand auth + theme stores
  screens/       CounterSetup, Login, AppShell, Dashboard, Settings
    LiveStock, StockLedger, PurchaseEntry, MilkCollection
    masters/   Categories, Products, Suppliers, Farmers
  App.tsx        HashRouter + route guard
```

## Phase 2 — Masters, Stock & Procurement

Added screens (sidebar navigation):

- **Live Stock** — current quantities, low-stock highlighted.
- **Stock Ledger** — every movement (PURCHASE, SALE, WASTAGE, ADJUSTMENT,
  MILK_COLLECTION), filterable by type.
- **Purchase Entry** — pick supplier, add product lines, save → stock goes up
  and a ledger row is written per item (atomic transaction).
- **Milk Collection** — fast farmer-milk entry; auto-calculates amount from
  rate, and feeds the sellable raw-milk product's stock (the "Loose Milk /
  Suta" product flagged `isRawMilk`).
- **Masters** (owner): Categories (editable table), Products (with short print
  name + raw-milk flag), Suppliers, Farmers.

### Theme

Light theme is the default; a toggle in the top bar switches to dark. The
choice is saved to localStorage and applied via a `data-theme` attribute.
