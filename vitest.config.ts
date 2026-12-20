import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  // Read the SQL migrations in Node.js so the test setup can apply them to the test D1.
  const migrations = await readD1Migrations("./migrations");

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            // Fake token for tests only. The real one lives in .dev.vars and Cloudflare secrets.
            ADMIN_TOKEN: "test-admin-token-0123456789abcdefghij",
          },
          // High limits, so the other test files never hit them. test/rate-limit.test.ts
          // checks the 429 path with a fake limiter instead.
          ratelimits: {
            API_RATE_LIMITER: { namespace_id: "1001", simple: { limit: 10_000, period: 60 } },
            REDIRECT_RATE_LIMITER: { namespace_id: "1002", simple: { limit: 10_000, period: 60 } },
          },
        },
      }),
    ],
    test: {
      setupFiles: ["./test/apply-migrations.ts"],
    },
  };
});
