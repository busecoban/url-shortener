-- Short links: one row per slug.
CREATE TABLE links (
  slug TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL -- ISO 8601, e.g. 2026-12-18T21:00:00.000Z
);
