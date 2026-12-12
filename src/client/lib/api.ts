import { API_BASE, BASE_PATH } from "../../shared/model.js";
import type { PersonInput, Settings, Snapshot } from "../../shared/model.js";

export { API_BASE, BASE_PATH };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const options: RequestInit = { ...init, credentials: "same-origin", headers };
  if (init.json !== undefined) {
    headers.set("Content-Type", "application/json");
    options.body = JSON.stringify(init.json);
  }
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch {
    throw new ApiError(0, "网络连接失败，请稍后重试。");
  }
  const text = await response.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* plain text body */
  }
  if (!response.ok) {
    const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    const base = typeof record.error === "string" ? record.error : `请求失败（${response.status}）`;
    const details = Array.isArray(record.details)
      ? record.details
          .map((d) =>
            d && typeof d === "object" && "message" in d ? String((d as { message: unknown }).message) : ""
          )
          .filter(Boolean)
      : [];
    throw new ApiError(response.status, details.length ? `${base}：${details.join("；")}` : base);
  }
  return body as T;
}

/* ---------------- public snapshot: instant cache + revalidate -------- */

const SNAPSHOT_KEY = "xingxing.snapshot.v6";

export function readCachedSnapshot(): Snapshot | null {
  try {
    const text = localStorage.getItem(SNAPSHOT_KEY);
    if (!text) return null;
    const parsed = JSON.parse(text) as Snapshot;
    return parsed && Array.isArray((parsed as { people?: unknown }).people) ? parsed : null;
  } catch {
    return null;
  }
}

export async function fetchSnapshot(): Promise<Snapshot> {
  // no-cache = always revalidate with the ETag (304 when unchanged,
  // zero D1 on edge hit) instead of blindly serving max-age copies —
  // otherwise admin settings/people edits stay invisible for minutes.
  const snapshot = await request<Snapshot>("/public/snapshot", { cache: "no-cache" });
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    /* storage full / private mode: render from memory only */
  }
  return snapshot;
}

export function calendarSubscribeUrl(): string {
  return `webcal://${window.location.host}${API_BASE}/public/calendar.ics`;
}
export function calendarHttpUrl(): string {
  return `${window.location.origin}${API_BASE}/public/calendar.ics`;
}

/* ---------------- auth + admin --------------------------------------- */

export interface AdminSession {
  authenticated: boolean;
  name?: string;
}

function toSession(body: unknown): AdminSession {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const user = record.user && typeof record.user === "object" ? (record.user as Record<string, unknown>) : null;
  const authenticated =
    record.authenticated === true || record.ok === true || Boolean(user) || typeof record.username === "string";
  const name =
    (user && typeof user.username === "string" ? user.username : undefined) ??
    (typeof record.username === "string" ? record.username : undefined);
  return { authenticated, name };
}

export const api = {
  login: async (username: string, password: string) =>
    toSession(await request("/auth/login", { method: "POST", json: { username, password } })),
  logout: () => request("/auth/logout", { method: "POST" }),
  me: async (): Promise<AdminSession> => {
    try {
      return toSession(await request("/auth/me"));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return { authenticated: false };
      throw error;
    }
  },

  adminState: () => request<Record<string, unknown>>("/admin/state"),
  createPerson: (input: PersonInput & { allowDuplicate?: boolean }) =>
    request("/admin/people", { method: "POST", json: input }),
  updatePerson: (id: string, input: PersonInput & { allowDuplicate?: boolean }) =>
    request(`/admin/people/${encodeURIComponent(id)}`, { method: "PUT", json: input }),
  deletePerson: (id: string) =>
    request(`/admin/people/${encodeURIComponent(id)}`, { method: "DELETE" }),
  batch: (body: { ids: string[]; action: string; group?: string; tags?: string[] }) =>
    request("/admin/batch", { method: "POST", json: body }),
  importData: (body: {
    format: "json" | "csv";
    content: string;
    mode: "append" | "replace";
    dryRun: boolean;
    skipDuplicates: boolean;
  }) => request<Record<string, unknown>>("/admin/import", { method: "POST", json: body }),
  audit: () => request<Record<string, unknown>>("/admin/audit"),
  updateSettings: (settings: Settings) =>
    request("/admin/settings", { method: "PUT", json: settings }),
  exportUrl: (kind: "json" | "csv") => `${API_BASE}/admin/export.${kind}`
};
