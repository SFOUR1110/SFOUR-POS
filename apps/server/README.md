# SFOUR — Server

Node.js + Express + Prisma + SQLite API server for SFOUR POS.

## Setup

```bash
npm install
npx prisma migrate dev --name init
npx prisma db seed
npm run dev
```

Server starts on `http://localhost:4000`

---

## API Reference

All routes (except `/health` and `/api/counters/register`) require:
```
Authorization: Bearer <token>
```

---

### Health

| Method | Path      | Auth | Description        |
|--------|-----------|------|--------------------|
| GET    | /health   | No   | Server health check |

---

### Auth — `/api/auth`

| Method | Path            | Auth | Role | Description                    |
|--------|-----------------|------|------|--------------------------------|
| POST   | /login          | No   | —    | Login with username + credential |
| POST   | /refresh        | No   | —    | Refresh access token           |
| POST   | /logout         | Yes  | Any  | Revoke current session         |
| GET    | /me             | Yes  | Any  | Get current user info          |

**Login body:**
```json
{
  "username": "cashier1",
  "credential": "1234",
  "counterId": 1
}
```
Owner uses full password; cashier uses 4–6 digit PIN.

**Login response:**
```json
{
  "success": true,
  "data": {
    "token": "<jwt>",
    "refreshToken": "<jwt>",
    "expiresIn": 28800,
    "user": {
      "id": 1,
      "username": "owner",
      "name": "Shop Owner",
      "role": "OWNER",
      "counterId": 1
    }
  }
}
```

---

### Users — `/api/users` (Owner only)

| Method | Path       | Role  | Description          |
|--------|------------|-------|----------------------|
| GET    | /          | OWNER | List all users       |
| GET    | /:id       | OWNER | Get user by ID       |
| POST   | /          | OWNER | Create user          |
| PUT    | /:id       | OWNER | Update user          |

**Create cashier:**
```json
{
  "username": "cashier3",
  "name": "New Staff",
  "role": "CASHIER",
  "pin": "9999"
}
```

**Create owner:**
```json
{
  "username": "owner2",
  "name": "Second Owner",
  "role": "OWNER",
  "password": "securepass"
}
```

---

### Counters — `/api/counters`

| Method | Path        | Auth | Role  | Description                    |
|--------|-------------|------|-------|--------------------------------|
| GET    | /           | Yes  | Any   | List all counters              |
| GET    | /:id        | Yes  | Any   | Get counter by ID              |
| POST   | /           | Yes  | OWNER | Create counter                 |
| PUT    | /:id        | Yes  | OWNER | Update counter                 |
| POST   | /register   | No   | —     | Register PC on first launch    |

**Register counter (called by Electron on first boot):**
```json
{
  "pcIdentifier": "DESKTOP-ABC123",
  "preferredName": "Counter 1"
}
```

---

### Products — `/api/products`

| Method | Path           | Auth | Role  | Description              |
|--------|----------------|------|-------|--------------------------|
| GET    | /              | Yes  | Any   | List products            |
| GET    | /?search=milk  | Yes  | Any   | Search products          |
| GET    | /?lowStock=true| Yes  | Any   | Low stock products       |
| GET    | /:id           | Yes  | Any   | Get product by ID        |
| POST   | /              | Yes  | OWNER | Create product           |
| PUT    | /:id           | Yes  | OWNER | Update product           |
| PATCH  | /:id/stock     | Yes  | OWNER | Adjust stock qty         |
| DELETE | /:id           | Yes  | OWNER | Archive product          |

**Create product:**
```json
{
  "name": "Full Cream Milk",
  "category": "MILK",
  "unit": "L",
  "price": 60,
  "stockQty": 100,
  "lowStockAt": 20
}
```

Categories: `MILK | CURD | GHEE | GENERAL`

**Adjust stock:**
```json
{
  "adjustment": -5,
  "reason": "Sold offline"
}
```

---

### Customers — `/api/customers`

| Method | Path              | Auth | Role  | Description               |
|--------|-------------------|------|-------|---------------------------|
| GET    | /                 | Yes  | Any   | List customers            |
| GET    | /?search=amit     | Yes  | Any   | Search by name/phone      |
| GET    | /:id              | Yes  | Any   | Get customer + bill history |
| POST   | /                 | Yes  | Any   | Create customer           |
| PUT    | /:id              | Yes  | Any   | Update customer           |
| PATCH  | /:id/balance      | Yes  | OWNER | Manual balance adjustment |

**Balance adjustment:**
```json
{
  "adjustment": -500,
  "reason": "Customer paid cash for credit balance"
}
```
Positive = customer owes more, Negative = customer paying off credit.

---

### Settings — `/api/settings`

| Method | Path | Auth | Role  | Description                      |
|--------|------|------|-------|----------------------------------|
| GET    | /    | Yes  | Any   | Get shop/printer settings        |
| PUT    | /    | Yes  | OWNER | Update settings (shop, printer)  |

**Keys:** `shopName`, `shopAddress`, `shopPhone`, `shopGstin`, `printerName`,
`paperSize` (`58mm` \| `80mm` \| `A4`), `currencySymbol`, `footerNote`.

**Update body (any subset):**
```json
{
  "shopName": "Krishna Dairy",
  "paperSize": "80mm",
  "printerName": "EPSON TM-T82"
}
```

---

## Seed Credentials

| Role     | Username  | Credential      |
|----------|-----------|-----------------|
| Owner    | owner     | password: owner123 |
| Cashier1 | cashier1  | PIN: 1234       |
| Cashier2 | cashier2  | PIN: 5678       |

---

## Database

SQLite file at `apps/server/dairy.db`  
Schema managed by Prisma — run `npx prisma studio` to browse data visually.
