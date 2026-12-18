// Data access layer for the `links` table. Every query uses bound parameters.

export interface Link {
  slug: string;
  url: string;
  clicks: number;
  created_at: string;
}

// Inserts a new link. Returns the stored link, or null if the slug is taken.
export async function insertLink(
  db: D1Database,
  input: { slug: string; url: string },
): Promise<Link | null> {
  const createdAt = new Date().toISOString();
  return db
    .prepare(
      `INSERT INTO links (slug, url, created_at) VALUES (?, ?, ?)
       ON CONFLICT (slug) DO NOTHING
       RETURNING slug, url, clicks, created_at`,
    )
    .bind(input.slug, input.url, createdAt)
    .first<Link>();
}

// Returns the link for a slug, or null if it does not exist.
export async function getLink(db: D1Database, slug: string): Promise<Link | null> {
  return db
    .prepare("SELECT slug, url, clicks, created_at FROM links WHERE slug = ?")
    .bind(slug)
    .first<Link>();
}

// Returns all links, newest first.
export async function listLinks(db: D1Database): Promise<Link[]> {
  const { results } = await db
    .prepare(
      "SELECT slug, url, clicks, created_at FROM links ORDER BY created_at DESC, slug ASC",
    )
    .all<Link>();
  return results;
}

// Adds one click. Returns false if the slug does not exist.
export async function incrementClicks(db: D1Database, slug: string): Promise<boolean> {
  const result = await db
    .prepare("UPDATE links SET clicks = clicks + 1 WHERE slug = ?")
    .bind(slug)
    .run();
  return result.meta.changes > 0;
}
