import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { Env } from "./env.js";
import app from "./index.js";

// --- fakes -------------------------------------------------------------------

class FakeCache {
  store = new Map<string, Response>();
  async match(url: string) {
    return this.store.get(url)?.clone();
  }
  async put(url: string, response: Response) {
    this.store.set(url, response.clone());
  }
  async delete(url: string) {
    return this.store.delete(url);
  }
}
const fakeCache = new FakeCache();
(globalThis as { caches?: unknown }).caches = { default: fakeCache };

type Harness = {
  env: Env;
  sqlite: DatabaseSync;
  queries: { count: number };
  host: string;
  cookie: string;
};

function makeHarness(host: string): Harness {
  const sqlite = new DatabaseSync(":memory:");
  const queries = { count: 0 };
  const wrap = (sql: string, params: unknown[] = []): D1PreparedStatement =>
    ({
      bind: (...values: unknown[]) => wrap(sql, values),
      first: async () => sqlite.prepare(sql).get(...(params as never[])) ?? null,
      all: async () => ({ results: sqlite.prepare(sql).all(...(params as never[])) }),
      run: async () => {
        const result = sqlite.prepare(sql).run(...(params as never[]));
        return { meta: { changes: Number(result.changes) } };
      }
    }) as unknown as D1PreparedStatement;
  const db = {
    prepare: (sql: string) => {
      queries.count++;
      return wrap(sql);
    },
    batch: async (statements: D1PreparedStatement[]) => {
      sqlite.exec("BEGIN");
      try {
        const out = [];
        for (const statement of statements) out.push(await statement.run());
        sqlite.exec("COMMIT");
        return out;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    }
  } as unknown as D1Database;
  return {
    host,
    sqlite,
    queries,
    cookie: "",
    env: {
      DB: db,
      ASSETS: {
        fetch: async (request: Request) =>
          new URL(request.url).pathname.endsWith("/index.html")
            ? new Response("<html>spa</html>", {
                headers: { "Content-Type": "text/html" }
              })
            : new Response("not found", { status: 404 })
      } as Fetcher,
      ADMIN_USERNAME: "admin",
      ADMIN_PASSWORD: "admin123456",
      SESSION_SECRET: "test-session-secret"
    }
  };
}

async function req<T = Record<string, never>>(
  h: Harness,
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    headers?: Record<string, string>;
  } = {}
): Promise<{ status: number; headers: Headers; body: T; text: string }> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  if (options.auth !== false && h.cookie) headers.set("cookie", h.cookie);
  const response = await app.request(
    `http://${h.host}${path}`,
    {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    },
    h.env
  );
  const text = await response.text();
  let body = {} as T;
  try {
    body = JSON.parse(text) as T;
  } catch {
    // non-JSON (ics/csv/html)
  }
  return { status: response.status, headers: response.headers, body, text };
}

const api = (h: Harness, route: string, options?: Parameters<typeof req>[2]) =>
  req(h, `/xingxing/api${route}`, options);

// --- main scenario -------------------------------------------------------------

const h = makeHarness("localhost");
let personA = "";
let version = 1;

describe.sequential("public snapshot caching", () => {
  it("serves a versioned snapshot with public cache headers", async () => {
    const res = await api(h, "/public/snapshot", { auth: false });
    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toBe('"v1"');
    expect(res.headers.get("x-data-version")).toBe("1");
    expect(res.headers.get("cache-control")).toBe(
      "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
    );
    const body = res.body as {
      version: number;
      people: unknown[];
      settings: { greetingTemplates: string[] };
    };
    expect(body.version).toBe(1);
    expect(body.people).toEqual([]);
    expect(body.settings.greetingTemplates).toHaveLength(20);
  });

  it("serves repeats from the edge cache with zero D1 queries", async () => {
    h.queries.count = 0;
    const res = await api(h, "/public/snapshot", { auth: false });
    expect(res.status).toBe(200);
    expect(h.queries.count).toBe(0);
  });

  it("answers If-None-Match with 304 from cache, still zero queries", async () => {
    h.queries.count = 0;
    const res = await api(h, "/public/snapshot", {
      auth: false,
      headers: { "if-none-match": '"v1"' }
    });
    expect(res.status).toBe(304);
    expect(res.headers.get("etag")).toBe('"v1"');
    expect(h.queries.count).toBe(0);
  });

  it("on cache miss, 304 reads only the version row", async () => {
    fakeCache.store.clear();
    h.queries.count = 0;
    const res = await api(h, "/public/snapshot", {
      auth: false,
      headers: { "if-none-match": 'W/"v1"' }
    });
    expect(res.status).toBe(304);
    expect(res.headers.get("x-data-version")).toBe("1");
    expect(h.queries.count).toBe(1);
    // Repopulate the cache so the write-invalidation test can observe it.
    await api(h, "/public/snapshot", { auth: false });
    expect(fakeCache.store.size).toBe(1);
  });
});

describe.sequential("auth + admin writes", () => {
  it("rejects unauthenticated admin access with no-store", async () => {
    const res = await api(h, "/admin/state", { auth: false });
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("logs in with the Path=/xingxing session cookie", async () => {
    const wrong = await api(h, "/auth/login", {
      method: "POST",
      auth: false,
      body: { username: "admin", password: "nope-nope" }
    });
    expect(wrong.status).toBe(401);

    const login = await api(h, "/auth/login", {
      method: "POST",
      auth: false,
      body: { username: "admin", password: "admin123456" }
    });
    expect(login.status).toBe(200);
    const setCookie = login.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("xingxing_admin_session=");
    expect(setCookie).toContain("Path=/xingxing");
    expect(setCookie).toContain("HttpOnly");
    h.cookie = setCookie.split(";")[0];

    const me = await api(h, "/auth/me");
    expect((me.body as { user: { username: string } }).user.username).toBe("admin");
  });

  it("creating a person bumps the version and purges the public cache", async () => {
    const created = await api(h, "/admin/people", {
      method: "POST",
      body: {
        name: "公开校验",
        calendarType: "gregorian",
        year: 1990,
        month: 5,
        day: 25,
        displayAge: false,
        note: "内部备注",
        visible: true
      }
    });
    expect(created.status).toBe(201);
    const body = created.body as { person: { id: string }; version: number };
    personA = body.person.id;
    version = body.version;
    expect(version).toBe(2);
    expect(created.headers.get("cache-control")).toBe("no-store");
    expect(fakeCache.store.size).toBe(0); // snapshot + ics purged

    const snapshot = await api(h, "/public/snapshot", { auth: false });
    expect(snapshot.headers.get("etag")).toBe('"v2"');
    const people = (snapshot.body as { people: Record<string, unknown>[] }).people;
    expect(people).toHaveLength(1);
    // Admin-only fields and the hidden birth year never leak publicly.
    expect(people[0]).not.toHaveProperty("note");
    expect(people[0]).not.toHaveProperty("visible");
    expect(people[0]).not.toHaveProperty("createdAt");
    expect(people[0]).not.toHaveProperty("year");
  });

  it("exposes the year publicly only when displayAge is on", async () => {
    const created = await api(h, "/admin/people", {
      method: "POST",
      body: {
        name: "展示年龄",
        calendarType: "lunar",
        year: 2000,
        month: 8,
        day: 15,
        displayAge: true
      }
    });
    expect(created.status).toBe(201);
    version = (created.body as { version: number }).version;
    const snapshot = await api(h, "/public/snapshot", { auth: false });
    const people = (snapshot.body as { people: Record<string, unknown>[] }).people;
    expect(people.find((p) => p.name === "展示年龄")?.year).toBe(2000);
  });

  it("rejects exact duplicates unless distinguished", async () => {
    const duplicate = await api(h, "/admin/people", {
      method: "POST",
      body: { name: "公开 校验", calendarType: "gregorian", month: 5, day: 25 }
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.headers.get("cache-control")).toBe("no-store");
    expect(
      (duplicate.body as { duplicate: { name: string } }).duplicate.name
    ).toBe("公开校验");

    const undistinguished = await api(h, "/admin/people", {
      method: "POST",
      body: {
        name: "公开校验",
        calendarType: "gregorian",
        month: 5,
        day: 25,
        allowDuplicate: true
      }
    });
    expect(undistinguished.status).toBe(409);

    const distinguished = await api(h, "/admin/people", {
      method: "POST",
      body: {
        name: "公开校验",
        calendarType: "gregorian",
        month: 5,
        day: 25,
        group: "二组",
        allowDuplicate: true
      }
    });
    expect(distinguished.status).toBe(201);
    version = (distinguished.body as { version: number }).version;
  });

  it("partial PUT merges over the current record", async () => {
    const updated = await api(h, `/admin/people/${personA}`, {
      method: "PUT",
      body: { group: "朋友", note: "" }
    });
    expect(updated.status).toBe(200);
    const person = (updated.body as { person: Record<string, unknown> }).person;
    expect(person.group).toBe("朋友");
    expect(person.note).toBeUndefined();
    expect(person.month).toBe(5);
    version = (updated.body as { version: number }).version;

    const missing = await api(h, "/admin/people/nope", {
      method: "PUT",
      body: { group: "x" }
    });
    expect(missing.status).toBe(404);
  });

  it("batch hide/show/group/tags report changed counts and bump version", async () => {
    const hide = await api(h, "/admin/batch", {
      method: "POST",
      body: { ids: [personA], action: "hide" }
    });
    expect((hide.body as { count: number }).count).toBe(1);
    const snapshot = await api(h, "/public/snapshot", { auth: false });
    const names = (snapshot.body as { people: { name: string }[] }).people.map(
      (p) => p.name
    );
    expect(names.filter((n) => n === "公开校验")).toHaveLength(1); // only 二组 one

    for (const body of [
      { ids: [personA], action: "show" },
      { ids: [personA], action: "addTags", tags: ["星星", "星星"] },
      { ids: [personA], action: "removeTags", tags: ["不存在"] },
      { ids: [personA], action: "clearTags" },
      { ids: [personA], action: "clearGroup" }
    ]) {
      const res = await api(h, "/admin/batch", { method: "POST", body });
      expect(res.status).toBe(200);
      const nextVersion = (res.body as { version: number }).version;
      expect(nextVersion).toBeGreaterThan(version);
      version = nextVersion;
    }
    const noop = await api(h, "/admin/batch", {
      method: "POST",
      body: { ids: ["missing-id"], action: "delete" }
    });
    expect((noop.body as { count: number }).count).toBe(0);
    // Even a no-op batch is an admin write: the version still bumps.
    version = (noop.body as { version: number }).version;
  });

  it("admin state carries version, people, settings and ms-precision logs", async () => {
    const state = await api(h, "/admin/state");
    expect(state.status).toBe(200);
    expect(state.headers.get("cache-control")).toBe("no-store");
    const body = state.body as {
      version: number;
      people: unknown[];
      settings: { siteName: string };
      logs: { action: string; createdAt: string; actorName?: string }[];
    };
    expect(body.version).toBe(version);
    expect(body.people.length).toBeGreaterThanOrEqual(3);
    expect(body.settings.siteName).toBe("星星生日墙");
    expect(body.logs.map((l) => l.action)).toContain("create_person");
    expect(body.logs[0].createdAt).toMatch(/\.\d{3}Z$/);
    expect(body.logs[0].actorName).toBe("admin");
  });

  it("settings PUT bumps version and reaches the snapshot", async () => {
    const state = await api(h, "/admin/state");
    const settings = (state.body as { settings: Record<string, unknown> }).settings;
    const updated = await api(h, "/admin/settings", {
      method: "PUT",
      body: { greetingTemplates: ["祝 {names} 生日快乐！"] }
    });
    // Omitted fields are preserved, not reset to schema defaults.
    expect(
      (updated.body as { settings: { siteName: string } }).settings.siteName
    ).toBe(settings.siteName);
    expect(updated.status).toBe(200);
    version = (updated.body as { version: number }).version;
    const snapshot = await api(h, "/public/snapshot", { auth: false });
    expect(snapshot.headers.get("etag")).toBe(`"v${version}"`);
    expect(
      (snapshot.body as { settings: { greetingTemplates: string[] } }).settings
        .greetingTemplates
    ).toEqual(["祝 {names} 生日快乐！"]);
  });
});

describe.sequential("import / export / audit / ics", () => {
  it("exports JSON and CSV", async () => {
    const json = await api(h, "/admin/export.json");
    expect(json.status).toBe(200);
    expect((json.body as { people: unknown[] }).people.length).toBeGreaterThanOrEqual(3);
    const csv = await api(h, "/admin/export.csv");
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(csv.text.split("\n")[0]).toContain("name,calendarType");
    expect(csv.text).toContain("公开校验");
  });

  it("import preview partitions valid/invalid/duplicate rows", async () => {
    const csv = [
      "name,calendarType,month,day",
      "公开校验,gregorian,5,25", // duplicate of existing
      "导入新人,农历,1,28", // valid, legacy label tolerated
      "坏记录,gregorian,13,40" // invalid
    ].join("\n");
    const dry = await api(h, "/admin/import", {
      method: "POST",
      body: { format: "csv", content: csv, mode: "append", dryRun: true }
    });
    expect(dry.status).toBe(200);
    const preview = (
      dry.body as {
        preview: {
          valid: number;
          invalid: number;
          duplicates: number;
          rows: { row: number; ok: boolean; duplicate?: boolean; error?: string }[];
        };
      }
    ).preview;
    expect(preview).toMatchObject({ valid: 1, invalid: 1, duplicates: 1 });
    expect(preview.rows[0]).toMatchObject({ row: 2, ok: false, duplicate: true });
    expect(preview.rows[1]).toMatchObject({ row: 3, ok: true });
    expect(preview.rows[2].error).toBeTruthy();

    const blocked = await api(h, "/admin/import", {
      method: "POST",
      body: { format: "csv", content: csv, mode: "append", dryRun: false }
    });
    expect(blocked.status).toBe(400); // invalid rows block the import
  });

  it("import append honours skipDuplicates; replace swaps the whole set", async () => {
    const csv = [
      "name,calendarType,month,day",
      "公开校验,gregorian,5,25",
      "导入新人,lunar,1,28"
    ].join("\n");
    const conflict = await api(h, "/admin/import", {
      method: "POST",
      body: { format: "csv", content: csv, mode: "append", dryRun: false }
    });
    expect(conflict.status).toBe(409);

    const imported = await api(h, "/admin/import", {
      method: "POST",
      body: {
        format: "csv",
        content: csv,
        mode: "append",
        dryRun: false,
        skipDuplicates: true
      }
    });
    expect(imported.status).toBe(201);
    expect((imported.body as { imported: number }).imported).toBe(1);
    version = (imported.body as { version: number }).version;

    const replaced = await api(h, "/admin/import", {
      method: "POST",
      body: {
        format: "json",
        mode: "replace",
        dryRun: false,
        content: JSON.stringify([
          { name: "替换一", calendarType: "gregorian", month: 6, day: 1, displayAge: true },
          {
            name: "替换二",
            calendarType: "lunar",
            month: 6,
            day: 1,
            isLeapMonth: true,
            leapMonthPolicy: "onlyLeapMonth",
            visible: false
          }
        ])
      }
    });
    expect(replaced.status).toBe(201);
    expect((replaced.body as { imported: number }).imported).toBe(2);
    version = (replaced.body as { version: number }).version;

    const state = await api(h, "/admin/state");
    const names = (state.body as { people: { name: string }[] }).people.map((p) => p.name);
    expect(names.sort()).toEqual(["替换一", "替换二"]);
  });

  it("audit groups data-quality issues by name", async () => {
    const audit = await api(h, "/admin/audit");
    expect(audit.status).toBe(200);
    const issues = (
      audit.body as { issues: { kind: string; names: string[] }[] }
    ).issues;
    const kinds = issues.map((i) => i.kind);
    expect(kinds).toContain("displayAgeMissingYear");
    expect(kinds).toContain("leapMonth");
    expect(kinds).toContain("hidden");
    expect(issues.find((i) => i.kind === "hidden")?.names).toEqual(["替换二"]);
  });

  it("ics shares the version ETag and 304s on the version row only", async () => {
    const ics = await api(h, "/public/calendar.ics", { auth: false });
    expect(ics.status).toBe(200);
    expect(ics.headers.get("content-type")).toContain("text/calendar");
    expect(ics.headers.get("etag")).toBe(`"v${version}"`);
    expect(ics.headers.get("cache-control")).toContain("s-maxage=3600");
    // Only 替换一 is visible -> 3 events.
    expect(ics.text.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics.text).toContain("替换一生日");

    fakeCache.store.clear();
    h.queries.count = 0;
    const notModified = await api(h, "/public/calendar.ics", {
      auth: false,
      headers: { "if-none-match": `"v${version}"` }
    });
    expect(notModified.status).toBe(304);
    expect(h.queries.count).toBe(1);
  });

  it("delete bumps version; deleting again 404s; logout ends the session", async () => {
    const state = await api(h, "/admin/state");
    const target = (state.body as { people: { id: string; name: string }[] }).people.find(
      (p) => p.name === "替换二"
    )!;
    const deleted = await api(h, `/admin/people/${target.id}`, { method: "DELETE" });
    expect(deleted.status).toBe(200);
    expect((deleted.body as { version: number }).version).toBe(version + 1);
    const again = await api(h, `/admin/people/${target.id}`, { method: "DELETE" });
    expect(again.status).toBe(404);

    await api(h, "/auth/logout", { method: "POST" });
    const me = await api(h, "/auth/me");
    expect((me.body as { user: unknown }).user).toBeNull();
    const stateAfter = await api(h, "/admin/state");
    expect(stateAfter.status).toBe(401);
  });
});

describe.sequential("worker shell", () => {
  it("redirects / to /xingxing/ and falls back to the SPA with security headers", async () => {
    const root = await req(h, "/", { auth: false });
    expect(root.status).toBe(302);
    expect(root.headers.get("location")).toContain("/xingxing/");

    const spa = await req(h, "/xingxing/admin/people", { auth: false });
    expect(spa.status).toBe(200);
    expect(spa.text).toContain("spa");
    expect(spa.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(spa.headers.get("x-frame-options")).toBe("DENY");
    expect(spa.headers.get("x-content-type-options")).toBe("nosniff");
    expect(spa.headers.get("referrer-policy")).toBe("same-origin");

    const unknownApi = await api(h, "/nope", { auth: false });
    expect(unknownApi.status).toBe(404);
    expect((unknownApi.body as { error: string }).error).toBeTruthy();
  });
});

describe.sequential("legacy settings + login rate limit", () => {
  it("reads v5 birthdayGreetingTemplates and migrates it on settings write", async () => {
    const legacy = makeHarness("legacy.local");
    await api(legacy, "/public/snapshot", { auth: false }); // creates tables
    legacy.sqlite
      .prepare(
        "INSERT INTO site_settings (key, value, updated_at) VALUES ('birthdayGreetingTemplates', ?, ?)"
      )
      .run(JSON.stringify(["旧模板 {names}"]), new Date().toISOString());
    fakeCache.store.delete("http://legacy.local/xingxing/api/public/snapshot");

    const snapshot = await api(legacy, "/public/snapshot", { auth: false });
    expect(
      (snapshot.body as { settings: { greetingTemplates: string[] } }).settings
        .greetingTemplates
    ).toEqual(["旧模板 {names}"]);

    const login = await api(legacy, "/auth/login", {
      method: "POST",
      auth: false,
      body: { username: "admin", password: "admin123456" }
    });
    legacy.cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
    const put = await api(legacy, "/admin/settings", {
      method: "PUT",
      body: {
        siteName: "星星生日墙",
        correctionContact: "联系管理员",
        defaultUpcomingDays: 30,
        greetingTemplates: ["新模板 {names}"]
      }
    });
    expect(put.status).toBe(200);
    const row = legacy.sqlite
      .prepare("SELECT COUNT(*) AS c FROM site_settings WHERE key = 'birthdayGreetingTemplates'")
      .get() as { c: number };
    expect(row.c).toBe(0);
  });

  it("rate-limits login after 10 failures per IP", async () => {
    const limited = makeHarness("rate.local");
    const attempt = (password: string) =>
      api(limited, "/auth/login", {
        method: "POST",
        auth: false,
        headers: { "cf-connecting-ip": "203.0.113.7" },
        body: { username: "admin", password }
      });
    for (let i = 0; i < 10; i++) {
      expect((await attempt("wrong-password")).status).toBe(401);
    }
    expect((await attempt("admin123456")).status).toBe(429);
  });
});


describe("final sweep: headers, csrf, sitemap", () => {
  it("security headers + sitemap + robots", async () => {
    const h = makeHarness("sweep.example");
    const sm = await req(h, "/sitemap.xml");
    expect(sm.status).toBe(200);
    expect(sm.text).toContain("/xingxing/year");
    expect(sm.headers.get("strict-transport-security")).toContain("max-age=");
    expect(sm.headers.get("content-security-policy")).toContain("script-src 'self'");
    const robots = await req(h, "/robots.txt");
    expect(robots.text).toContain("Sitemap:");
    const admin = await req(h, "/xingxing/admin", { auth: false });
    expect(admin.headers.get("x-robots-tag")).toContain("noindex");
  });
  it("rejects cross-origin mutations", async () => {
    const h = makeHarness("csrf.example");
    const res = await api(h, "/auth/login", {
      method: "POST",
      auth: false,
      headers: { origin: "https://evil.example" },
      body: { username: "admin", password: "x" }
    });
    expect(res.status).toBe(403);
  });
});
