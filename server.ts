import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server environment variables from .env.local first, then .env (both gitignored)
dotenv.config({ path: [path.join(__dirname, '.env.local'), path.join(__dirname, '.env')] });

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Lightweight status endpoint confirming direct proxy access is disabled
  app.get('/api/cloud-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      proxyReady: false,
      keyFormat: 'disabled',
    });
  });

  // Disabled /supabase-api proxy route (503 containment: never proxy service_role privileges to clients)
  app.use('/supabase-api', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({
      code: 'SERVICE_UNAVAILABLE',
      message: 'تم إيقاف المسار الوسيط غير المصادق لحماية البيانات.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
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
