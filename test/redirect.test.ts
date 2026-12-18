import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLink, insertLink } from "../src/db";
import app from "../src/index";

// Calls the app and waits for waitUntil work (the click count) to finish.
async function visit(path: string, method = "GET") {
  const ctx = createExecutionContext();
  const response = await app.fetch(new Request(`http://example.com${path}`, { method }), env, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

describe("GET /:slug", () => {
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM links").run();
    await insertLink(env.DB, { slug: "cv", url: "https://example.com/my-cv" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("redirects to the long URL with 302", async () => {
    const response = await visit("/cv");

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("https://example.com/my-cv");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("counts every visit", async () => {
    await visit("/cv");
    await visit("/cv");
    await visit("/cv");

    expect((await getLink(env.DB, "cv"))?.clicks).toBe(3);
  });

  it("redirects HEAD requests without counting them", async () => {
    const response = await visit("/cv", "HEAD");

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("https://example.com/my-cv");
    expect((await getLink(env.DB, "cv"))?.clicks).toBe(0);
  });

  it("treats slugs as case-sensitive", async () => {
    const response = await visit("/CV");

    expect(response.status).toBe(404);
    expect((await getLink(env.DB, "cv"))?.clicks).toBe(0);
  });

  it("shows the HTML 404 page for an unknown slug", async () => {
    const response = await visit("/missing");

    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain("This short link does not exist");
    expect(html).not.toContain("missing");
  });

  it.each(["/a.b", `/${"x".repeat(33)}`, "/assets", "/%3Cscript%3E"])(
    "shows the 404 page for the invalid or reserved slug %s",
    async (path) => {
      const response = await visit(path);

      expect(response.status).toBe(404);
      expect(await response.text()).toContain("This short link does not exist");
    },
  );

  it("still redirects when counting the click fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const realPrepare = env.DB.prepare.bind(env.DB);
    vi.spyOn(env.DB, "prepare").mockImplementation((query: string) => {
      if (query.startsWith("UPDATE")) {
        throw new Error("database unavailable");
      }
      return realPrepare(query);
    });

    const response = await visit("/cv");

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("https://example.com/my-cv");
    expect(log).toHaveBeenCalledWith("Could not count click", expect.any(Error));
  });

  it.each(["/cv/", "/a/b"])("shows the 404 page for %s, which no route matches", async (path) => {
    const response = await visit(path);

    expect(response.status).toBe(404);
    expect(await response.text()).toContain("This short link does not exist");
  });

  it("does not catch /health", async () => {
    const response = await visit("/health");

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
  });
});
