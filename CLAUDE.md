# CLAUDE.md

This file gives Claude Code guidance for working in this repository.

## Project overview

url-shortener is a personal URL shortener: short, memorable links that anyone can open, while only the admin can create them. It runs on Cloudflare Workers as a public portfolio project. See SPEC.md for the full specification.

The MVP is finished: all nine steps in PLAN.md are done, and the app is live at https://url-shortener.busecoban.workers.dev. Step 10 (per-IP rate limiting) is done after the MVP. Out-of-scope ideas are listed in SPEC.md.

### Stack
- TypeScript with Hono on Cloudflare Workers
- Cloudflare D1 (SQLite) for storage: one `links` table (`slug`, `url`, `clicks`, `created_at`)
- Vitest with `@cloudflare/vitest-plugin` for tests (the renamed successor of `@cloudflare/vitest-pool-workers`)
- Cloudflare rate limiting bindings `API_RATE_LIMITER` (20/min) and `REDIRECT_RATE_LIMITER` (100/min), keyed by client IP, in `src/rate-limit.ts`
- Wrangler for local dev and deploy to `*.workers.dev`; admin token stored as the `ADMIN_TOKEN` secret

### Routes
- `/` public landing page
- `/health` returns `ok`
- `/admin` admin page; its link data comes from the token-protected API
- `GET /api/links` list all links (admin token required)
- `POST /api/links` create a link (admin token required)
- `GET /:slug` 302 redirect to the long URL and click count increment; 404 page for unknown slugs
- `/api/*` and `/:slug` are rate limited per IP (`429` with `Retry-After`); `/`, `/health` and `/admin` are not

### Commands
- `npm install`: install dependencies
- `npm run dev`: run locally with Wrangler at http://localhost:8787
- `npm test`: run the Vitest suite once in the Workers runtime
- `npm run test:watch`: run the tests in watch mode
- `npm run typecheck`: type-check with `tsc --noEmit`
- `npm run cf-typegen`: regenerate `worker-configuration.d.ts` after changing `wrangler.toml`
- `npm run deploy`: deploy with `wrangler deploy` (ask Buse first)

## Rules
- Read SPEC.md first.
- Every feature: plan → code → test-runner → reviewer.
- Code without tests is not done.
- Ask me before any push, deploy or delete.
- Use English for code, comments, commit messages, file names, agent names and technical terms.
- Explain things to me in Turkish, keeping technical terms in English.
