# CineVerse TMDB Proxy

A Vercel serverless proxy for TMDB API v3 data and image requests.

**Full API reference:** [`public/docs/index.html`](public/docs/index.html) (served at `/docs/` after deployment). It documents every route, query parameters, response formats, status codes, examples, CORS, and caching behavior.

## Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET`, `OPTIONS` | `/api/tmdb?path={tmdb-path}` | Forwards a TMDB API v3 request and its query parameters; returns the upstream JSON response. |
| `GET`, `OPTIONS` | `/api/img/{size}/{filename}` | Proxies a TMDB image and returns its binary content. |
| `GET` | `/api/health` | Checks configured credentials and tests TMDB connectivity. Inspect the JSON `status`; HTTP status remains 200 for reported health states. |

Examples:

```text
GET /api/tmdb?path=trending/movie/week
GET /api/tmdb?path=discover/movie&with_original_language=hi
GET /api/tmdb?path=movie/550&append_to_response=videos,credits
GET /api/tmdb?path=search/multi&query=pathaan
GET /api/img/w342/abc123.jpg
GET /api/health
```

TMDB query fields other than `path` are passed through. `language` defaults to `en-US`; `region` defaults to `IN`. Image sizes supported by the handler are `w92`, `w154`, `w185`, `w342`, `w500`, `w780`, `w1280`, `original`, `h632`, and `h500`.

## Configuration

Set one of these in Vercel Project Settings → Environment Variables:

- `TMDB_BEARER` — preferred TMDB v4 read-access bearer token.
- `TMDB_API_KEY` — fallback TMDB v3 API key, used only when no bearer token is configured.

Do not commit real credentials or expose them in browser code. Redeploy after changing Vercel environment variables.

**Credential rotation:** a previous version of this README contained credential values. Remove/rotate those credentials in TMDB, update Vercel environment variables, and check repository history/access as appropriate. Removing values from the current README does not erase them from Git history.

## Deployment

Import this repository into Vercel and deploy with the repository's default settings. Add the environment variable(s) above, then redeploy. The current project includes `vercel.json` with function runtime settings, API response headers, and the image route rewrite.

## Local development

The project exposes a `dev` script using `vercel dev`. Install the project's dependencies, configure local environment variables using a private local env file, then run the dev script. Never commit that env file.

## Source layout

```text
api/
  tmdb.js             TMDB data proxy
  health.js           Credential and upstream health check
  img/[...params].js  TMDB image proxy
public/
  index.html          CineVerse frontend
  docs/index.html     API documentation
vercel.json           Vercel routes, headers, and function settings
```

## Important behavior

- The TMDB route forwards the selected path and query parameters to TMDB; it is not a complete replacement for TMDB's endpoint-specific documentation.
- The proxy currently uses wildcard CORS behavior for origins not matching its configured origin list. CORS is not authentication or authorization.
- TMDB data responses advertise a short shared-cache lifetime; image responses are cached longer. See the full API reference for details and error response examples.
- TMDB API terms, quotas, and endpoint schemas are controlled by TMDB. Consult the [TMDB API documentation](https://developer.themoviedb.org/docs).
