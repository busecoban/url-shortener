import { Hono } from "hono";
import api from "./routes/api";

const app = new Hono<{ Bindings: Env }>();

app.get("/health", (c) => c.text("ok"));
app.route("/api", api);

export default app;
