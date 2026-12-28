import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server environment variables from .env.local first, then .env (both gitignored)
dotenv.config({ path: [path.join(__dirname, '.env.local'), path.join(__dirname, '.env')] });

const DEFAULT_SUPABASE_ORIGIN = 'https://rpispqlijsfroruxidsd.supabase.co';

const resolveSupabaseHttpOrigin = (raw?: string): string => {
  if (!raw || typeof raw !== 'string') return DEFAULT_SUPABASE_ORIGIN;
  const cleaned = raw.trim().replace(/^["']|["']$/g, '');
  if (!cleaned) return DEFAULT_SUPABASE_ORIGIN;

  // Handle direct DB connection strings like postgresql://...@db.<ref>.supabase.co:5432/postgres
  const dbMatch = cleaned.match(/db\.([a-z0-9_-]+)\.supabase\.co/i);
  if (dbMatch && dbMatch[1]) {
    return `https://${dbMatch[1]}.supabase.co`;
  }

  // Handle any supabase.co URL containing :5432 or /postgres
  const refMatch = cleaned.match(/([a-z0-9]{15,30})\.supabase\.co/i);
  if (refMatch && refMatch[1]) {
    return `https://${refMatch[1]}.supabase.co`;
  }

  if (cleaned.startsWith('postgres://') || cleaned.startsWith('postgresql://')) {
    return DEFAULT_SUPABASE_ORIGIN;
  }

  try {
    const withProto = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    const parsed = new URL(withProto);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.includes('.')) {
      return parsed.origin;
    }
  } catch {
    // Invalid URL falls back safely
  }

  return DEFAULT_SUPABASE_ORIGIN;
};

const SUPABASE_TARGET_URL = resolveSupabaseHttpOrigin(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
);
const RAW_SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_SERVICE_KEY = RAW_SUPABASE_SERVICE_KEY
  .trim()
  .replace(/^["']|["']$/g, '')
  .replace(/^Bearer\s+/i, '')
  .trim();
const IS_SB_SECRET_FORMAT = SUPABASE_SERVICE_KEY.startsWith('sb_secret_');
const IS_JWT_FORMAT = SUPABASE_SERVICE_KEY.startsWith('eyJ');

if (!SUPABASE_SERVICE_KEY) {
  console.warn(
    '[TayGroup Server] Missing SUPABASE_SERVICE_ROLE_KEY environment variable. Configure it in your hosting Secrets panel or .env.local so /supabase-api writes succeed.'
  );
} else {
  console.log(
    `[TayGroup Server] Proxy key loaded (format=${IS_SB_SECRET_FORMAT ? 'sb_secret' : IS_JWT_FORMAT ? 'jwt' : 'other'}, len=${SUPABASE_SERVICE_KEY.length}, target=${SUPABASE_TARGET_URL})`
  );
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Lightweight non-secret health endpoint so the browser knows if /supabase-api is configured before hitting it
  app.get('/api/cloud-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      proxyReady: Boolean(SUPABASE_SERVICE_KEY) && (IS_SB_SECRET_FORMAT || IS_JWT_FORMAT),
      keyFormat: !SUPABASE_SERVICE_KEY
        ? 'missing'
        : IS_SB_SECRET_FORMAT || IS_JWT_FORMAT
        ? 'valid'
        : 'invalid_format',
    });
  });

  // Proxy route for /supabase-api/* in both development and production deployment
  app.use('/supabase-api', express.raw({ type: '*/*', limit: '25mb' }), async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    if (!SUPABASE_SERVICE_KEY) {
      console.error('[TayGroup Server] Request rejected: SUPABASE_SERVICE_ROLE_KEY is not configured.');
      res.status(503).json({
        code: 'SERVICE_UNAVAILABLE',
        message: 'الخدمة غير متاحة مؤقتاً. يرجى المحاولة مرة أخرى بعد لحظات.',
      });
      return;
    }

    try {
      const subPath = req.originalUrl.replace(/^\/supabase-api/, '') || '/';
      const targetUrl = `${SUPABASE_TARGET_URL}${subPath}`;

      const forwardHeaders = new Headers({
        apikey: SUPABASE_SERVICE_KEY,
        'User-Agent': 'TayGroup-CloudSync-Server/2.0',
      });
      // Send Authorization Bearer for legacy JWT service_role keys (avoid sending sb_secret_ as Bearer)
      if (!IS_SB_SECRET_FORMAT) {
        forwardHeaders.set('Authorization', `Bearer ${SUPABASE_SERVICE_KEY}`);
      }

      const passThroughHeaders = [
        'content-type',
        'accept',
        'prefer',
        'range',
        'content-profile',
        'accept-profile',
        'x-upsert',
        'x-client-info',
        'cache-control',
      ];

      for (const h of passThroughHeaders) {
        const val = req.headers[h];
        if (typeof val === 'string') {
          forwardHeaders.set(h, val);
        }
      }

      const hasBody =
        req.method !== 'GET' &&
        req.method !== 'HEAD' &&
        req.body &&
        Buffer.isBuffer(req.body) &&
        req.body.length > 0;

      const upstreamRes = await fetch(targetUrl, {
        method: req.method,
        headers: forwardHeaders,
        body: hasBody ? req.body : undefined,
      });

      res.status(upstreamRes.status);

      upstreamRes.headers.forEach((value, key) => {
        const lower = key.toLowerCase();
        if (
          lower !== 'content-encoding' &&
          lower !== 'transfer-encoding' &&
          lower !== 'content-length' &&
          lower !== 'connection'
        ) {
          res.setHeader(key, value);
        }
      });

      const arrayBuffer = await upstreamRes.arrayBuffer();
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(Buffer.from(arrayBuffer));
    } catch (err) {
      console.error('[TayGroup Server] Upstream request failed:', err);
      res.status(502).json({
        code: 'SERVICE_UNAVAILABLE',
        message: 'تعذر إتمام الطلب مؤقتاً. يرجى التأكد من الاتصال بالإنترنت وإعادة المحاولة بعد لحظات.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
