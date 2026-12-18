import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

describe("GET /health", () => {
  it("returns 200 with body ok", async () => {
    const response = await exports.default.fetch("http://example.com/health");

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
  });

  it("returns 404 for an unknown path", async () => {
    const response = await exports.default.fetch("http://example.com/does-not-exist");

    expect(response.status).toBe(404);
  });
});
