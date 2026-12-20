import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLink, insertLink } from "../src/db";
import app from "../src/index";
import { RETRY_AFTER_SECONDS, TOO_MANY_REQUESTS, rateLimit } from "../src/rate-limit";

// A fake limiter that answers with the given outcome and records each key.
function fakeLimiter(success: boolean) {
  return { limit: vi.fn(async (_options: RateLimitOptions) => ({ success })) };
}

// A tiny app with one rate limited route, only for the middleware tests.
const testApp = new Hono<{ Bindings: Env }>();
testApp.get("/limited", rateLimit("API_RATE_LIMITER", "json"), (c) => c.text("allowed"));
testApp.get("/limited-text", rateLimit("API_RATE_LIMITER", "text"), (c) => c.text("allowed"));

function requestLimited(
  limiter: { limit: RateLimit["limit"] },
  headers: Record<string, string> = {},
  path = "/limited",
) {
  return testApp.request(path, { headers }, { ...env, API_RATE_LIMITER: limiter } as Env);
}

// Calls the real app and waits for waitUntil work (the click count) to finish.
async function call(path: string, init: RequestInit = {}) {
  const ctx = createExecutionContext();
  const response = await app.fetch(new Request(`http://example.com${path}`, init), env, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

describe("rateLimit middleware", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lets the request through while the client is under the limit", async () => {
    const response = await requestLimited(fakeLimiter(true));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("allowed");
  });

  it("returns 429 with Retry-After and a JSON error once the client is over the limit", async () => {
    const response = await requestLimited(fakeLimiter(false));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe(String(RETRY_AFTER_SECONDS));
    expect(await response.json()).toEqual({ error: TOO_MANY_REQUESTS });
  });

  it("returns a plain text 429 in text format", async () => {
    const response = await requestLimited(fakeLimiter(false), {}, "/limited-text");

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe(String(RETRY_AFTER_SECONDS));
    expect(response.headers.get("Content-Type")).toContain("text/plain");
    expect(await response.text()).toBe(TOO_MANY_REQUESTS);
  });

  it("counts each client by its CF-Connecting-IP address", async () => {
    const limiter = fakeLimiter(true);

    await requestLimited(limiter, { "CF-Connecting-IP": "203.0.113.7" });

    expect(limiter.limit).toHaveBeenCalledWith({ key: "203.0.113.7" });
  });

  it("uses one shared key when the IP header is missing", async () => {
    const limiter = fakeLimiter(true);

    await requestLimited(limiter);

    expect(limiter.limit).toHaveBeenCalledWith({ key: "unknown" });
  });

  it("lets the request through and logs when the limiter fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const limiter = { limit: vi.fn(async () => Promise.reject(new Error("limiter down"))) };

    const response = await requestLimited(limiter);

    expect(response.status).toBe(200);
    expect(log).toHaveBeenCalledWith("Rate limiter API_RATE_LIMITER failed", expect.any(Error));
  });
});

describe("rate limited routes", () => {
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM links").run();
    await insertLink(env.DB, { slug: "cv", url: "https://example.com/my-cv" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function blockApi() {
    return vi.spyOn(env.API_RATE_LIMITER, "limit").mockResolvedValue({ success: false });
  }

  function blockRedirects() {
    return vi.spyOn(env.REDIRECT_RATE_LIMITER, "limit").mockResolvedValue({ success: false });
  }

  it("returns 429 for POST /api/links over the limit and stores nothing", async () => {
    blockApi();

    const response = await call("/api/links", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.ADMIN_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://example.com/new", slug: "new" }),
    });

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: TOO_MANY_REQUESTS });
    expect(await getLink(env.DB, "new")).toBeNull();
  });

  it("returns 429 for GET /api/links over the limit", async () => {
    blockApi();

    const response = await call("/api/links", { headers: { Authorization: `Bearer ${env.ADMIN_TOKEN}` } });

    expect(response.status).toBe(429);
  });

  it("checks the limit before the token, so wrong tokens are counted too", async () => {
    const limit = blockApi();

    const response = await call("/api/links", { headers: { Authorization: "Bearer wrong-token" } });

    expect(response.status).toBe(429);
    expect(limit).toHaveBeenCalledTimes(1);
  });

  it("counts /api requests by client IP", async () => {
    const limit = vi.spyOn(env.API_RATE_LIMITER, "limit");

    await call("/api/links", {
      headers: { Authorization: `Bearer ${env.ADMIN_TOKEN}`, "CF-Connecting-IP": "198.51.100.1" },
    });

    expect(limit).toHaveBeenCalledWith({ key: "198.51.100.1" });
  });

  it("returns 429 for a short link over the limit, without redirecting or counting a click", async () => {
    blockRedirects();

    const response = await call("/cv");

    expect(response.status).toBe(429);
    expect(await response.text()).toBe(TOO_MANY_REQUESTS);
    expect(response.headers.get("Location")).toBeNull();
    expect((await getLink(env.DB, "cv"))?.clicks).toBe(0);
  });

  it("still redirects under the limit", async () => {
    const limit = vi.spyOn(env.REDIRECT_RATE_LIMITER, "limit");

    const response = await call("/cv", { headers: { "CF-Connecting-IP": "198.51.100.2" } });

    expect(response.status).toBe(302);
    expect(limit).toHaveBeenCalledWith({ key: "198.51.100.2" });
  });

  it("uses separate limits for /api and short links", async () => {
    blockApi();

    const response = await call("/cv");

    expect(response.status).toBe(302);
  });

  it.each(["/", "/health", "/admin"])("does not rate limit %s", async (path) => {
    const api = blockApi();
    const redirects = blockRedirects();

    const response = await call(path);

    expect(response.status).toBe(200);
    expect(api).not.toHaveBeenCalled();
    expect(redirects).not.toHaveBeenCalled();
  });
});
