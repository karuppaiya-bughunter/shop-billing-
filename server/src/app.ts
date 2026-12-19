import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { getDatabaseHealth } from './config/database';
import { env } from './config/env';
import { requireAuth } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { sanitizeInputs } from './middleware/validate';
import auditRoutes from './routes/auditRoutes';
import authRoutes from './routes/authRoutes';
import exportRoutes from './routes/exportRoutes';
import masterDataRoutes from './routes/masterDataRoutes';
import productRoutes from './routes/productRoutes';
import settingsRoutes from './routes/settingsRoutes';
import staffRoutes from './routes/staffRoutes';
import { getLocalUploadDir } from './services/imageService';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.CLIENT_URL.split(',').map((o) => o.trim());
  const isDevLocalOrigin = (origin: string) =>
    env.NODE_ENV === 'development' &&
    /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(
      origin
    );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || isDevLocalOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS origin not allowed'));
      },
      credentials: true,
    })
  );

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === 'test' ? 5000 : 600,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api', apiLimiter);
  app.use(cookieParser());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));
  app.use(sanitizeInputs);

  // Public health check (contains no product/price/DB credential data)
  app.get('/api/health', (_req, res) => {
    const db = getDatabaseHealth();
    res.status(db.connected ? 200 : 503).json({
      ok: db.connected,
      status: db.connected ? 'healthy' : 'degraded',
      database: {
        connected: db.connected,
        state: db.stateLabel,
      },
    });
  });

  // Protected local image serving (requires authenticated shop staff)
  app.get('/api/uploads/:filename', requireAuth, (req, res) => {
    const safeName = path.basename(req.params.filename);
    const filePath = path.join(getLocalUploadDir(), safeName);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, message: 'Image not found' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/master', masterDataRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/audit', auditRoutes);
  app.use('/api/exports', exportRoutes);
  app.use('/api/settings', settingsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
