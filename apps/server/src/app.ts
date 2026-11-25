import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { authRouter } from './routes/auth.routes';
import { userRouter } from './routes/user.routes';
import { counterRouter } from './routes/counter.routes';
import { productRouter } from './routes/product.routes';
import { customerRouter } from './routes/customer.routes';
import { settingsRouter } from './routes/settings.routes';
import { categoryRouter } from './routes/category.routes';
import { supplierRouter } from './routes/supplier.routes';
import { farmerRouter } from './routes/farmer.routes';
import { purchaseRouter } from './routes/purchase.routes';
import { milkRouter } from './routes/milk.routes';
import { stockRouter } from './routes/stock.routes';
import { billRouter } from './routes/bill.routes';
import { shiftRouter } from './routes/shift.routes';
import { printProfileRouter } from './routes/printprofile.routes';
import { reportRouter } from './routes/report.routes';
import { adminRouter } from './routes/admin.routes';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { logger } from './utils/logger';

const app = express();

// ── Security headers ──────────────────────────────────────────────
app.use(helmet());

// ── CORS (LAN / desktop app) ──────────────────────────────────────
// The packaged Electron app loads from file:// and sends NO origin, so those
// requests are always allowed. In development the Vite dev server runs on a
// localhost port, so any http://localhost:* / 127.0.0.1:* origin is allowed.
// Extra explicit origins can still be listed in ALLOWED_ORIGINS.
const isDev = (process.env.NODE_ENV ?? 'development') !== 'production';

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const localhostRegex = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

app.use(
  cors({
    origin: (origin, callback) => {
      // No origin = Electron packaged app (file://), Postman, same-machine. Allow.
      if (!origin) return callback(null, true);

      // Explicitly whitelisted origins.
      if (allowedOrigins.includes(origin)) return callback(null, true);

      // In development, allow any localhost port (Vite 5173, etc.).
      if (isDev && localhostRegex.test(origin)) return callback(null, true);

      return callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
  })
);

// ── Rate limiting ────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,                   // max 20 login attempts per window
  message: { success: false, error: 'Too many requests, please wait.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Body parsing ──────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// ── HTTP request logging ─────────────────────────────────────────
app.use(
  morgan('combined', {
    stream: { write: (msg) => logger.http(msg.trim()) },
  })
);

// ── Health check ──────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── API routes ────────────────────────────────────────────────────
app.use('/api/auth', authLimiter, authRouter);
app.use('/api/users', apiLimiter, userRouter);
app.use('/api/counters', apiLimiter, counterRouter);
app.use('/api/products', apiLimiter, productRouter);
app.use('/api/customers', apiLimiter, customerRouter);
app.use('/api/settings', apiLimiter, settingsRouter);
app.use('/api/categories', apiLimiter, categoryRouter);
app.use('/api/suppliers', apiLimiter, supplierRouter);
app.use('/api/farmers', apiLimiter, farmerRouter);
app.use('/api/purchases', apiLimiter, purchaseRouter);
app.use('/api/milk-collections', apiLimiter, milkRouter);
app.use('/api/stock', apiLimiter, stockRouter);
app.use('/api/bills', apiLimiter, billRouter);
app.use('/api/shifts', apiLimiter, shiftRouter);
app.use('/api/print-profiles', apiLimiter, printProfileRouter);
app.use('/api/reports', apiLimiter, reportRouter);
app.use('/api/admin', apiLimiter, adminRouter);

// ── 404 / error handlers ──────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

export default app;
