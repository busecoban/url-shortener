import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { getLink, incrementClicks, insertLink, listLinks } from "../src/db";

describe("links data access", () => {
  // D1 storage is shared between tests in this file, so start each test with an empty table.
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM links").run();
  });

  it("runs an insert → get → increment → list cycle", async () => {
    const inserted = await insertLink(env.DB, { slug: "cv", url: "https://example.com/cv" });
    expect(inserted).toMatchObject({ slug: "cv", url: "https://example.com/cv", clicks: 0 });
    expect(new Date(inserted!.created_at).toISOString()).toBe(inserted!.created_at);

    expect(await getLink(env.DB, "cv")).toEqual(inserted);

    expect(await incrementClicks(env.DB, "cv")).toBe(true);
    expect(await incrementClicks(env.DB, "cv")).toBe(true);
    expect((await getLink(env.DB, "cv"))?.clicks).toBe(2);

    const links = await listLinks(env.DB);
    expect(links).toEqual([{ ...inserted, clicks: 2 }]);
  });

  it("returns null and keeps the original link when the slug is taken", async () => {
    await insertLink(env.DB, { slug: "dup", url: "https://example.com/first" });

    const second = await insertLink(env.DB, { slug: "dup", url: "https://example.com/second" });

    expect(second).toBeNull();
    expect((await getLink(env.DB, "dup"))?.url).toBe("https://example.com/first");
  });

  it("returns null for an unknown slug", async () => {
    expect(await getLink(env.DB, "missing")).toBeNull();
  });

  it("returns false when incrementing an unknown slug", async () => {
    expect(await incrementClicks(env.DB, "missing")).toBe(false);
  });

  it("returns an empty list when there are no links", async () => {
    expect(await listLinks(env.DB)).toEqual([]);
  });

  it("lists links newest first", async () => {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO links (slug, url, created_at) VALUES (?, ?, ?)").bind(
        "old",
        "https://example.com/old",
        "2026-01-01T00:00:00.000Z",
      ),
      env.DB.prepare("INSERT INTO links (slug, url, created_at) VALUES (?, ?, ?)").bind(
        "new",
        "https://example.com/new",
        "2026-06-01T00:00:00.000Z",
      ),
    ]);

    const slugs = (await listLinks(env.DB)).map((link) => link.slug);

    expect(slugs).toEqual(["new", "old"]);
  });
});
