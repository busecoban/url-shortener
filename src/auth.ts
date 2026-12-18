import { createMiddleware } from "hono/factory";

// ADMIN_TOKEN must be at least this long (see PLAN.md "Decisions").
export const MIN_TOKEN_LENGTH = 32;

// Lets a request through only if it has `Authorization: Bearer <ADMIN_TOKEN>`.
export const requireAdmin = createMiddleware<{ Bindings: { ADMIN_TOKEN?: string } }>(
  async (c, next) => {
    const expected = c.env.ADMIN_TOKEN;
    // Fail closed: a missing or weak secret must never let anyone in.
    if (!expected || expected.length < MIN_TOKEN_LENGTH) {
      // Never log the token itself, only that it is wrong (visible in `wrangler tail`).
      console.error(`ADMIN_TOKEN is missing or shorter than ${MIN_TOKEN_LENGTH} characters`);
      return c.json({ error: "Server misconfigured" }, 500);
    }

    const header = c.req.header("Authorization") ?? "";
    const match = /^Bearer (\S+)$/.exec(header);
    if (!match || !(await tokensMatch(match[1], expected))) {
      c.header("WWW-Authenticate", "Bearer");
      return c.json({ error: "Unauthorized" }, 401);
    }

    await next();
  },
);

// Compares in constant time, so response timing does not reveal how much of
// the token was right. Hashing first gives both sides the same length, which
// timingSafeEqual requires, and hides the real token length.
async function tokensMatch(given: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [givenHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(given)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  return crypto.subtle.timingSafeEqual(givenHash, expectedHash);
}
