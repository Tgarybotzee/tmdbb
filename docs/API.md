# CineVerse TMDB Proxy API reference

This document describes the behavior implemented by the Vercel functions in `api/`. Replace `https://YOUR_PROJECT.vercel.app` below with the deployed project origin. All endpoints use HTTPS in production.

## Overview

| Endpoint | Purpose | Implemented methods |
| --- | --- | --- |
| `GET /api/tmdb?path=...` | Forwards a TMDB v3 API request and returns its JSON response | `GET`, `OPTIONS` |
| `GET /api/img/{size}/{filename}` | Proxies an image from TMDB's image host | `GET`, `OPTIONS` |
| `GET /api/health` | Reports credential configuration and probes TMDB connectivity | Handler does not restrict methods |

The proxy does not implement application-level authentication, user accounts, or rate limiting. Treat its endpoints as publicly callable. TMDB credentials are read from server environment variables and should never be sent by the client.

## TMDB data proxy

### Request

```http
GET /api/tmdb?path={tmdb-v3-path}[&{tmdb-query-parameters}]
```

`path` is required and identifies a path below `https://api.themoviedb.org/3/`. Do not include the host or `/3/` prefix. Every other query parameter is forwarded to TMDB. If omitted, `language=en-US` and `region=IN` are added. Supplied values for those parameters override the defaults. The proxy removes `path` from the forwarded query parameters.

Examples:

```text
GET /api/tmdb?path=trending/movie/week
GET /api/tmdb?path=discover/movie&with_original_language=hi&sort_by=popularity.desc
GET /api/tmdb?path=movie/550&append_to_response=videos,credits
GET /api/tmdb?path=search/multi&query=pathaan
```

The handler strips leading slashes and removes occurrences of `..` before constructing the upstream path, then rejects an empty path, a remaining `..`, or a path beginning with `http`. It does not maintain an endpoint allowlist; only call TMDB API paths that your client needs.

### Responses

On a successful upstream response, the proxy returns status `200` with TMDB's parsed JSON body.

| Condition | HTTP status | JSON body |
| --- | --- | --- |
| Missing `path` | `400` | `{ "error": "Missing required parameter: path", "example": "/api/tmdb?path=trending/movie/week" }` |
| Invalid path | `400` | `{ "error": "Invalid path" }` |
| Method other than `GET` or `OPTIONS` | `405` | `{ "error": "Method not allowed" }` |
| Neither credential configured | `500` | `{ "error": "Server not configured. Add TMDB_BEARER to Vercel environment variables." }` |
| TMDB returns an error | TMDB's HTTP status | `{ "error": "TMDB returned <status>", "tmdb_message": "<upstream response text>" }` |
| Network/fetch exception | `502` | `{ "error": "Failed to reach TMDB", "detail": "<exception message>" }` |

The function sets `Cache-Control: s-maxage=60, stale-while-revalidate=300`, `X-Powered-By: CineVerse-Proxy`, and CORS headers. For origins that start with one of the configured local origins, it echoes the request origin; other origins receive `Access-Control-Allow-Origin: *`. The allow-origin check uses string-prefix matching. `OPTIONS` receives a `200` empty response; allowed methods are advertised as `GET, OPTIONS` and allowed request headers as `Content-Type, Authorization`.

### TMDB credentials and current fallback behavior

Set `TMDB_BEARER` to a TMDB v4 read-access token. When present, it is sent as `Authorization: Bearer ...` and takes precedence over the API key.

`TMDB_API_KEY` is intended as a v3 API-key fallback. **Current implementation caveat:** the handler appends this key to its `URLSearchParams` after it has already constructed the upstream URL, so the key is not included in the actual TMDB request URL. Configure `TMDB_BEARER` for the data endpoint until that implementation is corrected. The health endpoint does use `TMDB_API_KEY` in its probe URL.

## Image proxy

### Request

```http
GET /api/img/{size}/{filename}
```

The Vercel rewrite maps the size and remaining path segments into `req.query.params`. The handler uses the first segment as the size and joins the rest as the filename. Filenames are TMDB image paths, commonly beginning with a slash in TMDB JSON; in a URL, encode or include the path segments after the size as appropriate for your client and deployment routing.

Supported sizes are exactly:

```text
w92, w154, w185, w342, w500, w780, w1280, original, h632, h500
```

Example:

```html
<img src="https://YOUR_PROJECT.vercel.app/api/img/w342/AbCdEf.jpg" alt="Movie poster">
```

The upstream URL is `https://image.tmdb.org/t/p/{size}/{filename}`. The handler accepts `GET` and `OPTIONS`; other methods receive `405` with an empty body. `OPTIONS` receives `200` with an empty body.

| Condition | HTTP status | Body |
| --- | --- | --- |
| Missing size or filename | `400` | `Usage: /api/img/{size}/{filename}` |
| Unsupported size | `400` | `Invalid image size` |
| Empty filename, or filename containing `..` or `http` | `400` | `Invalid filename` |
| TMDB image response is not successful | Upstream status | `Image not found` |
| Fetch exception | `502` | `Failed to fetch image` |
| Image fetched successfully | `200` | Image bytes, with upstream `Content-Type` (defaults to `image/jpeg`) and `Content-Length` |

Images are cached with `public, max-age=86400, s-maxage=86400` on successful responses. The route sends `Access-Control-Allow-Origin: *` and advertises `GET, OPTIONS`. The request to TMDB uses a `CineVerse-Proxy/1.0` user agent and requests `image/*`.

## Health check

### Request

```http
GET /api/health
```

The handler does not check the HTTP method. It sets `Access-Control-Allow-Origin: *` and `Cache-Control: no-cache`.

The response is JSON and is always returned with HTTP status `200`, including when credentials are missing or TMDB is unreachable. Check the JSON `status` field rather than relying on the HTTP status for health monitoring.

When neither credential is configured:

```json
{
  "status": "warning",
  "message": "Proxy is running but TMDB credentials not set.",
  "fix": "Add TMDB_BEARER to Vercel Environment Variables",
  "time": "<ISO-8601 timestamp>"
}
```

When a credential is configured, the endpoint requests TMDB's `/configuration` resource. The response includes `status` (`ok` or `degraded`), `proxy`, `tmdb_status` (`connected` or `error <status>`), `auth_method` (`bearer_token` or `api_key`), `region` (`IN (India)`), and `time`. A fetch exception returns `status: "error"`, a message, exception `detail`, and `time`. The API-key probe works independently of the data endpoint's current API-key fallback issue.

## Deployment configuration

Set environment variables in the Vercel project's environment settings and redeploy:

| Variable | Required | Purpose |
| --- | --- | --- |
| `TMDB_BEARER` | Recommended | TMDB v4 read-access token; preferred by both the data endpoint and health check |
| `TMDB_API_KEY` | Optional fallback | TMDB v3 API key; used by the health probe, but currently not correctly forwarded by `/api/tmdb` (see caveat above) |

Do not commit real credentials to source control or place them in browser code. `.env.example` contains placeholders only.

## CORS and caching summary

| Route | CORS behavior | Cache behavior |
| --- | --- | --- |
| `/api/tmdb` | Origin is echoed for configured local prefixes; otherwise `*` | `s-maxage=60, stale-while-revalidate=300` |
| `/api/img/*` | `*` | Successful images: `max-age=86400, s-maxage=86400`; route configuration also sets a 24-hour cache header |
| `/api/health` | `*` | `no-cache` |

The current CORS behavior is permissive and is not an access-control mechanism. The `vercel.json` configuration also sets broad API CORS headers; handler-level headers may override or supplement those response headers.

## Related files

- `api/tmdb.js` — TMDB data proxy
- `api/img/[...params].js` — image proxy
- `api/health.js` — health endpoint
- `vercel.json` — serverless function, header, and image rewrite configuration
- `.env.example` — placeholder credential names and values
