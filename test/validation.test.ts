import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS, isValidSlug, isValidUrl } from "../src/validation";

describe("isValidUrl", () => {
  it.each([
    "http://example.com",
    "https://example.com",
    "https://example.com/path?query=1#section",
    "https://sub.example.com:8443/a/b",
    "HTTPS://EXAMPLE.COM",
  ])("accepts %s", (url) => {
    expect(isValidUrl(url)).toBe(true);
  });

  it.each([
    "",
    "example.com",
    "/relative/path",
    "//example.com",
    "ftp://example.com/file",
    "javascript:alert(1)",
    "mailto:someone@example.com",
    "data:text/html,<script>alert(1)</script>",
    "http://",
    "not a url",
  ])("rejects %j", (url) => {
    expect(isValidUrl(url)).toBe(false);
  });
});

describe("isValidSlug", () => {
  it.each(["a", "cv", "my-link", "my_link", "ABC123", "x".repeat(32)])("accepts %j", (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each([
    "",
    "x".repeat(33),
    "has space",
    "a/b",
    "a.b",
    "şeker",
    "a?b",
    "%20",
  ])("rejects %j", (slug) => {
    expect(isValidSlug(slug)).toBe(false);
  });

  it.each(RESERVED_SLUGS)("rejects the reserved slug %j", (slug) => {
    expect(isValidSlug(slug)).toBe(false);
  });

  it.each(["Admin", "API", "Assets", "HEALTH"])("rejects reserved slugs in any case: %j", (slug) => {
    expect(isValidSlug(slug)).toBe(false);
  });

  it("reserves the app's own paths", () => {
    expect(RESERVED_SLUGS).toEqual(["admin", "api", "assets", "favicon.ico", "health"]);
  });
});
