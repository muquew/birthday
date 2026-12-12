import type { SiteSettings } from "../shared/types.js";
import { siteSettingsSchema } from "../shared/validation.js";
import { DEFAULT_SITE_SETTINGS } from "../shared/settings.js";

export async function getSiteSettings(db: D1Database): Promise<SiteSettings> {
  const { results } = await db
    .prepare("SELECT key, value FROM site_settings")
    .all<{ key: string; value: string }>();
  const values = new Map(results.map((row) => [row.key, row.value]));
  return siteSettingsSchema.parse({
    siteName: values.get("siteName") ?? DEFAULT_SITE_SETTINGS.siteName,
    correctionContact:
      values.get("correctionContact") ?? DEFAULT_SITE_SETTINGS.correctionContact,
    defaultUpcomingDays: Number(
      values.get("defaultUpcomingDays") ?? DEFAULT_SITE_SETTINGS.defaultUpcomingDays
    ),
    birthdayGreetingTemplates: parseTemplateSetting(
      values.get("birthdayGreetingTemplates"),
      DEFAULT_SITE_SETTINGS.birthdayGreetingTemplates
    )
  });
}

export async function updateSiteSettings(
  db: D1Database,
  input: SiteSettings
): Promise<SiteSettings> {
  const parsed = siteSettingsSchema.parse(input);
  const now = new Date().toISOString();
  await db.batch(
    Object.entries(parsed).map(([key, value]) =>
      db
        .prepare(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET
             value = excluded.value, updated_at = excluded.updated_at`
        )
        .bind(key, Array.isArray(value) ? JSON.stringify(value) : String(value), now)
    )
  );
  return parsed;
}

function parseTemplateSetting(value: string | undefined, fallback: string[]): string[] {
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : fallback;
  } catch {
    return fallback;
  }
}
