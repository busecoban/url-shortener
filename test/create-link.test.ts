import { env, exports } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLink, insertLink, listLinks } from "../src/db";
import { MAX_SLUG_ATTEMPTS } from "../src/routes/api";

const ENDPOINT = "http://example.com/api/links";

function createLink(body: unknown, token: string | null = env.ADMIN_TOKEN) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token !== null) {
    headers.Authorization = `Bearer ${token}`;
  }
  return exports.default.fetch(ENDPOINT, {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

// Makes crypto.getRandomValues return all zeros, so generateSlug() returns "aaaaaa".
// Assumes one getRandomValues call per slug, because 0 bytes are never skipped.
function alwaysGenerate(times: number) {
  const spy = vi.spyOn(crypto, "getRandomValues");
  for (let i = 0; i < times; i++) {
    spy.mockImplementationOnce(<T extends ArrayBufferView | null>(array: T): T => {
      (array as unknown as Uint8Array).fill(0);
      return array;
    });
  }
}

describe("POST /api/links", () => {
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM links").run();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("auth", () => {
    it("returns 401 without a token and stores nothing", async () => {
      const response = await createLink({ url: "https://example.com", slug: "cv" }, null);

      expect(response.status).toBe(401);
      expect(await listLinks(env.DB)).toEqual([]);
    });

    it("checks the token before reading the body", async () => {
      const response = await createLink("{not json", null);

      expect(response.status).toBe(401);
    });

    it("returns 401 with a wrong token and stores nothing", async () => {
      const response = await createLink({ url: "https://example.com", slug: "cv" }, "wrong-token");

      expect(response.status).toBe(401);
      expect(await listLinks(env.DB)).toEqual([]);
    });
  });

  describe("success", () => {
    it("creates a link with a custom slug", async () => {
      const response = await createLink({ url: "https://example.com/my-cv", slug: "cv" });

      expect(response.status).toBe(201);
      const body = await response.json<Record<string, unknown>>();
      expect(body).toMatchObject({
        slug: "cv",
        url: "https://example.com/my-cv",
        clicks: 0,
        shortUrl: "http://example.com/cv",
      });
      expect(typeof body.created_at).toBe("string");
      expect(await getLink(env.DB, "cv")).toMatchObject({ url: "https://example.com/my-cv" });
    });

    it.each([
      ["no slug", { url: "https://example.com" }],
      ["an empty slug", { url: "https://example.com", slug: "" }],
    ])("creates a random 6-character slug when given %s", async (_name, input) => {
      const response = await createLink(input);

      expect(response.status).toBe(201);
      const { slug, shortUrl } = await response.json<{ slug: string; shortUrl: string }>();
      expect(slug).toMatch(/^[a-zA-Z0-9]{6}$/);
      expect(shortUrl).toBe(`http://example.com/${slug}`);
      expect(await getLink(env.DB, slug)).not.toBeNull();
    });

    it("stores the normalized URL", async () => {
      const response = await createLink({ url: "  https://Example.COM  ", slug: "norm" });

      expect(response.status).toBe(201);
      expect((await getLink(env.DB, "norm"))?.url).toBe("https://example.com/");
    });
  });

  describe("invalid input", () => {
    it.each([
      ["broken JSON", "{not json"],
      ["a JSON array", "[]"],
      ["a JSON string", '"https://example.com"'],
      ["JSON null", "null"],
    ])("returns 400 for %s", async (_name, rawBody) => {
      const response = await createLink(rawBody);

      expect(response.status).toBe(400);
      expect(await response.json()).toHaveProperty("error");
    });

    it.each([
      ["a missing url", {}],
      ["a url that is not a string", { url: 42 }],
      ["an ftp url", { url: "ftp://example.com/file" }],
      ["a javascript url", { url: "javascript:alert(1)" }],
      ["a relative url", { url: "/somewhere" }],
      ["a slug with a slash", { url: "https://example.com", slug: "a/b" }],
      ["a slug that is too long", { url: "https://example.com", slug: "x".repeat(33) }],
      ["a slug that is not a string", { url: "https://example.com", slug: 123 }],
      ["a null slug", { url: "https://example.com", slug: null }],
      ["the reserved slug admin", { url: "https://example.com", slug: "admin" }],
      ["the reserved slug Health", { url: "https://example.com", slug: "Health" }],
    ])("returns 400 for %s and stores nothing", async (_name, input) => {
      const response = await createLink(input);

      expect(response.status).toBe(400);
      expect(await response.json()).toHaveProperty("error");
      expect(await listLinks(env.DB)).toEqual([]);
    });
  });

  describe("slug conflicts", () => {
    it("returns 409 for an existing slug and keeps the original link", async () => {
      await insertLink(env.DB, { slug: "cv", url: "https://example.com/original" });

      const response = await createLink({ url: "https://example.com/other", slug: "cv" });

      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "Slug already exists" });
      expect((await getLink(env.DB, "cv"))?.url).toBe("https://example.com/original");
    });

    it("tries another random slug when the first one is taken", async () => {
      await insertLink(env.DB, { slug: "aaaaaa", url: "https://example.com/taken" });
      alwaysGenerate(1); // first attempt: "aaaaaa" (taken), then real randomness

      const response = await createLink({ url: "https://example.com/new" });

      expect(response.status).toBe(201);
      const { slug } = await response.json<{ slug: string }>();
      expect(slug).not.toBe("aaaaaa");
      expect((await getLink(env.DB, "aaaaaa"))?.url).toBe("https://example.com/taken");
    });

    it(`returns 500 when all ${MAX_SLUG_ATTEMPTS} random slugs are taken`, async () => {
      await insertLink(env.DB, { slug: "aaaaaa", url: "https://example.com/taken" });
      alwaysGenerate(MAX_SLUG_ATTEMPTS);

      const response = await createLink({ url: "https://example.com/new" });

      expect(response.status).toBe(500);
      expect(await response.json()).toHaveProperty("error");
      expect(await listLinks(env.DB)).toHaveLength(1);
    });
  });
});
