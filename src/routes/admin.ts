import { Hono } from "hono";
import { NONCE, secureHeaders } from "hono/secure-headers";
import { adminPage } from "../views/admin";

const admin = new Hono<{ Bindings: Env }>();

// Strict headers for the only page that handles the admin token:
// only our own (nonce-tagged) script and style may run, the page may only
// talk to its own origin, and no other site can frame it.
admin.use(
  "/",
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"],
      scriptSrc: [NONCE],
      styleSrc: [NONCE],
      connectSrc: ["'self'"],
      baseUri: ["'none'"],
      formAction: ["'none'"],
      frameAncestors: ["'none'"],
    },
    xFrameOptions: "DENY",
    referrerPolicy: "no-referrer",
  }),
);

// The page HTML is public: it has no data, everything goes through /api with the token.
admin.get("/", (c) => {
  c.header("Cache-Control", "no-store");
  return c.html(adminPage(c.get("secureHeadersNonce") ?? ""));
});

export default admin;
