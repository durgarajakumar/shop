let cachedHandler = null;

module.exports = async function handler(req, res) {
  try {
    if (!process.env.MONGODB_URI) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          message:
            'MONGODB_URI environment variable is missing. Add MONGODB_URI in Vercel Project Settings -> Environment Variables and redeploy.',
        }),
      );
      return;
    }

    if (!cachedHandler) {
      const serverlessMod = require('../backend/dist/serverless');
      cachedHandler = serverlessMod.default || serverlessMod;
    }

    const rawUrl = req.url || '/api';
    if (rawUrl.startsWith('/api/handler')) {
      const parsed = new URL(rawUrl, 'http://localhost');
      const subPath = (parsed.searchParams.get('__path') || '').replace(/^\/+/, '');
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      req.url = `/api${subPath ? `/${subPath}` : ''}${qs ? `?${qs}` : ''}`;
    }

    // If Vercel runtime already consumed/parsed req.body before Express body-parser runs, mark it parsed
    if ((req.readableEnded || req.readable === false) && req.body !== undefined && req._body === undefined) {
      req._body = true;
    }

    await new Promise((resolve, reject) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      res.once('finish', done);
      res.once('close', done);
      Promise.resolve(cachedHandler(req, res)).catch((err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      });
    });
  } catch (err) {
    console.error('Vercel API handler error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          message: err?.message || 'Internal server error',
        }),
      );
    }
  }
};
