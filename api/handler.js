const serverlessMod = require('../backend/dist/serverless');
const nestHandler = serverlessMod.default || serverlessMod;

module.exports = async function handler(req, res) {
  try {
    const rawUrl = req.url || '/api';
    if (rawUrl.startsWith('/api/handler')) {
      const parsed = new URL(rawUrl, 'http://localhost');
      const subPath = (parsed.searchParams.get('__path') || '').replace(/^\/+/, '');
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      req.url = `/api${subPath ? `/${subPath}` : ''}${qs ? `?${qs}` : ''}`;
    }
    return await nestHandler(req, res);
  } catch (err) {
    console.error('Vercel API handler error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: 'Internal server error', error: err.message }));
  }
};
