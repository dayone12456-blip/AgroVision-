import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  checkRateLimit,
  handleAnalyzeDisease,
  handleChat,
  handleGroundingSearch,
  handleHealth,
  handleHealthCheck,
  handleIdentifyWeed,
  handleReassess,
  handleWeather,
  type HandlerResult,
} from './api/_lib/core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic security headers (do not set X-Frame-Options because AI Studio renders in an iframe)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');
  next();
});

app.use(express.json({ limit: '5mb' }));

function sendExpressResult(res: Response, result: HandlerResult) {
  res.status(result.status).json(result.body);
}

function aiRateLimit(req: Request, res: Response, next: NextFunction) {
  const limited = checkRateLimit(req);
  if (limited) {
    sendExpressResult(res, limited);
    return;
  }
  next();
}

function wrap(fn: (req: Request) => Promise<HandlerResult>) {
  return async (req: Request, res: Response) => {
    try {
      const result = await fn(req);
      sendExpressResult(res, result);
    } catch (error) {
      console.error('Unhandled Express API error:', error);
      res.status(500).json({
        error: 'Internal server error while processing your request. Please try again.',
      });
    }
  };
}

// Shared API routes (identical logic to Vercel serverless functions in /api/*)
app.get('/api/health', wrap(() => handleHealth()));
app.post('/api/ai/analyze-disease', aiRateLimit, wrap((req) => handleAnalyzeDisease(req.body)));
app.post('/api/ai/reassess', aiRateLimit, wrap((req) => handleReassess(req.body)));
app.post('/api/ai/identify-weed', aiRateLimit, wrap((req) => handleIdentifyWeed(req.body)));
app.post('/api/ai/health-check', aiRateLimit, wrap((req) => handleHealthCheck(req.body)));
app.post('/api/ai/grounding-search', aiRateLimit, wrap((req) => handleGroundingSearch(req.body)));
app.post('/api/ai/chat', aiRateLimit, wrap((req) => handleChat(req.body)));
app.get('/api/weather', wrap((req) => handleWeather(req.query.lat, req.query.lon)));

// Always return JSON for unknown API routes across all HTTP methods
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Always return JSON for body-parser / runtime errors on /api/*
app.use((err: Error & { status?: number; type?: string }, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api/')) {
    if (err.type === 'entity.too.large' || err.status === 413) {
      res.status(413).json({
        error: 'Request payload is too large (max 4.5 MB). Please choose a smaller photograph.',
      });
      return;
    }
    if (err instanceof SyntaxError || err.status === 400) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    console.error('Express API middleware error:', err);
    res.status(err.status && err.status >= 400 ? err.status : 500).json({
      error: 'Server error while handling API request.',
    });
    return;
  }
  next(err);
});

// Mount Vite in dev, or serve static dist/ in production
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgroVision AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
