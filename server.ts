import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { ensureRateNotifyListener, registerRateNotifyCallback } from './server/db.ts';
import { createApiRouter, formatLiveRates, register301Redirects, registerSeoStaticRoutes } from './server/routes.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // Security headers compatible with AI Studio preview iframe
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Serve uploaded WebP/PNG media
  const uploadsPath = path.resolve(process.cwd(), 'public', 'uploads');
  if (!fs.existsSync(uploadsPath)) fs.mkdirSync(uploadsPath, { recursive: true });
  app.use('/uploads', express.static(uploadsPath));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/rates' });

  const broadcast = (event: string, payload: unknown) => {
    const message = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  };

  // Wire PostgreSQL LISTEN/NOTIFY (live_rate_changes) -> WebSocket clients lazily when WS connects
  registerRateNotifyCallback(async () => {
    try {
      const snapshot = await formatLiveRates(false);
      broadcast('rate:updated', snapshot);
    } catch (err) {
      console.error('Failed to broadcast PostgreSQL NOTIFY live_rate_changes:', err);
    }
  });

  wss.on('connection', (ws) => {
    void ensureRateNotifyListener();
    ws.send(JSON.stringify({ event: 'ws:connected', payload: { ok: true }, timestamp: new Date().toISOString() }));
  });

  register301Redirects(app);
  registerSeoStaticRoutes(app);
  app.use('/api', createApiRouter(broadcast));

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Prevent Vite 8 @vite/client from opening an unreachable :24678 HMR WebSocket when HMR is disabled
    app.use((req, res, next) => {
      if (req.path !== '/@vite/client') return next();
      delete req.headers['if-none-match'];
      delete req.headers['if-modified-since'];
      const origWriteHead = res.writeHead;
      const origWrite = res.write;
      const origEnd = res.end;
      const chunks: Buffer[] = [];
      let pendingStatus: number | undefined;
      let pendingReason: string | undefined;
      let pendingHeaders: Record<string, unknown> | undefined;

      res.writeHead = ((statusCode: number, reasonOrHeaders?: unknown, maybeHeaders?: unknown) => {
        pendingStatus = statusCode;
        if (typeof reasonOrHeaders === 'string') {
          pendingReason = reasonOrHeaders;
          pendingHeaders = maybeHeaders as Record<string, unknown> | undefined;
        } else {
          pendingHeaders = reasonOrHeaders as Record<string, unknown> | undefined;
        }
        return res;
      }) as typeof res.writeHead;

      res.write = ((chunk: unknown) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return true;
      }) as typeof res.write;

      res.end = ((chunk?: unknown, encoding?: unknown, cb?: unknown) => {
        res.writeHead = origWriteHead;
        res.write = origWrite;
        res.end = origEnd;

        if (typeof chunk === 'function') {
          cb = chunk;
          chunk = undefined;
        }
        if (chunk) {
          chunks.push(
            Buffer.isBuffer(chunk)
              ? chunk
              : Buffer.from(String(chunk), typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8')
          );
        }
        const raw = Buffer.concat(chunks).toString('utf8');
        const patched = raw
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;'
          );
        const outBuf = Buffer.from(patched, 'utf8');
        res.removeHeader('Content-Length');
        res.setHeader('Content-Length', outBuf.length);
        res.setHeader('Cache-Control', 'no-store');
        if (pendingHeaders) {
          for (const key of Object.keys(pendingHeaders)) {
            if (key.toLowerCase() === 'content-length') {
              pendingHeaders[key] = outBuf.length;
            }
          }
        }
        if (pendingStatus !== undefined) {
          if (pendingReason !== undefined) {
            (origWriteHead as any).call(res, pendingStatus, pendingReason, pendingHeaders);
          } else {
            (origWriteHead as any).call(res, pendingStatus, pendingHeaders);
          }
        }
        return typeof cb === 'function'
          ? (origEnd as any).call(res, outBuf, cb)
          : (origEnd as any).call(res, outBuf);
      }) as typeof res.end;

      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Mauli Agro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mauli Agro server:', err);
  process.exit(1);
});
