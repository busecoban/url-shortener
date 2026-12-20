import { Hono } from "hono";
import { getLink, incrementClicks } from "../db";
import { rateLimit } from "../rate-limit";
import { isValidSlug } from "../validation";
import { notFoundPage } from "../views/not-found";

const redirect = new Hono<{ Bindings: Env }>();

// Send visitors of a short link to its long URL. Rate limited, so one client
// cannot inflate click counts or flood the database with lookups.
redirect.get("/:slug", rateLimit("REDIRECT_RATE_LIMITER", "text"), async (c) => {
  const slug = c.req.param("slug");
  const link = isValidSlug(slug) ? await getLink(c.env.DB, slug) : null;
  if (!link) {
    return c.html(notFoundPage, 404);
  }

  // Count only real visits. HEAD requests (link checkers) get the same answer
  // but no click. The count runs after the response is sent, so the redirect
  // never waits for it, and stores no personal data.
  if (c.req.method === "GET") {
    c.executionCtx.waitUntil(
      incrementClicks(c.env.DB, slug).catch((error) => {
        console.error("Could not count click", error);
      }),
    );
  }

  // no-store: a cached redirect would skip the Worker and the click count.
  c.header("Cache-Control", "no-store");
  return c.redirect(link.url, 302);
});

export default redirect;
