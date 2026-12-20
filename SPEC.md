# url-shortener

## Goal
A personal URL shortener for Buse: short, memorable links that anyone can open, with link creation kept private, deployed on the edge as a public portfolio project.

## MVP features
- [x] **Create short link (admin only):** a form and a `POST /api/links` endpoint protected by an admin token. Takes a long URL and an optional custom slug; without one, it generates a random 6-character slug.
- [x] **Redirect:** `GET /:slug` answers with a `302` redirect to the long URL, or a friendly 404 page if the slug does not exist.
- [x] **Click counter:** every redirect increments the link's click count, without slowing the redirect down.
- [x] **Admin link list:** a page listing all links with their slug, long URL, creation date and click count.
- [x] **Public landing page:** `/` explains what the project is, how it is built, and links to the GitHub repo and a demo short link.
- [x] **Rate limiting:** each client IP may make at most 20 `/api` requests and 100 short link visits per minute; over that, the app answers `429 Too Many Requests` with `Retry-After` (JSON for `/api`, plain text for short links). This slows down admin token guessing and click flooding. It uses Cloudflare's rate limiting binding, which counts per data center and approximately, and the IP is never stored.

## Out of scope
- Link creation by visitors, user accounts and login (v2 candidate)
- Spam and phishing protection (only needed once creation is public)
- Detailed analytics: country, referrer, device, charts
- Editing or deleting links from the UI (use `wrangler d1 execute` if needed)
- Custom domain (start on the free `*.workers.dev` subdomain)
- Link expiration, QR codes, bulk import
- CI/CD auto-deploy (deploy manually with `wrangler deploy` first)

## User flow
1. Buse opens `/admin`, enters the admin token, pastes a long URL and optionally a slug such as `cv`.
2. The app validates the input and shows the new short link, ready to copy.
3. Buse shares `https://<app>.workers.dev/cv`.
4. A visitor opens the short link and is redirected to the long URL; the click count goes up by one.
5. Buse opens the admin list to see how many times each link was clicked.

## Data model
- **Link:** `slug` (text, primary key), `url` (text), `clicks` (integer, default 0), `created_at` (text, ISO 8601)

Validation rules:
- `url` must be an absolute `http` or `https` URL.
- `slug` matches `^[a-zA-Z0-9_-]{1,32}$` and is not reserved (`admin`, `api`, `assets`, `favicon.ico`, `health`), compared case-insensitively.
- A slug that already exists returns `409 Conflict`.
- The click counter stores no IP address or personal data.

## Tech stack and rationale

### Option A: TypeScript + Cloudflare Workers (chosen)
- **Language / framework:** TypeScript with Hono (a small, Express-like router built for the edge)
- **Database:** Cloudflare D1 (SQLite at the edge)
- **Tests:** Vitest with `@cloudflare/vitest-plugin` (formerly `@cloudflare/vitest-pool-workers`; tests run in the real Workers runtime)
- **Deploy:** `wrangler deploy` to a free `*.workers.dev` subdomain; admin token stored with `wrangler secret put ADMIN_TOKEN`
- **Pros:** TypeScript is one of the most in-demand languages in the industry; the project directly teaches edge architecture and deploy, the two learning goals; free tier is enough; redirects are fast worldwide.
- **Cons:** Workers is not plain Node.js, so some npm packages do not run; D1 and Wrangler are Cloudflare-specific.

### Option B: Python + FastAPI on Railway
- **Language / framework:** Python with FastAPI
- **Database:** SQLite or Postgres on Railway
- **Deploy:** Railway from the GitHub repo
- **Pros:** Python is also an industry standard and easy to read; FastAPI gives automatic API docs; a classic server model is easy to reason about.
- **Cons:** It is a regular single-region server, so it does not teach edge architecture; Railway's free usage is limited.

**Decision:** Option A. TypeScript is a language every computer engineer should be strong in, and Workers + D1 cover the project's learning goals (deploy and edge architecture) directly, at no cost.

## Definition of done
- The app is live on `*.workers.dev`, and the landing page is publicly reachable.
- Buse can create a link from `/admin` with and without a custom slug; requests without the token get `401`.
- Short links redirect correctly, unknown slugs show the 404 page, and click counts go up.
- Tests cover slug generation, validation, auth, redirect, the click counter and rate limiting, and they all pass.
- The repo is on GitHub with a README (what it does, how to run it locally, how to deploy).
- Buse uses it for one week and shares at least 5 real short links.
