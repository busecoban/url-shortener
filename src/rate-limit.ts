import { createMiddleware } from "hono/factory";

// The rate limiting bindings declared in wrangler.toml ([[ratelimits]]).
export type RateLimiterName = "API_RATE_LIMITER" | "REDIRECT_RATE_LIMITER";

// Seconds a blocked client should wait. Keep it equal to `period` in wrangler.toml.
export const RETRY_AFTER_SECONDS = 60;

export const TOO_MANY_REQUESTS = "Too many requests, please try again in a minute";

// Limits how many requests one client can make per period, using a Cloudflare
// rate limiting binding. Over the limit, the request gets `429 Too Many Requests`,
// as JSON for API clients (the admin page shows `error`) or as plain text for
// browser visitors of short links.
//
// The client is identified by its IP address (CF-Connecting-IP), because the
// app has no user accounts. The IP is only passed to the limiter, never stored.
// Cloudflare counts per data center and only approximately, which is enough to
// stop token guessing and click flooding.
export function rateLimit(name: RateLimiterName, format: "json" | "text") {
  return createMiddleware<{ Bindings: Env }>(async (c, next) => {
    const key = c.req.header("CF-Connecting-IP") ?? "unknown";

    let allowed = true;
    try {
      const outcome = await c.env[name].limit({ key });
      allowed = outcome.success;
    } catch (error) {
      // Fail open: if the limiter itself breaks, keep the app working.
      console.error(`Rate limiter ${name} failed`, error);
    }

    if (!allowed) {
      c.header("Retry-After", String(RETRY_AFTER_SECONDS));
      return format === "json"
        ? c.json({ error: TOO_MANY_REQUESTS }, 429)
        : c.text(TOO_MANY_REQUESTS, 429);
    }

    await next();
  });
}
