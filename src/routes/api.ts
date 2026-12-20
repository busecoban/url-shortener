import { Hono } from "hono";
import { requireAdmin } from "../auth";
import { type Link, insertLink, listLinks } from "../db";
import { rateLimit } from "../rate-limit";
import { generateSlug } from "../slug";
import { isValidSlug, isValidUrl } from "../validation";

// How many random slugs to try before giving up (collisions are very unlikely).
export const MAX_SLUG_ATTEMPTS = 5;

const api = new Hono<{ Bindings: Env }>();

// The full short link for a slug, on the same origin the request came to.
function shortUrlFor(requestUrl: string, slug: string): string {
  return `${new URL(requestUrl).origin}/${slug}`;
}

// Every /api route is rate limited first, so wrong tokens count too and the
// token cannot be guessed by trying many values quickly.
api.use("*", rateLimit("API_RATE_LIMITER", "json"));
// Every /api route needs the admin token, checked before the body is read.
api.use("*", requireAdmin);

// List all links, newest first, each with its full short URL.
api.get("/links", async (c) => {
  const links = await listLinks(c.env.DB);
  return c.json({ links: links.map((link) => ({ ...link, shortUrl: shortUrlFor(c.req.url, link.slug) })) });
});

// Create a short link. Body: { url, slug? }. An empty slug means "pick one for me".
api.post("/links", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Body must be valid JSON" }, 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return c.json({ error: "Body must be a JSON object" }, 400);
  }
  const { url, slug } = body as Record<string, unknown>;

  if (typeof url !== "string" || !isValidUrl(url)) {
    return c.json({ error: "url must be an absolute http or https URL" }, 400);
  }
  // Store the normalized form: new URL() trims spaces and lowercases the host.
  const normalizedUrl = new URL(url).href;

  let link: Link | null;
  if (slug === undefined || slug === "") {
    link = await insertWithRandomSlug(c.env.DB, normalizedUrl);
    if (!link) {
      return c.json({ error: "Could not generate a free slug, please try again" }, 500);
    }
  } else {
    if (typeof slug !== "string" || !isValidSlug(slug)) {
      return c.json(
        { error: "slug must be 1-32 letters, digits, _ or - and not a reserved name" },
        400,
      );
    }
    link = await insertLink(c.env.DB, { slug, url: normalizedUrl });
    if (!link) {
      return c.json({ error: "Slug already exists" }, 409);
    }
  }

  return c.json({ ...link, shortUrl: shortUrlFor(c.req.url, link.slug) }, 201);
});

// Tries a few random slugs. Returns null if every one was already taken.
async function insertWithRandomSlug(db: D1Database, url: string): Promise<Link | null> {
  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
    const link = await insertLink(db, { slug: generateSlug(), url });
    if (link) {
      return link;
    }
  }
  return null;
}

export default api;
