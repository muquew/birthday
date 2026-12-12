import { Hono, type Context, type Next } from "hono";
import { z, ZodError } from "zod";
import { getCurrentAdmin, login, logout } from "./auth.js";
import { parseCsv, stringifyCsv } from "./csv.js";
import { ensureReady } from "./db.js";
import type { AppEnv } from "./env.js";
import {
  appendBirthdays,
  batchDeleteBirthdays,
  batchSetBirthdayGroup,
  batchSetBirthdayVisibility,
  batchUpdateBirthdayTags,
  createBirthday,
  deleteBirthday,
  DuplicateBirthdayError,
  getBirthday,
  listBirthdays,
  listOperationLogs,
  recordOperationLog,
  replaceAllBirthdays,
  setBirthdayVisibility,
  updateBirthday
} from "./repository.js";
import { getSiteSettings, updateSiteSettings } from "./settings.js";
import { buildIcs } from "./ics.js";
import {
  birthdayIdentity,
  formatLunarDate,
  formatOriginalBirthday,
  makeBirthdayView,
  sortBirthdayViews
} from "../shared/birthday.js";
import { todayInTimeZone } from "../shared/date.js";
import { BASE_PATH } from "../shared/types.js";
import type {
  BirthdayInput,
  BirthdayRecord,
  BirthdayView,
  DataAuditIssue,
  DataAuditReport,
  ImportPreview,
  ImportPreviewRow,
  JsonImportMode,
  SiteSettings
} from "../shared/types.js";
import {
  birthdayBatchSchema,
  birthdayInputSchema,
  loginSchema,
  siteSettingsSchema
} from "../shared/validation.js";

type ImportPreviewSeed = {
  rowNumber: number;
  input: Partial<BirthdayInput> & Record<string, unknown>;
  errors?: string[];
};

type Ctx = Context<AppEnv>;

export function createApiApp() {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    await ensureReady(c.env);
    await next();
  });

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
    if (error instanceof Error && error.message.includes("登录尝试过多")) {
      return c.json({ error: error.message }, 429);
    }
    if (error instanceof DuplicateBirthdayError) {
      return c.json({ error: error.message, duplicate: adminView(error.duplicate) }, 409);
    }
    console.error(error);
    return c.json({ error: "服务器内部错误" }, 500);
  });

  // --- auth ---
  app.post("/auth/login", async (c) => {
    const body = await readJson(c);
    const parsed = loginSchema.parse(body);
    const ip = c.req.header("cf-connecting-ip") ?? "unknown";
    const result = await login(c.env, c.req.raw, parsed.username, parsed.password, ip);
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

  // --- public ---
  app.get("/public/today", (c) => c.json({ today: makeTodayInfo() }));

  app.get("/public/birthdays", async (c) =>
    c.json({ birthdays: await publicViews(c.env.DB) })
  );

  app.get("/public/birthdays/today", async (c) => {
    const birthdays = (await publicViews(c.env.DB)).filter(
      (view) => view.occurrence?.daysUntil === 0
    );
    return c.json({ birthdays });
  });

  app.get("/public/birthdays/upcoming", async (c) => {
    const settings = await getSiteSettings(c.env.DB);
    const days = clampNumber(
      Number(c.req.query("days") ?? settings.defaultUpcomingDays),
      1,
      366
    );
    const birthdays = (await publicViews(c.env.DB)).filter((view) => {
      const daysUntil = view.occurrence?.daysUntil;
      return typeof daysUntil === "number" && daysUntil >= 0 && daysUntil <= days;
    });
    return c.json({ birthdays, days });
  });

  app.get("/public/calendar.ics", async (c) => {
    const [records, settings] = await Promise.all([
      listBirthdays(c.env.DB, false),
      getSiteSettings(c.env.DB)
    ]);
    return c.text(buildIcs(records, todayInTimeZone(), settings.siteName), 200, {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="xingxing-birthdays.ics"',
      "Cache-Control": "public, max-age=3600"
    });
  });

  app.get("/public/settings", async (c) =>
    c.json({ basePath: BASE_PATH, ...(await getSiteSettings(c.env.DB)) })
  );

  // --- admin ---
  const admin = new Hono<AppEnv>();
  admin.use("*", requireAdmin);

  admin.get("/birthdays", async (c) => c.json({ birthdays: await adminViews(c.env.DB) }));

  admin.get("/data-audit", async (c) =>
    c.json({ audit: buildDataAuditReport(await adminViews(c.env.DB)) })
  );

  admin.post("/birthdays/preview", async (c) => {
    const parsed = birthdayInputSchema.parse(await readJson(c));
    const previewRecord: BirthdayRecord = {
      id: "preview",
      ...parsed,
      isLeapMonth: parsed.isLeapMonth ?? false,
      displayAge: parsed.displayAge ?? false,
      tags: parsed.tags ?? [],
      visible: parsed.visible ?? true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: c.get("adminUser").username
    };
    return c.json({ birthday: adminView(previewRecord) });
  });

  admin.post("/birthdays", async (c) => {
    const body = (await readJson(c)) as Record<string, unknown>;
    const birthday = await createBirthday(c.env.DB, body as BirthdayInput, c.get("adminUser"), {
      allowDuplicate: parseBooleanOption(body.allowDuplicate)
    });
    return c.json({ birthday: adminView(birthday) }, 201);
  });

  admin.get("/birthdays/:id", async (c) => {
    const birthday = await getBirthday(c.env.DB, c.req.param("id"));
    if (!birthday) return c.json({ error: "记录不存在" }, 404);
    return c.json({ birthday: adminView(birthday) });
  });

  admin.put("/birthdays/:id", async (c) => {
    const body = (await readJson(c)) as Record<string, unknown>;
    const birthday = await updateBirthday(
      c.env.DB,
      c.req.param("id"),
      body as Partial<BirthdayInput>,
      c.get("adminUser"),
      { allowDuplicate: parseBooleanOption(body.allowDuplicate) }
    );
    if (!birthday) return c.json({ error: "记录不存在" }, 404);
    return c.json({ birthday: adminView(birthday) });
  });

  admin.delete("/birthdays/:id", async (c) => {
    const deleted = await deleteBirthday(c.env.DB, c.req.param("id"), c.get("adminUser"));
    if (!deleted) return c.json({ error: "记录不存在" }, 404);
    return c.json({ ok: true });
  });

  admin.post("/birthdays/:id/visibility", async (c) => {
    const parsed = z.object({ visible: z.boolean() }).parse(await readJson(c));
    const birthday = await setBirthdayVisibility(
      c.env.DB,
      c.req.param("id"),
      parsed.visible,
      c.get("adminUser")
    );
    if (!birthday) return c.json({ error: "记录不存在" }, 404);
    return c.json({ birthday: adminView(birthday) });
  });

  admin.post("/birthdays/batch", async (c) => {
    const parsed = birthdayBatchSchema.parse(await readJson(c));
    const actor = c.get("adminUser");
    if (parsed.action === "delete") {
      const deleted = await batchDeleteBirthdays(c.env.DB, parsed.ids, actor);
      return c.json({ birthdays: deleted.map(adminView), count: deleted.length });
    }
    if (parsed.action === "setGroup" || parsed.action === "clearGroup") {
      const birthdays = await batchSetBirthdayGroup(
        c.env.DB,
        parsed.ids,
        parsed.action === "setGroup" ? parsed.group : undefined,
        actor
      );
      return c.json({ birthdays: birthdays.map(adminView), count: birthdays.length });
    }
    if (
      parsed.action === "addTags" ||
      parsed.action === "removeTags" ||
      parsed.action === "clearTags"
    ) {
      const birthdays = await batchUpdateBirthdayTags(
        c.env.DB,
        parsed.ids,
        parsed.action === "clearTags" ? [] : parsed.tags,
        parsed.action === "addTags" ? "add" : parsed.action === "removeTags" ? "remove" : "clear",
        actor
      );
      return c.json({ birthdays: birthdays.map(adminView), count: birthdays.length });
    }
    const birthdays = await batchSetBirthdayVisibility(
      c.env.DB,
      parsed.ids,
      parsed.action === "show",
      actor
    );
    return c.json({ birthdays: birthdays.map(adminView), count: birthdays.length });
  });

  admin.post("/import/csv", async (c) => {
    const body = (await readJson(c)) as Record<string, unknown>;
    const csv = String(body.csv ?? "");
    const dryRun = body.dryRun !== false;
    const skipDuplicates = parseBooleanOption(body.skipDuplicates);
    const preview = await previewCsvImport(c.env.DB, csv, { skipDuplicates });
    if (dryRun) return c.json({ preview });
    if (preview.invalidCount > 0) {
      return c.json({ error: "CSV 存在错误，未导入", preview }, 400);
    }
    if (!skipDuplicates && hasDuplicateRows(preview)) {
      return c.json({ error: "CSV 存在重复记录，请先处理重复或选择跳过重复", preview }, 409);
    }
    const created = await appendBirthdays(c.env.DB, importablePreviewInputs(preview), c.get("adminUser"), {
      skipDuplicates
    });
    await recordOperationLog(c.env.DB, {
      action: "import_csv_birthdays",
      entityType: "birthday_batch",
      actor: c.get("adminUser"),
      detail: { count: created.length, skipped: preview.skippedCount }
    });
    return c.json({ created: created.map(adminView), preview }, 201);
  });

  admin.post("/import/json", async (c) => {
    const body = (await readJson(c)) as Record<string, unknown>;
    const json = String(body.json ?? "");
    const dryRun = body.dryRun !== false;
    const mode = parseJsonImportMode(body.mode);
    const skipDuplicates = parseBooleanOption(body.skipDuplicates);
    const preview = await previewJsonImport(c.env.DB, json, mode, { skipDuplicates });
    if (dryRun) return c.json({ preview, mode });
    if (preview.invalidCount > 0) {
      return c.json({ error: "JSON 存在错误，未导入", preview, mode }, 400);
    }
    if (!skipDuplicates && hasDuplicateRows(preview)) {
      return c.json({ error: "JSON 存在重复记录，请先处理重复或选择跳过重复", preview, mode }, 409);
    }
    const inputs = importablePreviewInputs(preview);
    const records =
      mode === "replace"
        ? await replaceAllBirthdays(c.env.DB, inputs, c.get("adminUser"), {
            log: false,
            skipDuplicates
          })
        : await appendBirthdays(c.env.DB, inputs, c.get("adminUser"), { skipDuplicates });
    await recordOperationLog(c.env.DB, {
      action: mode === "replace" ? "import_json_replace" : "import_json_append",
      entityType: "birthday_batch",
      actor: c.get("adminUser"),
      detail: { count: records.length, skipped: preview.skippedCount }
    });
    return c.json({ created: records.map(adminView), preview, mode }, 201);
  });

  admin.get("/export.csv", async (c) => {
    const records = await listBirthdays(c.env.DB, true);
    c.header("Content-Type", "text/csv; charset=utf-8");
    c.header("Content-Disposition", 'attachment; filename="birthdays.csv"');
    return c.body(stringifyCsv(records.map(recordToCsvRow)));
  });

  admin.get("/export.json", async (c) => {
    c.header("Content-Disposition", 'attachment; filename="birthdays.json"');
    return c.json({ birthdays: await listBirthdays(c.env.DB, true) });
  });

  admin.get("/settings", async (c) => c.json({ settings: await getSiteSettings(c.env.DB) }));

  admin.put("/settings", async (c) => {
    const parsed = siteSettingsSchema.parse(await readJson(c));
    const previous = await getSiteSettings(c.env.DB);
    const settings = await updateSiteSettings(c.env.DB, parsed);
    await recordOperationLog(c.env.DB, {
      action: "update_settings",
      entityType: "site_settings",
      actor: c.get("adminUser"),
      detail: siteSettingsChangeDetail(previous, settings)
    });
    return c.json({ settings });
  });

  admin.get("/operation-logs", async (c) => {
    const limit = clampNumber(Number(c.req.query("limit") ?? 80), 1, 200);
    return c.json({ logs: await listOperationLogs(c.env.DB, limit) });
  });

  app.route("/admin", admin);
  return app;
}

async function requireAdmin(c: Ctx, next: Next) {
  const user = await getCurrentAdmin(c.env, c.req.raw);
  if (!user) return c.json({ error: "未登录或登录已过期" }, 401);
  c.set("adminUser", user);
  await next();
}

async function readJson(c: Ctx): Promise<unknown> {
  const text = await c.req.text();
  if (text.length > 3 * 1024 * 1024) throw new Error("请求体过大");
  return text ? JSON.parse(text) : {};
}

async function publicViews(db: D1Database) {
  const today = todayInTimeZone();
  return sortBirthdayViews(
    (await listBirthdays(db, false)).map((record) => makeBirthdayView(record, today))
  ).map(toPublicView);
}

function makeTodayInfo() {
  const today = todayInTimeZone();
  const date = new Date(Date.UTC(today.year, today.month - 1, today.day));
  return {
    solarText: `${today.year}年${today.month}月${today.day}日`,
    weekday: new Intl.DateTimeFormat("zh-CN", { timeZone: "UTC", weekday: "long" }).format(date),
    lunarText: formatLunarDate(today)
  };
}

async function adminViews(db: D1Database) {
  const today = todayInTimeZone();
  return sortBirthdayViews(
    (await listBirthdays(db, true)).map((record) => makeBirthdayView(record, today))
  );
}

function adminView(record: BirthdayRecord) {
  return makeBirthdayView(record, todayInTimeZone());
}

function buildDataAuditReport(records: BirthdayView[]): DataAuditReport {
  const issues = [
    ...groupAuditIssues(
      records,
      "exactDuplicate",
      "同名同日期重复",
      "这些记录姓名和生日完全一致，建议确认是否为重复录入。",
      "bad",
      (record) => birthdayIdentity(record),
      (group) => group.length > 1
    ),
    ...groupAuditIssues(
      records,
      "sameName",
      "同名记录",
      "同名可以保留，但建议用分组、标签或备注区分。",
      "warn",
      (record) => normalizePersonName(record.name),
      (group) => group.length > 1
    ),
    ...groupAuditIssues(
      records,
      "sameDate",
      "同生日多人",
      "多人同一天生日是正常情况，发布前可顺手确认名单。",
      "info",
      birthdayDateKey,
      (group) => group.length > 1
    ),
    listAuditIssue(
      "leapMonth",
      "农历闰月记录",
      "闰月规则需要符合本人习惯，建议上线前复核。",
      "warn",
      records.filter((record) => record.calendarType === "lunar" && record.isLeapMonth)
    ),
    listAuditIssue(
      "gregorianLeapDay",
      "公历 2 月 29 日",
      "闰日生日需要确认非闰年展示习惯。",
      "info",
      records.filter((record) => record.calendarType === "gregorian" && record.month === 2 && record.day === 29)
    ),
    listAuditIssue(
      "displayAgeMissingYear",
      "展示年龄但缺少年份",
      "开启展示年龄时需要填写年份，否则公开页无法计算年龄。",
      "bad",
      records.filter((record) => record.displayAge && !record.year)
    ),
    listAuditIssue(
      "longName",
      "姓名较长",
      "较长姓名可能影响手机端排版，建议确认显示效果。",
      "warn",
      records.filter((record) => record.name.length > 16)
    ),
    listAuditIssue(
      "manyTags",
      "标签较多",
      "标签太多会降低后台维护效率，建议保留最有用的几个。",
      "info",
      records.filter((record) => record.tags.length > 5)
    ),
    listAuditIssue(
      "longNote",
      "备注较长",
      "备注只在后台使用，过长时建议拆成更短的维护信息。",
      "info",
      records.filter((record) => (record.note?.length ?? 0) > 120)
    ),
    listAuditIssue(
      "hidden",
      "隐藏记录",
      "隐藏记录不会出现在公开页面，发布前可确认是否符合预期。",
      "info",
      records.filter((record) => !record.visible)
    ),
    listAuditIssue(
      "ungrouped",
      "未分组记录",
      "分组不是必填项；如果未来人数变多，分组能让后台维护更轻松。",
      "info",
      records.filter((record) => !record.group)
    )
  ].filter((issue): issue is DataAuditIssue => Boolean(issue && issue.count > 0));

  return {
    generatedAt: new Date().toISOString(),
    totalRecords: records.length,
    issueCount: issues.length,
    attentionCount: issues.filter((issue) => issue.severity !== "info").length,
    issues
  };
}

function groupAuditIssues(
  records: BirthdayView[],
  kind: DataAuditIssue["kind"],
  title: string,
  description: string,
  severity: DataAuditIssue["severity"],
  keyFor: (record: BirthdayView) => string,
  shouldInclude: (group: BirthdayView[]) => boolean
): DataAuditIssue[] {
  const groups = new Map<string, BirthdayView[]>();
  for (const record of records) {
    const key = keyFor(record);
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return Array.from(groups.entries())
    .filter(([, group]) => shouldInclude(group))
    .map(([key, group]) => ({
      id: `${kind}:${key}`,
      kind,
      severity,
      title,
      description,
      count: group.length,
      birthdays: group
    }));
}

function listAuditIssue(
  kind: DataAuditIssue["kind"],
  title: string,
  description: string,
  severity: DataAuditIssue["severity"],
  birthdays: BirthdayView[]
): DataAuditIssue | undefined {
  if (birthdays.length === 0) {
    return undefined;
  }
  return {
    id: kind,
    kind,
    severity,
    title,
    description,
    count: birthdays.length,
    birthdays
  };
}

function normalizePersonName(value: string): string {
  return value.trim().replace(/\s+/g, "").toLowerCase();
}

function birthdayDateKey(record: BirthdayView): string {
  return [
    record.calendarType,
    record.isLeapMonth ? "leap" : "normal",
    record.month,
    record.day
  ].join("|");
}

function toPublicView(view: BirthdayView) {
  const {
    visible: _visible,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    updatedBy: _updatedBy,
    year,
    ...publicView
  } = view;
  const originalDateText = formatOriginalBirthday({ ...view, year: undefined });
  if (view.displayAge && year) {
    return { ...publicView, year, originalDateText };
  }
  return {
    ...publicView,
    originalDateText
  };
}

async function previewCsvImport(db: D1Database, csv: string, options: { skipDuplicates?: boolean } = {}): Promise<ImportPreview> {
  const existing = await listBirthdays(db, true);
  const duplicateMap = new Map(existing.map((record) => [birthdayIdentity(record), record]));

  if (!csv.trim()) {
    return invalidImportPreview("CSV 内容为空");
  }

  let rows: Record<string, string>[];
  try {
    rows = parseCsv(csv);
  } catch {
    return invalidImportPreview("CSV 解析失败，请检查表头、逗号和引号是否完整");
  }

  if (rows.length === 0) {
    return invalidImportPreview("CSV 没有可导入的记录", 2);
  }

  const previewRows = previewImportRows(
    rows.map((row, index) => {
      const { input, errors: csvErrors } = csvRowToInput(row);
      return { rowNumber: index + 2, input, errors: csvErrors };
    }),
    duplicateMap,
    options
  );

  return buildImportPreview(previewRows);
}

async function previewJsonImport(
  db: D1Database,
  json: string,
  mode: JsonImportMode,
  options: { skipDuplicates?: boolean } = {}
): Promise<ImportPreview> {
  if (!json.trim()) {
    return invalidImportPreview("JSON 内容为空");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return invalidImportPreview("JSON 解析失败，请检查格式是否完整");
  }

  const source = Array.isArray(parsed)
    ? parsed
    : typeof parsed === "object" && parsed && "birthdays" in parsed
      ? (parsed as { birthdays?: unknown }).birthdays
      : undefined;

  if (!Array.isArray(source)) {
    return invalidImportPreview("JSON 需要是数组，或包含 birthdays 数组");
  }

  if (source.length === 0) {
    return invalidImportPreview("JSON 没有可导入的记录");
  }

  const duplicateMap =
    mode === "append"
      ? new Map((await listBirthdays(db, true)).map((record) => [birthdayIdentity(record), record]))
      : new Map<string, BirthdayRecord>();
  const previewRows = previewImportRows(
    source.map((row, index) => ({
      rowNumber: index + 1,
      input:
        typeof row === "object" && row
          ? normalizeImportInput(row as Partial<BirthdayInput> & Record<string, unknown>)
          : {}
    })),
    duplicateMap,
    options
  );

  return buildImportPreview(previewRows);
}

function previewImportRows(
  seeds: ImportPreviewSeed[],
  duplicateMap: Map<string, BirthdayRecord>,
  options: { skipDuplicates?: boolean }
): ImportPreviewRow[] {
  const seenInImport = new Map<string, number>();
  return seeds.map(({ rowNumber, input, errors: inputErrors = [] }) => {
    const parsed = birthdayInputSchema.safeParse(input);
    const errors = parsed.success
      ? inputErrors
      : [
          ...inputErrors,
          ...parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        ];
    const duplicateCandidate =
      parsed.success && errors.length === 0
        ? duplicateMap.get(birthdayIdentity(parsed.data))
        : undefined;
    let duplicateInImportRow: number | undefined;
    if (parsed.success && errors.length === 0) {
      const identity = birthdayIdentity(parsed.data);
      duplicateInImportRow = seenInImport.get(identity);
      if (!duplicateInImportRow) {
        seenInImport.set(identity, rowNumber);
      }
    }
    return {
      rowNumber,
      input: parsed.success ? parsed.data : input,
      errors,
      duplicateCandidate,
      duplicateInImportRow,
      skipped: options.skipDuplicates && Boolean(duplicateCandidate || duplicateInImportRow)
    };
  });
}

function buildImportPreview(rows: ImportPreviewRow[]): ImportPreview {
  return {
    validCount: rows.filter((row) => row.errors.length === 0).length,
    invalidCount: rows.filter((row) => row.errors.length > 0).length,
    importableCount: rows.filter((row) => row.errors.length === 0 && !row.skipped).length,
    skippedCount: rows.filter((row) => row.skipped).length,
    duplicateExistingCount: rows.filter((row) => row.duplicateCandidate).length,
    duplicateInImportCount: rows.filter((row) => row.duplicateInImportRow).length,
    rows
  };
}

function invalidImportPreview(message: string, rowNumber = 1): ImportPreview {
  return {
    validCount: 0,
    invalidCount: 1,
    importableCount: 0,
    skippedCount: 0,
    duplicateExistingCount: 0,
    duplicateInImportCount: 0,
    rows: [
      {
        rowNumber,
        input: {},
        errors: [message]
      }
    ]
  };
}

function hasDuplicateRows(preview: ImportPreview): boolean {
  return preview.duplicateExistingCount + preview.duplicateInImportCount > 0;
}

function importablePreviewInputs(preview: ImportPreview): BirthdayInput[] {
  return preview.rows
    .filter((row) => row.errors.length === 0 && !row.skipped)
    .map((row) => birthdayInputSchema.parse(row.input));
}

function parseBooleanOption(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}

function parseJsonImportMode(value: unknown): JsonImportMode {
  return value === "replace" ? "replace" : "append";
}

function siteSettingsChangeDetail(previous: SiteSettings, next: SiteSettings) {
  const changedFields: string[] = [];
  if (previous.siteName !== next.siteName) {
    changedFields.push("站点名称");
  }
  if (previous.correctionContact !== next.correctionContact) {
    changedFields.push("公开纠错说明");
  }
  if (previous.defaultUpcomingDays !== next.defaultUpcomingDays) {
    changedFields.push(`默认近期天数 ${next.defaultUpcomingDays} 天`);
  }
  if (JSON.stringify(previous.birthdayGreetingTemplates) !== JSON.stringify(next.birthdayGreetingTemplates)) {
    changedFields.push(`祝福模板 ${next.birthdayGreetingTemplates.length} 条`);
  }
  return {
    changedFields: changedFields.length > 0 ? changedFields : ["无字段变化"]
  };
}

function csvRowToInput(row: Record<string, string>): {
  input: Partial<BirthdayInput> & Record<string, unknown>;
  errors: string[];
} {
  const errors: string[] = [];
  const isLeapMonth = parseCsvBoolean(row.isLeapMonth, "isLeapMonth", false, errors);
  const displayAge = parseCsvBoolean(row.displayAge, "displayAge", false, errors);
  const visible = parseCsvBoolean(row.visible, "visible", true, errors);
  const rawInput: Record<string, unknown> = {
    ...row,
    year: row.year ? Number(row.year) : undefined,
    month: row.month,
    day: row.day,
    isLeapMonth,
    leapMonthPolicy: row.leapMonthPolicy
      ? (row.leapMonthPolicy as BirthdayInput["leapMonthPolicy"])
      : undefined,
    displayAge,
    group: row.group,
    tags: row.tags ? row.tags.split(/[;|]/).map((tag) => tag.trim()).filter(Boolean) : [],
    note: row.note,
    visible
  };
  const input = normalizeImportInput(rawInput);

  return { input, errors };
}

function normalizeImportInput(
  row: Partial<BirthdayInput> & Record<string, unknown>
): Partial<BirthdayInput> & Record<string, unknown> {
  const birthdayParts = parseBirthdayText(row.birthday ?? row.date);
  const normalizedCalendarType = normalizeCalendarType(row.calendarType ?? row.type);
  return {
    ...row,
    calendarType: normalizedCalendarType ?? row.calendarType,
    month: normalizeNumberField(row.month) ?? birthdayParts?.month ?? row.month,
    day: normalizeNumberField(row.day) ?? birthdayParts?.day ?? row.day,
    isLeapMonth: normalizeBooleanField(row.isLeapMonth) || Boolean(birthdayParts?.isLeapMonth)
  };
}

function normalizeCalendarType(value: unknown): BirthdayInput["calendarType"] | undefined {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (["gregorian", "solar", "公历", "阳历", "新历", "新曆"].includes(normalized)) {
    return "gregorian";
  }
  if (["lunar", "农历", "農曆", "阴历", "陰曆"].includes(normalized)) {
    return "lunar";
  }
  return undefined;
}

function parseBirthdayText(value: unknown): { month: number; day: number; isLeapMonth: boolean } | undefined {
  const text = String(value ?? "").trim();
  if (!text) {
    return undefined;
  }
  const match = text.match(/^(闰)?\s*(\d{1,2})\s*(?:月|[/-])\s*(\d{1,2})\s*(?:日|号)?$/);
  if (!match) {
    return undefined;
  }
  return {
    month: Number(match[2]),
    day: Number(match[3]),
    isLeapMonth: Boolean(match[1])
  };
}

function normalizeNumberField(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function normalizeBooleanField(value: unknown): boolean {
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = String(value ?? "").trim().toLowerCase();
  return ["1", "true", "yes", "y", "是", "显示", "公开"].includes(normalized);
}

function recordToCsvRow(record: BirthdayRecord) {
  return {
    name: record.name,
    calendarType: record.calendarType,
    year: record.year ?? "",
    month: record.month,
    day: record.day,
    isLeapMonth: record.isLeapMonth,
    leapMonthPolicy: record.leapMonthPolicy ?? "",
    displayAge: record.displayAge,
    group: record.group ?? "",
    tags: record.tags.join("|"),
    note: record.note ?? "",
    visible: record.visible
  };
}

function parseCsvBoolean(
  value: unknown,
  field: string,
  defaultValue: boolean,
  errors: string[]
): boolean {
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = String(value ?? "").trim().toLowerCase();
  if (!normalized) {
    return defaultValue;
  }
  if (["1", "true", "yes", "y", "是", "显示", "公开"].includes(normalized)) {
    return true;
  }
  if (["0", "false", "no", "n", "否", "隐藏", "不公开"].includes(normalized)) {
    return false;
  }
  errors.push(`${field}: 布尔值只能填写 true/false、yes/no、是/否、显示/隐藏、公开/不公开 或 1/0`);
  return defaultValue;
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}
