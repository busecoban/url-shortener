import { env, exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { insertLink } from "../src/db";

function getAdminPage() {
  return exports.default.fetch("http://example.com/admin");
}

describe("GET /admin", () => {
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM links").run();
  });

  it("serves the admin page as HTML without a token", async () => {
    const response = await getAdminPage();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain('name="token"');
    expect(html).toContain('type="password"');
    expect(html).toContain('id="create-form"');
    expect(html).toContain('name="url"');
    expect(html).toContain('name="slug"');
    expect(html).toContain('id="lock"');
  });

  it("is not caught by the /:slug redirect route", async () => {
    const response = await getAdminPage();

    expect(response.status).toBe(200);
    expect(response.headers.get("Location")).toBeNull();
  });

  it("never uses localStorage and keeps the token in sessionStorage", async () => {
    const html = await (await getAdminPage()).text();

    expect(html).not.toContain("localStorage");
    expect(html).toContain("sessionStorage");
  });

  it("never writes API data as HTML", async () => {
    const html = await (await getAdminPage()).text();

    expect(html).not.toContain("innerHTML");
    expect(html).not.toContain("insertAdjacentHTML");
    expect(html).not.toContain("document.write");
  });

  it("contains no link data, even when links exist", async () => {
    await insertLink(env.DB, { slug: "secret-slug", url: "https://example.com/private-page" });

    const html = await (await getAdminPage()).text();

    expect(html).not.toContain("secret-slug");
    expect(html).not.toContain("private-page");
  });

  it("sends strict security headers", async () => {
    const response = await getAdminPage();

    const csp = response.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("allows only its own script and style through a fresh nonce", async () => {
    const first = await getAdminPage();
    const second = await getAdminPage();
    const nonce = /script-src 'nonce-([^']+)'/.exec(first.headers.get("Content-Security-Policy") ?? "")?.[1];

    expect(nonce).toBeTruthy();
    const html = await first.text();
    expect(html).toContain(`<script nonce="${nonce}">`);
    expect(html).toContain(`<style nonce="${nonce}">`);
    expect(second.headers.get("Content-Security-Policy")).not.toContain(nonce);
  });
});
