# CLAUDE.md

This file gives Claude Code guidance for working in this repository.

## Project overview

url-shortener is a personal URL shortener: short, memorable links that anyone can open, while only the admin can create them. It runs on Cloudflare Workers as a public portfolio project. See SPEC.md for the full specification.

The work follows the steps in PLAN.md. Step 1 (project scaffold) is in place.

### Planned stack (from SPEC.md)
- TypeScript with Hono on Cloudflare Workers
- Cloudflare D1 (SQLite) for storage: one `links` table (`slug`, `url`, `clicks`, `created_at`)
- Vitest with `@cloudflare/vitest-plugin` for tests (the renamed successor of `@cloudflare/vitest-pool-workers`)
- Wrangler for local dev and deploy to `*.workers.dev`; admin token stored as the `ADMIN_TOKEN` secret

### Planned routes
- `/` public landing page
- `/admin` admin form and link list (admin token required)
- `POST /api/links` create a link (admin token required)
- `GET /:slug` 302 redirect to the long URL and click count increment; 404 page for unknown slugs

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
