import { Hono, type Context, type Next } from "hono";
import { z, ZodError } from "zod";
import { sortByNext, todayLocal } from "../shared/calendar.js";
import { API_BASE, type Snapshot } from "../shared/model.js";
import {
  batchSchema,
  loginSchema,
  personInputSchema,
  settingsSchema
} from "../shared/validate.js";
import { buildAudit } from "./audit.js";
import { getCurrentAdmin, login, logout, RateLimitError } from "./auth.js";
import { stringifyCsv } from "./csv.js";
import { ensureReady } from "./db.js";
import type { AppEnv } from "./env.js";
import { buildIcs } from "./ics.js";
import {
  batchPeople,
  bumpDataVersion,
  createPerson,
  deletePerson,
  DuplicatePersonError,
  getDataVersion,
  getPerson,
  getSettings,
  insertPeople,
  listLogs,
  listPeople,
  recordLog,
  toPublicPerson,
  updatePerson,
  updateSettings
} from "./store.js";
import { CSV_HEADERS, personToCsvRow, previewImport } from "./transfer.js";

type Ctx = Context<AppEnv>;

const PUBLIC_CACHE_CONTROL =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";
const SNAPSHOT_PATH = `${API_BASE}/public/snapshot`;
const ICS_PATH = `${API_BASE}/public/calendar.ics`;

class HttpError extends Error {
  constructor(
    public status: 400 | 404 | 409 | 413,
    message: string,
    public extra: Record<string, unknown> = {}
  ) {
    super(message);
  }
}

export function createApiApp() {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    // CSRF defence in depth (cookie is SameSite=Lax): cross-origin
    // mutations are rejected outright; same-origin and non-browser
    // clients (no Origin header) pass.
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      const origin = c.req.header("origin");
      if (origin && new URL(origin).host !== new URL(c.req.url).host) {
        return c.json({ error: "跨站请求已拒绝" }, 403);
      }
    }
    await ensureReady(c.env);
    await next();
  });

  // Admin and auth responses are never cacheable (public snapshot/ICS set
  // their own Cache-Control and are not covered by these prefixes).
  const noStore = async (c: Ctx, next: Next) => {
    try {
      await next();
    } finally {
      c.header("Cache-Control", "no-store");
    }
  };
  app.use("/admin/*", noStore);
  app.use("/auth/*", noStore);

  app.onError((error, c) => {
    if (error instanceof ZodError) {
      return c.json(
        {
          error: "数据校验失败",
          details: error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message
          }))
        },
        400
      );
    }
    if (error instanceof DuplicatePersonError) {
      return c.json({ error: error.message, duplicate: error.duplicate }, 409);
    }
    if (error instanceof RateLimitError) return c.json({ error: error.message }, 429);
    if (error instanceof HttpError) {
      return c.json({ error: error.message, ...error.extra }, error.status);
    }
    console.error(error);
    return c.json({ error: "服务器内部错误" }, 500);
  });
  app.notFound((c) => c.json({ error: "接口不存在" }, 404));

  // --- auth ---------------------------------------------------------------
  app.post("/auth/login", async (c) => {
    const { username, password } = loginSchema.parse(await readJson(c));
    const ip = c.req.header("cf-connecting-ip") ?? "unknown";
    const result = await login(c.env, c.req.raw, username, password, ip);
    if (!result) return c.json({ error: "用户名或密码错误" }, 401);
    c.header("Set-Cookie", result.cookie);
    return c.json({ user: result.user });
  });

  app.post("/auth/logout", async (c) => {
    c.header("Set-Cookie", await logout(c.env, c.req.raw));
    return c.json({ ok: true });
  });

  app.get("/auth/me", async (c) => {
    const user = await getCurrentAdmin(c.env, c.req.raw);
    return c.json({ user: user ?? null });
  });

  // --- public (edge-cached, versioned) -------------------------------------
  app.get("/public/snapshot", (c) =>
    servePublic(c, SNAPSHOT_PATH, "application/json; charset=utf-8", async (version) => {
      const [people, settings] = await Promise.all([
        listPeople(c.env.DB, { visibleOnly: true }),
        getSettings(c.env.DB)
      ]);
      const snapshot: Snapshot = {
        version,
        settings,
        people: sortByNext(people, todayLocal()).map(toPublicPerson)
      };
      return JSON.stringify(snapshot);
    })
  );

  app.get("/public/calendar.ics", (c) =>
    servePublic(
      c,
      ICS_PATH,
      "text/calendar; charset=utf-8",
      async () => {
        const [people, settings] = await Promise.all([
          listPeople(c.env.DB),
          getSettings(c.env.DB)
        ]);
        return buildIcs(people, todayLocal(), settings.siteName);
      },
      { "Content-Disposition": 'inline; filename="xingxing-birthdays.ics"' }
    )
  );

  // --- admin ----------------------------------------------------------------
  const admin = new Hono<AppEnv>();
  admin.use("*", async (c, next) => {
    const user = await getCurrentAdmin(c.env, c.req.raw);
    if (!user) return c.json({ error: "未登录或登录已过期" }, 401);
    c.set("adminUser", user);
    await next();
  });

  admin.get("/state", async (c) => {
    const [version, people, settings, logs] = await Promise.all([
      getDataVersion(c.env.DB),
      listPeople(c.env.DB),
      getSettings(c.env.DB),
      listLogs(c.env.DB)
    ]);
    return c.json({
      version,
      people: sortByNext(people, todayLocal()),
      settings,
      logs
    });
  });

  admin.post("/people", async (c) => {
    const { allowDuplicate, ...body } = await readJsonObject(c);
    const input = personInputSchema.parse(body);
    const person = await createPerson(c.env.DB, input, c.get("adminUser"), {
      allowDuplicate: allowDuplicate === true
    });
    const version = await bumpAndInvalidate(c);
    return c.json({ person, version }, 201);
  });

  admin.put("/people/:id", async (c) => {
    const id = c.req.param("id");
    const existing = await getPerson(c.env.DB, id);
    if (!existing) throw new HttpError(404, "记录不存在");
    const { allowDuplicate, ...body } = await readJsonObject(c);
    // Partial updates merge over the current record; explicit null/"" in
    // the body clears year/group/note/leapMonthPolicy via the schema.
    const { id: _id, createdAt: _c, updatedAt: _u, updatedBy: _b, ...current } = existing;
    const input = personInputSchema.parse({ ...current, ...body });
    const person = await updatePerson(c.env.DB, id, input, c.get("adminUser"), {
      allowDuplicate: allowDuplicate === true
    });
    if (!person) throw new HttpError(404, "记录不存在");
    const version = await bumpAndInvalidate(c);
    return c.json({ person, version });
  });

  admin.delete("/people/:id", async (c) => {
    const deleted = await deletePerson(c.env.DB, c.req.param("id"), c.get("adminUser"));
    if (!deleted) throw new HttpError(404, "记录不存在");
    const version = await bumpAndInvalidate(c);
    return c.json({ ok: true, version });
  });

  admin.post("/batch", async (c) => {
    const input = batchSchema.parse(await readJson(c));
    const people = await batchPeople(c.env.DB, input, c.get("adminUser"));
    const version = await bumpAndInvalidate(c);
    return c.json({ people, count: people.length, version });
  });

  const importSchema = z.object({
    format: z.enum(["csv", "json"]),
    content: z.string().max(3 * 1024 * 1024, "导入内容过大"),
    mode: z.enum(["append", "replace"]).optional().default("append"),
    dryRun: z.boolean().optional().default(true),
    skipDuplicates: z.boolean().optional().default(false)
  });

  admin.post("/import", async (c) => {
    const body = importSchema.parse(await readJson(c));
    const { preview, inputs } = await previewImport(c.env.DB, body);
    if (body.dryRun) return c.json({ preview });
    if (preview.invalid > 0) {
      throw new HttpError(400, "导入内容存在错误，未导入", { preview });
    }
    if (preview.duplicates > 0 && !body.skipDuplicates) {
      throw new HttpError(409, "导入内容存在重复记录，请先处理重复或选择跳过重复", {
        preview
      });
    }
    const imported = await insertPeople(c.env.DB, inputs, c.get("adminUser"), {
      replaceAll: body.mode === "replace"
    });
    await recordLog(c.env.DB, {
      action: body.mode === "replace" ? "import_replace" : "import_append",
      entityType: "person_batch",
      actor: c.get("adminUser"),
      detail: `${body.format.toUpperCase()} 导入 ${imported} 人${preview.duplicates ? `，跳过重复 ${preview.duplicates} 条` : ""}`
    });
    const version = await bumpAndInvalidate(c);
    return c.json({ preview, imported, version }, 201);
  });

  admin.get("/export.json", async (c) => {
    const [people, settings] = await Promise.all([listPeople(c.env.DB), getSettings(c.env.DB)]);
    c.header("Content-Disposition", 'attachment; filename="birthdays.json"');
    return c.json({ people, settings, exportedAt: new Date().toISOString() });
  });

  admin.get("/export.csv", async (c) => {
    const people = await listPeople(c.env.DB);
    return c.body(stringifyCsv(CSV_HEADERS, people.map(personToCsvRow)), 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="birthdays.csv"'
    });
  });

  admin.put("/settings", async (c) => {
    const previous = await getSettings(c.env.DB);
    const settings = settingsSchema.parse({ ...previous, ...(await readJsonObject(c)) });
    await updateSettings(c.env.DB, settings);
    await recordLog(c.env.DB, {
      action: "update_settings",
      entityType: "site_settings",
      actor: c.get("adminUser"),
      detail: settingsChangeDetail(previous, settings)
    });
    const version = await bumpAndInvalidate(c);
    return c.json({ settings, version });
  });

  admin.get("/audit", async (c) => {
    const people = await listPeople(c.env.DB);
    return c.json({ issues: buildAudit(people) });
  });

  app.route("/admin", admin);
  return app;
}

// --- public caching core -----------------------------------------------------
//
// data_version (site_settings) is the single epoch for both public
// resources. Flow per request:
//   1. caches.default match on the canonical URL -> serve as-is (304 if the
//      client's If-None-Match matches the cached ETag). Zero D1 reads.
//   2. Miss -> read ONLY the version row; If-None-Match "v{n}" -> 304.
//   3. Otherwise build the body, tag ETag "v{n}" + X-Data-Version, store a
//      clone in caches.default, return.
// Every admin write bumps the version and deletes both cache keys, so the
// next public request rebuilds; other colos converge via s-maxage /
// stale-while-revalidate and revalidate cheaply against the version row.

async function servePublic(
  c: Ctx,
  path: string,
  contentType: string,
  build: (version: number) => Promise<string>,
  extraHeaders: Record<string, string> = {}
): Promise<Response> {
  const cacheKey = canonicalUrl(c.req.url, path);
  const cache = edgeCache();

  const hit = await cache?.match(cacheKey).catch(() => undefined);
  if (hit) {
    const etag = hit.headers.get("ETag");
    if (etag && ifNoneMatchMatches(c.req.header("if-none-match"), etag)) {
      return notModified(etag, hit.headers.get("X-Data-Version"));
    }
    // Copy so security-header middleware can mutate headers.
    return new Response(hit.body, { status: hit.status, headers: hit.headers });
  }

  const version = await getDataVersion(c.env.DB);
  const etag = `"v${version}"`;
  if (ifNoneMatchMatches(c.req.header("if-none-match"), etag)) {
    return notModified(etag, String(version));
  }

  const body = await build(version);
  const response = new Response(body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": PUBLIC_CACHE_CONTROL,
      ETag: etag,
      "X-Data-Version": String(version),
      ...extraHeaders
    }
  });
  if (cache && (await getDataVersion(c.env.DB)) === version) {
    // Re-checked after building: an admin write may have bumped the
    // version (and purged the cache) while this body was being built;
    // storing it now would resurrect the stale entry.
    const put = cache.put(cacheKey, response.clone()).catch(() => undefined);
    try {
      c.executionCtx.waitUntil(put);
    } catch {
      await put; // no execution context (tests): store before responding
    }
  }
  return response;
}

function notModified(etag: string, version: string | null): Response {
  const headers: Record<string, string> = {
    ETag: etag,
    "Cache-Control": PUBLIC_CACHE_CONTROL
  };
  if (version) headers["X-Data-Version"] = version;
  return new Response(null, { status: 304, headers });
}

function ifNoneMatchMatches(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  return header
    .split(",")
    .map((tag) => tag.trim().replace(/^W\//, ""))
    .some((tag) => tag === "*" || tag === etag);
}

/** Bump the epoch and purge both public cache entries in this colo.
 * Called after every successful admin write. */
async function bumpAndInvalidate(c: Ctx): Promise<number> {
  const version = await bumpDataVersion(c.env.DB);
  const cache = edgeCache();
  if (cache) {
    await Promise.all(
      [SNAPSHOT_PATH, ICS_PATH].map((path) =>
        cache.delete(canonicalUrl(c.req.url, path)).catch(() => false)
      )
    );
  }
  return version;
}

function canonicalUrl(requestUrl: string, path: string): string {
  const url = new URL(requestUrl);
  url.pathname = path;
  url.search = "";
  url.hash = "";
  return url.toString();
}

function edgeCache(): Cache | undefined {
  // Absent under Node/vitest unless a test injects a fake.
  return (globalThis as { caches?: CacheStorage }).caches?.default;
}

// --- helpers ------------------------------------------------------------------

async function readJson(c: Ctx): Promise<unknown> {
  const text = await c.req.text();
  if (text.length > 3 * 1024 * 1024) throw new HttpError(413, "请求体过大");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "请求体不是有效 JSON");
  }
}

async function readJsonObject(c: Ctx): Promise<Record<string, unknown>> {
  const body = await readJson(c);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "请求体需要是 JSON 对象");
  }
  return body as Record<string, unknown>;
}

function settingsChangeDetail(
  previous: { siteName: string; correctionContact: string; defaultUpcomingDays: number; greetingTemplates: string[] },
  next: typeof previous
): string {
  const changed: string[] = [];
  if (previous.siteName !== next.siteName) changed.push("站点名称");
  if (previous.correctionContact !== next.correctionContact) changed.push("公开纠错说明");
  if (previous.defaultUpcomingDays !== next.defaultUpcomingDays) {
    changed.push(`默认近期天数 ${next.defaultUpcomingDays} 天`);
  }
  if (JSON.stringify(previous.greetingTemplates) !== JSON.stringify(next.greetingTemplates)) {
    changed.push(`祝福模板 ${next.greetingTemplates.length} 条`);
  }
  return changed.length > 0 ? changed.join("、") : "无字段变化";
}

