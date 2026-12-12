import { Hono } from "hono";
import { BASE_PATH } from "../shared/types.js";
import type { AppEnv } from "./env.js";
import { createApiApp } from "./routes.js";

const app = new Hono<AppEnv>();

app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "same-origin");
  c.header("X-Frame-Options", "DENY");
});

app.get("/", (c) => c.redirect(`${BASE_PATH}/`));

app.route(`${BASE_PATH}/api`, createApiApp());

// Static assets are built under dist/xingxing/ so asset URLs match BASE_PATH.
// Unknown /xingxing/* paths fall back to the SPA entry.
app.all(`${BASE_PATH}/*`, async (c) => {
  const asset = await c.env.ASSETS.fetch(c.req.raw);
  if (asset.status !== 404) return asset;
  if (c.req.method !== "GET") return asset;
  const url = new URL(c.req.url);
  url.pathname = `${BASE_PATH}/index.html`;
  return c.env.ASSETS.fetch(new Request(url, c.req.raw));
});

app.all("*", (c) => c.text("Not found", 404));

export default app;
