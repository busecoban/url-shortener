import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requireAdmin } from "../src/auth";

// A tiny app with one protected route, only for these tests.
const app = new Hono<{ Bindings: { ADMIN_TOKEN?: string } }>();
app.get("/protected", requireAdmin, (c) => c.text("secret area"));

function request(
  headers: Record<string, string> = {},
  bindings: { ADMIN_TOKEN?: string } = { ADMIN_TOKEN: env.ADMIN_TOKEN },
) {
  return app.request("/protected", { headers }, bindings);
}

describe("requireAdmin", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses a test token that is long enough", () => {
    expect(env.ADMIN_TOKEN.length).toBeGreaterThanOrEqual(32);
  });

  it("lets a request with the correct token through", async () => {
    const response = await request({ Authorization: `Bearer ${env.ADMIN_TOKEN}` });

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("secret area");
  });

  it("returns 401 without an Authorization header", async () => {
    const response = await request();

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it.each([
    ["a wrong token", "Bearer wrong-token"],
    ["a token with one character changed", `Bearer ${env.ADMIN_TOKEN.slice(0, -1)}X`],
    ["a prefix of the token", `Bearer ${env.ADMIN_TOKEN.slice(0, 10)}`],
    ["the token with extra characters", `Bearer ${env.ADMIN_TOKEN}x`],
    ["an empty Bearer value", "Bearer "],
    ["a lowercase scheme", `bearer ${env.ADMIN_TOKEN}`],
    ["the Basic scheme", `Basic ${env.ADMIN_TOKEN}`],
    ["the token without a scheme", env.ADMIN_TOKEN],
  ])("returns 401 for %s", async (_name, authorization) => {
    const response = await request({ Authorization: authorization });

    expect(response.status).toBe(401);
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["shorter than 32 characters", "short-token"],
  ])("returns 500 and lets no one in when ADMIN_TOKEN is %s", async (_name, secret) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    // Even a request that sends the same (weak) value must be refused.
    const response = await request({ Authorization: `Bearer ${secret}` }, { ADMIN_TOKEN: secret });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Server misconfigured" });
    expect(log).toHaveBeenCalledWith("ADMIN_TOKEN is missing or shorter than 32 characters");
  });
});
