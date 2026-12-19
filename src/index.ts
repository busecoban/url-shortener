import { Hono } from "hono";
import admin from "./routes/admin";
import api from "./routes/api";
import redirect from "./routes/redirect";
import { landingPage } from "./views/landing";
import { notFoundPage } from "./views/not-found";

const app = new Hono<{ Bindings: Env }>();

app.get("/", (c) => c.html(landingPage));
app.get("/health", (c) => c.text("ok"));
app.route("/api", api);
app.route("/admin", admin);
// Must stay last: /:slug matches any single path segment.
app.route("/", redirect);
// Paths no route matches, such as /cv/ or /a/b, get the same friendly page.
app.notFound((c) => c.html(notFoundPage, 404));

export default app;
