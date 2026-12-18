import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";

const ENDPOINT = "http://example.com/api/links";

function listLinks(token: string | null = env.ADMIN_TOKEN) {
  const headers: Record<string, string> = token === null ? {} : { Authorization: `Bearer ${token}` };
  return exports.default.fetch(ENDPOINT, { headers });
}

async function insert(slug: string, url: string, createdAt: string, clicks = 0) {
  await env.DB.prepare("INSERT INTO links (slug, url, clicks, created_at) VALUES (?, ?, ?, ?)")
    .bind(slug, url, clicks, createdAt)
    .run();
}

describe("GET /api/links", () => {
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM links").run();
  });

  it("returns 401 without a token", async () => {
    await insert("cv", "https://example.com/cv", "2026-01-01T00:00:00.000Z");

    const response = await listLinks(null);

    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain("example.com/cv");
  });

  it("returns 401 with a wrong token", async () => {
    const response = await listLinks("wrong-token");

    expect(response.status).toBe(401);
  });

  it("returns an empty list when there are no links", async () => {
    const response = await listLinks();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ links: [] });
  });

  it("returns all links newest first with clicks and the short URL", async () => {
    await insert("old", "https://example.com/old", "2026-01-01T00:00:00.000Z", 7);
    await insert("new", "https://example.com/new", "2026-06-01T00:00:00.000Z", 2);

    const response = await listLinks();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      links: [
        {
          slug: "new",
          url: "https://example.com/new",
          clicks: 2,
          created_at: "2026-06-01T00:00:00.000Z",
          shortUrl: "http://example.com/new",
        },
        {
          slug: "old",
          url: "https://example.com/old",
          clicks: 7,
          created_at: "2026-01-01T00:00:00.000Z",
          shortUrl: "http://example.com/old",
        },
      ],
    });
  });
});
