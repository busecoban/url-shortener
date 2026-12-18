import { Hono } from "hono";
import api from "./routes/api";
import redirect from "./routes/redirect";
import { notFoundPage } from "./views/not-found";

const app = new Hono<{ Bindings: Env }>();

app.get("/health", (c) => c.text("ok"));
app.route("/api", api);
// Must stay last: /:slug matches any single path segment.
app.route("/", redirect);
// Paths no route matches, such as /cv/ or /a/b, get the same friendly page.
app.notFound((c) => c.html(notFoundPage, 404));

export default app;
