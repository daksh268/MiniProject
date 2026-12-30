import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { CONFIG, DIST_DIR, IS_VERCEL } from './config.js';
import { initDb, IS_TURSO, startAutomatedBackups } from './db.js';
import { seedIfEmpty } from './seed.js';

import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import campaignRoutes from './routes/campaigns.js';
import donationRoutes from './routes/donations.js';
import paymentRoutes from './routes/payments.js';
import volunteerRoutes from './routes/volunteers.js';
import eventRoutes from './routes/events.js';
import beneficiaryRoutes from './routes/beneficiaries.js';
import expenseRoutes from './routes/expenses.js';
import adminRoutes from './routes/admin.js';

let dbReadyPromise = null;
function ensureDbReady() {
  if (!dbReadyPromise) {
    dbReadyPromise = (async () => {
      await initDb();
      await seedIfEmpty();
      if (!IS_VERCEL && !IS_TURSO) {
        startAutomatedBackups();
      }
    })().catch((err) => {
      dbReadyPromise = null;
      throw err;
    });
  }
  return dbReadyPromise;
}

const app = express();
app.set('trust proxy', 1);

// Security headers (NFR 4.1: XSS, clickjacking, MIME sniffing protection)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
        frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
        connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com'],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: CONFIG.nodeEnv === 'production' ? false : ['http://localhost:5173', 'http://localhost:5000'],
    credentials: true,
  })
);

app.use(express.json({ limit: '4mb' }));

// Rate limit auth endpoints against brute-force attacks (NFR 4.1)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again shortly.' },
});

// Ensure Turso / local SQLite schema & seed complete before any API handler runs (critical for Vercel cold starts!)
app.use('/api', async (_req, res, next) => {
  try {
    await ensureDbReady();
    next();
  } catch (err) {
    console.error('Database initialization failed:', err);
    res.status(503).json({
      error: 'Database connection failed. Please verify TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.',
    });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'VTS NGO Management API',
    database: IS_TURSO ? 'turso-cloud-sqlite' : 'local-sqlite',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/donations', donationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/volunteers', volunteerRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/beneficiaries', beneficiaryRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

if (!IS_VERCEL && fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON request body.' });
  }
  res.status(err.status || 500).json({
    error: err.status ? err.message : 'An internal server error occurred.',
  });
});

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (!IS_VERCEL && isDirectRun) {
  await ensureDbReady();

  const useHttps =
    CONFIG.sslKeyPath &&
    CONFIG.sslCertPath &&
    fs.existsSync(CONFIG.sslKeyPath) &&
    fs.existsSync(CONFIG.sslCertPath);

  const server = useHttps
    ? https.createServer(
        {
          key: fs.readFileSync(CONFIG.sslKeyPath),
          cert: fs.readFileSync(CONFIG.sslCertPath),
        },
        app
      )
    : http.createServer(app);

  server.listen(CONFIG.port, () => {
    const proto = useHttps ? 'https' : 'http';
    console.log(`VTS NGO Management server running at ${proto}://localhost:${CONFIG.port}`);
  });
}

export default app;
