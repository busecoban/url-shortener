# url-shortener

A personal URL shortener: short, memorable links that anyone can open, while only the admin can create them. It runs on Cloudflare Workers with a D1 (SQLite) database.

Live: _added after the first deploy_

## Features

- **Redirect:** `GET /:slug` answers with a `302` to the long URL, or a friendly 404 page.
- **Click counter:** every visit adds one click after the response is sent, so redirects stay fast. No IP address or other personal data is stored.
- **Admin page:** `/admin` creates links (custom slug or a random 6-character one) and lists them with their click counts.
- **Admin API:** `POST /api/links` and `GET /api/links`, protected by a bearer token.
- **Landing page:** `/` explains the project.

## Tech stack

- TypeScript with [Hono](https://hono.dev) on [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- [Cloudflare D1](https://developers.cloudflare.com/d1/) for storage: one `links` table (`slug`, `url`, `clicks`, `created_at`)
- [Vitest](https://vitest.dev) with `@cloudflare/vitest-plugin`, so tests run in the real Workers runtime
- [Wrangler](https://developers.cloudflare.com/workers/wrangler/) for local development and deploys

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
