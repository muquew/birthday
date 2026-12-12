import { Hono } from "hono";
import { BASE_PATH } from "../shared/model.js";
import type { AppEnv } from "./env.js";
import { createApiApp } from "./routes.js";

const app = new Hono<AppEnv>();

// The SPA is fully self-hosted (no external fonts/scripts/images), so the
// CSP can stay at 'self'; 'unsafe-inline' styles cover React inline styles.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join("; ");

app.use("*", async (c, next) => {
  await next();
  c.res.headers.set("X-Content-Type-Options", "nosniff");
  c.res.headers.set("Referrer-Policy", "same-origin");
  c.res.headers.set("X-Frame-Options", "DENY");
  c.res.headers.set("Content-Security-Policy", CSP);
  c.res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()"
  );
});

app.get("/", (c) => c.redirect(`${BASE_PATH}/`));
app.get(BASE_PATH, (c) => c.redirect(`${BASE_PATH}/`));

app.route(`${BASE_PATH}/api`, createApiApp());
// Unknown API paths/methods are JSON 404s, never the SPA shell.
app.all(`${BASE_PATH}/api/*`, (c) => c.json({ error: "接口不存在" }, 404));

// Static assets are built under dist/xingxing/ so asset URLs match
// BASE_PATH. Unknown /xingxing/* GET paths fall back to the SPA entry
// (client-side routing); API paths above already returned JSON.
app.all(`${BASE_PATH}/*`, async (c) => {
  const asset = await c.env.ASSETS.fetch(c.req.raw);
  if (asset.status !== 404 || c.req.method !== "GET") {
    return new Response(asset.body, asset);
  }
  const url = new URL(c.req.url);
  url.pathname = `${BASE_PATH}/index.html`;
  url.search = "";
  const spa = await c.env.ASSETS.fetch(new Request(url, { headers: c.req.raw.headers }));
  return new Response(spa.body, spa);
});

app.all("*", (c) => c.text("Not found", 404));

export default app;
