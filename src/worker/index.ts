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
  c.res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  c.res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  c.res.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  if (c.req.path.startsWith(`${BASE_PATH}/admin`) || c.req.path.startsWith(`${BASE_PATH}/api/`)) {
    c.res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  c.res.headers.set("Content-Security-Policy", CSP);
  c.res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()"
  );
});

app.get("/robots.txt", (c) =>
  c.text(
    "User-agent: *\nAllow: /xingxing/\nDisallow: /xingxing/admin\nDisallow: /xingxing/api/\nSitemap: https://birthday.muquew.com/sitemap.xml\n"
  )
);
app.get("/sitemap.xml", (c) =>
  c.body(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://birthday.muquew.com/xingxing/</loc></url>\n  <url><loc>https://birthday.muquew.com/xingxing/year</loc></url>\n</urlset>\n',
    200,
    { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=86400" }
  )
);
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
    const res = new Response(asset.body, asset);
    // Hashed build assets are immutable; the shell and SW must always
    // revalidate so a deploy is picked up instead of a stale shell
    // pointing at deleted chunks (blank page).
    if (/\/assets\//.test(c.req.path)) {
      res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
    } else if (/\.(?:html|js)$/.test(c.req.path) || c.req.path.endsWith("/")) {
      res.headers.set("Cache-Control", "no-cache");
    }
    return res;
  }
  // A missing file (e.g. a lazy chunk deleted by a newer deploy) must
  // 404 as a file, never return the SPA shell HTML for a .js request —
  // that MIME mismatch kills the module and blanks the page.
  if (/\.[a-z0-9]+$/i.test(c.req.path)) return c.text("Not found", 404);
  const url = new URL(c.req.url);
  url.pathname = `${BASE_PATH}/index.html`;
  url.search = "";
  const spa = await c.env.ASSETS.fetch(new Request(url, { headers: c.req.raw.headers }));
  const res = new Response(spa.body, spa);
  res.headers.set("Cache-Control", "no-cache");
  return res;
});

app.all("*", (c) => c.text("Not found", 404));

export default app;
