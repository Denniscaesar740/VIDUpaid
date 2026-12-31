import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { env, logger } from './config/env.ts';
import { connectToDatabase, isDatabaseConnected } from './config/db.ts';
import { viduRouter } from './routes/vidu.routes.ts';
import { uploadRouter } from './routes/upload.routes.ts';
import { authRouter } from './routes/auth.routes.ts';
import { dataRouter } from './routes/data.routes.ts';
import { adminRouter } from './routes/admin.routes.ts';
import { securityHeaders } from './middleware/security.ts';
import { ensureUploadsDir, UPLOADS_DIR } from './services/storage.service.ts';
import { attachViduWebSocketProxy } from './ws/vidu-proxy.ts';

export async function createAppServer() {
  await ensureUploadsDir();
  try {
    await connectToDatabase();
  } catch (err) {
    logger.error('db', 'MongoDB is not ready. Signup/login will fail until Atlas is reachable.', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const app = express();
  app.use(securityHeaders);
  app.use(cors());
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      service: 'avatar-live-ai-server',
      database: isDatabaseConnected() ? env.MONGODB_DB_NAME : 'disconnected',
    });
  });

  app.use('/uploads', express.static(UPLOADS_DIR));
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/data', dataRouter);
  app.use('/api/vidu', viduRouter);
  app.use('/api/upload', uploadRouter);

  // Serve built Vite frontend in production
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ws/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      logger.error('server', 'Unhandled error', { error: err.message });
      res.status(400).json({ error: err.message || 'Request error' });
    }
  );

  const server = http.createServer(app);
  attachViduWebSocketProxy(server);

  return { app, server };
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop() || '');

if (isDirectRun) {
  createAppServer()
    .then(({ server }) => {
      server.listen(env.PORT, () => {
        logger.info('server', `Backend listening on http://localhost:${env.PORT}`, {
          viduBaseUrl: env.VIDU_BASE_URL,
          database: isDatabaseConnected() ? env.MONGODB_DB_NAME : 'disconnected',
        });
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
