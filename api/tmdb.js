/**
 * CineVerse TMDB Proxy
 * Vercel Serverless Function
 *
 * Deployed on Vercel US servers — bypasses Indian ISP blocks on TMDB.
 *
 * Usage from frontend:
 *   GET /api/tmdb?path=trending/movie/week
 *   GET /api/tmdb?path=movie/550&append_to_response=videos,credits
 *   GET /api/tmdb?path=discover/movie&with_original_language=hi&sort_by=popularity.desc
 *
 * All TMDB query params are forwarded automatically.
 * Only "path" is consumed by this proxy — everything else is passed through.
 */

const TMDB_BASE   = 'https://api.themoviedb.org/3';
const BEARER      = process.env.TMDB_BEARER;   // set in Vercel env vars
const FALLBACK_KEY= process.env.TMDB_API_KEY;  // backup api_key method

// Allowed origins — add your frontend domain here
const ALLOWED_ORIGINS = [
  'http://localhost',
  'http://localhost:3000',
  'http://localhost:5500',
  'http://127.0.0.1',
  'http://127.0.0.1:5500',
  // Add your deployed frontend URL below, e.g.:
  // 'https://your-site.vercel.app',
  // 'https://yourdomain.com',
];

export default async function handler(req, res) {
  const origin = req.headers.origin || req.headers.referer || '*';

  // ── CORS headers ──────────────────────────────────
  const allowOrigin = ALLOWED_ORIGINS.some(o => origin.startsWith(o))
    ? origin
    : '*';                          // open for now — restrict after deployment

  res.setHeader('Access-Control-Allow-Origin',  allowOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  res.setHeader('X-Powered-By',  'CineVerse-Proxy');

  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Only allow GET
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // ── Extract & validate path ───────────────────────
  const { path, ...restParams } = req.query;

  if (!path) {
    return res.status(400).json({
      error: 'Missing required parameter: path',
      example: '/api/tmdb?path=trending/movie/week',
    });
  }

  // Security: block any path trying to escape TMDB base
  const safePath = String(path).replace(/^\/+/, '').replace(/\.\./g, '');
  if (!safePath || safePath.includes('..') || safePath.startsWith('http')) {
    return res.status(400).json({ error: 'Invalid path' });
  }

  // ── Build TMDB URL ────────────────────────────────
  const params = new URLSearchParams({
    language: restParams.language || 'en-US',
    region:   restParams.region   || 'IN',
    ...restParams,
  });
  // Remove our internal "path" param if it leaked
  params.delete('path');

  const tmdbUrl = `${TMDB_BASE}/${safePath}?${params.toString()}`;

  // ── Fetch from TMDB ───────────────────────────────
  try {
    const headers = { 'Content-Type': 'application/json' };

    if (BEARER) {
      // Preferred: Bearer token auth
      headers['Authorization'] = `Bearer ${BEARER}`;
    } else if (FALLBACK_KEY) {
      // Fallback: append api_key to URL
      params.append('api_key', FALLBACK_KEY);
    } else {
      return res.status(500).json({
        error: 'Server not configured. Add TMDB_BEARER to Vercel environment variables.',
      });
    }

    const tmdbRes = await fetch(tmdbUrl, { headers });

    if (!tmdbRes.ok) {
      const errBody = await tmdbRes.text();
      console.error(`TMDB error ${tmdbRes.status} for path "${safePath}":`, errBody);
      return res.status(tmdbRes.status).json({
        error: `TMDB returned ${tmdbRes.status}`,
        tmdb_message: errBody,
      });
    }

    const data = await tmdbRes.json();
    return res.status(200).json(data);

  } catch (err) {
    console.error('Proxy fetch error:', err);
    return res.status(502).json({
      error: 'Failed to reach TMDB',
      detail: err.message,
    });
  }
}
