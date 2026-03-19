/**
 * Health check endpoint
 * GET /api/health
 * Returns proxy status and confirms TMDB connectivity
 */

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-cache');

  const hasBearer  = !!process.env.TMDB_BEARER;
  const hasApiKey  = !!process.env.TMDB_API_KEY;
  const configured = hasBearer || hasApiKey;

  if (!configured) {
    return res.status(200).json({
      status:  'warning',
      message: 'Proxy is running but TMDB credentials not set.',
      fix:     'Add TMDB_BEARER to Vercel Environment Variables',
      time:    new Date().toISOString(),
    });
  }

  // Quick TMDB connectivity test
  try {
    const headers = {};
    if (hasBearer) headers['Authorization'] = `Bearer ${process.env.TMDB_BEARER}`;

    const url = hasBearer
      ? 'https://api.themoviedb.org/3/configuration'
      : `https://api.themoviedb.org/3/configuration?api_key=${process.env.TMDB_API_KEY}`;

    const r = await fetch(url, { headers });

    return res.status(200).json({
      status:      r.ok ? 'ok' : 'degraded',
      proxy:       'CineVerse TMDB Proxy',
      tmdb_status: r.ok ? 'connected' : `error ${r.status}`,
      auth_method: hasBearer ? 'bearer_token' : 'api_key',
      region:      'IN (India)',
      time:        new Date().toISOString(),
    });
  } catch (err) {
    return res.status(200).json({
      status:  'error',
      message: 'Cannot reach TMDB',
      detail:  err.message,
      time:    new Date().toISOString(),
    });
  }
}
