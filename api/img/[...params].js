/**
 * CineVerse Image Proxy
 * Fetches TMDB images from Vercel US servers and streams them back.
 * Completely bypasses Indian ISP block on image.tmdb.org
 *
 * Usage from frontend:
 *   <img src="https://your-proxy.vercel.app/api/img/w342/abc123.jpg">
 *   <img src="https://your-proxy.vercel.app/api/img/w1280/backdrop.jpg">
 *
 * Supported sizes: w92, w154, w185, w342, w500, w780, w1280, original
 */

const TMDB_IMG_BASE = 'https://image.tmdb.org/t/p';

// Valid TMDB image sizes — block anything else
const VALID_SIZES = new Set([
  'w92','w154','w185','w342','w500','w780','w1280','original',
  'h632','h500',
]);

export default async function handler(req, res) {
  // ── CORS ──────────────────────────────────────────
  res.setHeader('Access-Control-Allow-Origin',  '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET')     return res.status(405).end();

  // ── Parse path ────────────────────────────────────
  // URL format: /api/img/[size]/[filename]
  // req.query.params comes from vercel.json rewrite as ["size","filename.jpg"]
  const parts = req.query.params;

  if (!parts || parts.length < 2) {
    return res.status(400).send('Usage: /api/img/{size}/{filename}');
  }

  const size     = parts[0];
  const filename = parts.slice(1).join('/');

  // Security checks
  if (!VALID_SIZES.has(size)) {
    return res.status(400).send('Invalid image size');
  }
  if (!filename || filename.includes('..') || filename.includes('http')) {
    return res.status(400).send('Invalid filename');
  }

  const imgUrl = `${TMDB_IMG_BASE}/${size}/${filename}`;

  try {
    const upstream = await fetch(imgUrl, {
      headers: {
        'User-Agent': 'CineVerse-Proxy/1.0',
        'Accept':     'image/*',
      },
    });

    if (!upstream.ok) {
      return res.status(upstream.status).send('Image not found');
    }

    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const buffer      = await upstream.arrayBuffer();

    res.setHeader('Content-Type',   contentType);
    res.setHeader('Content-Length', buffer.byteLength);
    res.setHeader('Cache-Control',  'public, max-age=86400, s-maxage=86400');
    return res.status(200).send(Buffer.from(buffer));

  } catch (err) {
    console.error('Image proxy error:', err);
    return res.status(502).send('Failed to fetch image');
  }
}
