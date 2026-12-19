import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { insertLink } from "../src/db";
import { DEMO_SLUG, REPO_URL } from "../src/views/landing";

function get(path: string, headers: Record<string, string> = {}) {
  return exports.default.fetch(`http://example.com${path}`, { headers, redirect: "manual" });
}

describe("GET /", () => {
  it("serves the public landing page", async () => {
    const response = await get("/");

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain("<h1>url-shortener</h1>");
    expect(html).toContain("Cloudflare Workers");
  });

  it("links to the GitHub repo and the demo short link", async () => {
    const html = await (await get("/")).text();

    expect(REPO_URL).toBe("https://github.com/busecoban/url-shortener");
    expect(html).toContain(`href="${REPO_URL}"`);
    expect(html).toContain(`href="/${DEMO_SLUG}"`);
  });
});

describe("routes that the /:slug redirect must not catch", () => {
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM links").run();
    // Even if such rows existed (for example added by hand), the app routes must win.
    await env.DB.batch(
      ["admin", "api", "health"].map((slug) =>
        env.DB.prepare("INSERT INTO links (slug, url, created_at) VALUES (?, ?, ?)").bind(
          slug,
          "https://example.com/hijacked",
          "2026-01-01T00:00:00.000Z",
        ),
      ),
    );
  });

  it("serves /admin as the admin page", async () => {
    const response = await get("/admin");

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('id="create-form"');
  });

  it("keeps /api/links behind the admin token", async () => {
    expect((await get("/api/links")).status).toBe(401);
    expect((await get("/api/links", { Authorization: `Bearer ${env.ADMIN_TOKEN}` })).status).toBe(200);
  });

  it("serves /health", async () => {
    expect(await (await get("/health")).text()).toBe("ok");
  });

  it("still redirects a normal slug", async () => {
    await insertLink(env.DB, { slug: DEMO_SLUG, url: REPO_URL });

    const response = await get(`/${DEMO_SLUG}`);

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(REPO_URL);
  });
});
