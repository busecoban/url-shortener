# url-shortener

A personal URL shortener: short, memorable links that anyone can open, while only the admin can create them. It runs on Cloudflare Workers with a D1 (SQLite) database.

Live: https://url-shortener.busecoban.workers.dev · demo link: https://url-shortener.busecoban.workers.dev/demo

## Project summary

**What:** a link shortener for personal use. The admin turns a long URL into a short one such as `/cv`; anyone who opens it is redirected, and each visit is counted.

**Why:** it is a portfolio project with two learning goals, edge architecture and deploying a real service. Cloudflare Workers runs the code in data centers close to each visitor, and D1 gives it a SQLite database at the edge, all on the free tier.

**Scope:** link creation is admin-only, so there are no user accounts and no detailed analytics. API requests and short link visits are rate limited per client IP. Editing or deleting links happens with `wrangler d1 execute`. The full specification is in [SPEC.md](SPEC.md), and [PLAN.md](PLAN.md) lists the nine MVP steps it was built in, plus later steps such as rate limiting, each one planned, coded, tested and reviewed before its commit.

## How a URL shortener works

A URL shortener is a lookup table with a redirect in front of it.

1. **Map a long URL to a short key.** The admin gives a long URL such as `https://www.example.com/some/very/long/path?with=params`. The service picks a short key, the *slug*: a custom one like `cv`, or a random one like `aB3xK9`. Six random characters from 62 letters and digits give about 56 billion combinations, so collisions are rare, and the service simply tries again when one happens.
2. **Store the pair.** The slug and the long URL are saved as one row in a database, with the slug as the primary key, so each short link points to exactly one long URL.
3. **Redirect on visit.** When someone opens `https://<host>/cv`, the server looks up `cv` and answers with an HTTP **302 Found** status and a `Location: <long URL>` header. The browser follows that header on its own, so the visitor lands on the long URL almost instantly. Unknown slugs get a 404 page.
4. **Count the visit.** Because every visit passes through the server, it can count clicks. Here the count is a single number per link, updated after the redirect has been sent so that it never slows the visitor down.

**Why 302 and not 301?** A `301 Moved Permanently` tells browsers to remember the redirect and skip the server next time, which would stop the click counter and make it impossible to change a link later. A `302` (plus `Cache-Control: no-store`) keeps every visit going through the server.

## Features

- **Redirect:** `GET /:slug` answers with a `302` to the long URL, or a friendly 404 page.
- **Click counter:** every visit adds one click after the response is sent, so redirects stay fast. No IP address or other personal data is stored.
- **Admin page:** `/admin` creates links (custom slug or a random 6-character one) and lists them with their click counts.
- **Admin API:** `POST /api/links` and `GET /api/links`, protected by a bearer token.
- **Landing page:** `/` explains the project.
- **Rate limiting:** per client IP, at most 20 `/api` requests and 100 short link visits a minute; over that, `429 Too Many Requests`. Uses Cloudflare's [rate limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/); the IP is never stored.

## Tech stack

- TypeScript with [Hono](https://hono.dev) on [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- [Cloudflare D1](https://developers.cloudflare.com/d1/) for storage: one `links` table (`slug`, `url`, `clicks`, `created_at`)
- [Vitest](https://vitest.dev) with `@cloudflare/vitest-plugin`, so tests run in the real Workers runtime
- [Wrangler](https://developers.cloudflare.com/workers/wrangler/) for local development and deploys

## Architecture

### Overview

```
Browser ──► Cloudflare edge ──► Worker (Hono app, src/index.ts)
                                   │
            /            ─────────►│ landing page (static HTML)
            /health      ─────────►│ "ok"
            /admin       ─────────►│ admin page (static HTML + script, strict CSP)
            /api/*       ─────────►│ rate limit ──► requireAdmin ──► create or list links ──► D1
            /:slug       ─────────►│ rate limit ──► look up slug in D1 ──► 302 to the long URL
                                   │        └─ after the response: clicks + 1 (waitUntil)
            anything else ────────►│ 404 page
```

The whole app is one Worker. Routes are registered in order in `src/index.ts`, and `/:slug` comes last, so the app's own paths always win over a slug with the same name.

### Folder structure

```
src/
  index.ts          app entry: route order and the 404 handler
  routes/
    api.ts          POST and GET /api/links (admin token required)
    admin.ts        /admin page with its security headers
    redirect.ts     GET /:slug: redirect and click counter
  views/            HTML for the landing, admin and 404 pages
  db.ts             data access: insertLink, getLink, listLinks, incrementClicks
  auth.ts           requireAdmin bearer-token middleware
  rate-limit.ts     per-IP rate limiting middleware (429 over the limit)
  validation.ts     URL and slug rules, reserved slugs
  slug.ts           random 6-character slug generator
migrations/         D1 schema (SQL), applied with wrangler d1 migrations apply
test/               Vitest suites, one per feature, run in the Workers runtime
wrangler.toml       Worker config: D1 binding, rate limits and the required ADMIN_TOKEN secret
```

### How a request flows

**Creating a link** (`POST /api/links` from the admin page):
1. `requireAdmin` checks the `Authorization: Bearer` header before the body is read. Wrong or missing token: `401`.
2. The URL must be absolute `http`/`https`; the stored form is the normalized `new URL(url).href`.
3. A custom slug is validated; without one, a random slug is generated and tried up to 5 times.
4. `insertLink` runs `INSERT ... ON CONFLICT DO NOTHING RETURNING`, a single atomic query, so a taken slug returns `409` without a race between "check" and "insert".

**Opening a short link** (`GET /:slug`):
1. Slugs with an invalid format get the 404 page without a database query.
2. `getLink` looks the slug up (case-sensitive). Unknown: 404 page.
3. The Worker answers `302` with `Cache-Control: no-store`, so browsers do not cache the redirect and skip the count.
4. `executionCtx.waitUntil` runs `UPDATE links SET clicks = clicks + 1` after the response is sent, so the visitor never waits for it. `HEAD` requests are redirected but not counted.

### Database schema

One D1 table, created by `migrations/0001_create_links.sql`:

| Column | Type | Notes |
| --- | --- | --- |
| `slug` | `TEXT` | primary key |
| `url` | `TEXT NOT NULL` | normalized long URL |
| `clicks` | `INTEGER NOT NULL DEFAULT 0` | incremented on each `GET` visit |
| `created_at` | `TEXT NOT NULL` | ISO 8601; ISO strings sort in time order, so the list sorts by it directly |

Every query uses bound parameters (`?`), never string concatenation.

### Security

- **Admin token:** `ADMIN_TOKEN` is a Worker secret, never in the code or the repo. Tokens are compared in constant time (SHA-256 of both, then `crypto.subtle.timingSafeEqual`), so response time does not leak how much of a guess was right. If the secret is missing or shorter than 32 characters, the API fails closed with `500`.
- **Admin page:** the HTML is public but holds no data; everything is fetched from `/api` with the token. The token lives in `sessionStorage` (this tab only, cleared on Lock or when the tab closes), never in `localStorage`. API data is written with `textContent`, never as HTML.
- **Security headers on `/admin`:** a Content Security Policy that only allows the page's own nonce-tagged script and style and only talks to its own origin, plus `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`.
- **Input rules:** only `http`/`https` URLs (no `javascript:` or `data:`), slugs limited to `^[a-zA-Z0-9_-]{1,32}$`, and the app's own paths (`admin`, `api`, `assets`, `favicon.ico`, `health`) reserved in any letter case.
- **Rate limiting:** `/api` allows 20 requests a minute per IP, checked before the token, so wrong guesses count too and brute-forcing the token is slow. Short links allow 100 visits a minute per IP, so one client cannot flood the click counter. If the limiter itself fails, requests go through (fail open).
- **Privacy:** the click counter stores a number only, no IP address, user agent or other personal data. The 404 page never echoes the requested slug.

## Run it locally

Requirements: Node.js 22.19 or newer (`.nvmrc` pins 22, so `nvm use` picks it).

```bash
nvm use
npm install
```

Create a local admin token (random, at least 32 characters). `.dev.vars` is gitignored:

```bash
echo "ADMIN_TOKEN=$(openssl rand -base64 32)" > .dev.vars
```

Create the local database table and start the dev server:

```bash
npx wrangler d1 migrations apply url-shortener --local
npm run dev
```

The app runs at http://localhost:8787. Open http://localhost:8787/admin and paste the token from `.dev.vars`.

## Tests

```bash
npm test            # run the suite once
npm run test:watch  # watch mode
npm run typecheck   # tsc --noEmit
```

## API

All `/api` routes need `Authorization: Bearer <ADMIN_TOKEN>`. Without it they return `401`.

**Create a link:** `POST /api/links` with a JSON body `{ "url": "https://example.com", "slug": "cv" }`. `slug` is optional; leave it out or send `""` for a random one.

| Status | Meaning |
| --- | --- |
| `201` | Created. The body has `slug`, `url`, `clicks`, `created_at` and `shortUrl`. |
| `400` | Invalid JSON, a URL that is not absolute `http`/`https`, or an invalid slug. |
| `401` | Missing or wrong token. |
| `409` | The slug already exists. |
| `429` | Too many requests from this IP (over 20 `/api` requests a minute). The `Retry-After` header says how many seconds to wait. |
| `500` | `ADMIN_TOKEN` is missing or shorter than 32 characters, or no free random slug was found after 5 tries. |

Slugs match `^[a-zA-Z0-9_-]{1,32}$`, are case-sensitive, and cannot be `admin`, `api`, `assets`, `favicon.ico` or `health` (in any letter case).

**List links:** `GET /api/links` returns `{ "links": [...] }`, newest first.

## Deploy

1. Log in: `npx wrangler login`
2. Create the database and copy the printed `database_id` into `wrangler.toml`:
   ```bash
   npx wrangler d1 create url-shortener
   ```
3. Create the table in the remote database:
   ```bash
   npx wrangler d1 migrations apply url-shortener --remote
   ```
4. First deploy, together with the production admin token. `wrangler.toml` lists `ADMIN_TOKEN` as a required secret, so a new Worker cannot be deployed without it. Put a new random token (at least 32 characters, not the local one; keep a copy in your password manager) in a gitignored file, deploy, then delete the file:
   ```bash
   echo "ADMIN_TOKEN=<your new token>" > .dev.vars.production
   npm run deploy -- --secrets-file .dev.vars.production
   rm .dev.vars.production
   ```
5. Later deploys need only `npm run deploy`. To change the token afterwards:
   ```bash
   npx wrangler secret put ADMIN_TOKEN
   ```
