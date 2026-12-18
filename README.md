# CineVerse TMDB Proxy

A Vercel serverless proxy that sits between your Indian users and TMDB.
All requests go through Vercel's US servers — **Indian ISPs cannot block it**.

```
Indian User  →  your-proxy.vercel.app  →  api.themoviedb.org
             ↗  (Vercel US server)         (returns data)
             ←  proxy sends data back ←
```

---

## Deploy to Vercel (5 minutes)

### Step 1 — Upload to GitHub
1. Create a new repo on [github.com](https://github.com)
2. Upload all these files to it

### Step 2 — Deploy on Vercel
1. Go to [vercel.com](https://vercel.com) → Sign up free with GitHub
2. Click **Add New Project** → Import your GitHub repo
3. Click **Deploy** (no build settings needed)

### Step 3 — Add Environment Variables
In Vercel → Your Project → **Settings → Environment Variables**, add:

| Name | Value |
|------|-------|
| `TMDB_BEARER` | Your TMDB v4 read-access token |
| `TMDB_API_KEY` | Your TMDB v3 API key (fallback; see [API reference](docs/API.md#tmdb-credentials-and-current-fallback-behavior)) |

Click **Save** → then **Redeploy**.

### Step 4 — Update CineVerse frontend
In your `cineverse.html`, change the proxy URL:
```js
const PROXY = 'https://YOUR-PROJECT.vercel.app';
```

---

## API Usage

For the complete endpoint reference, request and response behavior, CORS, caching, and configuration caveats, see [docs/API.md](docs/API.md).

### TMDB Data
```
GET https://your-proxy.vercel.app/api/tmdb?path=trending/movie/week
GET https://your-proxy.vercel.app/api/tmdb?path=discover/movie&with_original_language=hi
GET https://your-proxy.vercel.app/api/tmdb?path=movie/550&append_to_response=videos,credits
GET https://your-proxy.vercel.app/api/tmdb?path=search/multi&query=pathaan
```

### Images (no more ISP block!)
```
https://your-proxy.vercel.app/api/img/w342/poster.jpg
https://your-proxy.vercel.app/api/img/w1280/backdrop.jpg
```

### Health Check
```
GET https://your-proxy.vercel.app/api/health
```

---

## File Structure
```
tmdb-proxy/
├── api/
│   ├── tmdb.js          ← Main TMDB data proxy
│   ├── health.js        ← Health check
│   └── img/
│       └── [...params].js  ← Image proxy
├── public/
│   └── index.html       ← Docs landing page
├── vercel.json          ← Vercel config
├── package.json
└── .env.example
```

---

## Rate Limits
- TMDB free tier: 40–50 requests/second — more than enough
- Vercel free tier: 100GB bandwidth, 1M function invocations/month — free forever for this use case
- Image cache: 24 hours on Vercel's CDN — images load from CDN after first request
