import { BASE_PATH } from "../shared/model.js";
import { requireSecret, type AdminUser, type Env } from "./env.js";

const COOKIE_NAME = "xingxing_admin_session";
const SESSION_DAYS = 7;
const PBKDF2_ITERATIONS = 100_000;
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export class RateLimitError extends Error {}

// --- Password hashing: PBKDF2-SHA256 via WebCrypto ---
// Stored format (unchanged from v5, live admin row keeps working):
// pbkdf2$<iterations>$<salt base64url>$<hash base64url>

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64url(salt)}$${b64url(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1) return false;
  try {
    const expected = unb64url(parts[3]);
    const actual = await pbkdf2(password, unb64url(parts[2]), iterations);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// Verified against when the username does not exist, so response timing
// does not reveal which usernames are valid.
const DUMMY_HASH = `pbkdf2$${PBKDF2_ITERATIONS}$${b64url(new Uint8Array(16))}$${b64url(new Uint8Array(32))}`;

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    256
  );
  return new Uint8Array(bits);
}

// --- Session cookie: <sessionId>.<HMAC-SHA256 base64url>, Path=/xingxing ---

async function sign(env: Env, sessionId: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(requireSecret(env, "SESSION_SECRET")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(sessionId));
  return b64url(new Uint8Array(sig));
}

function cookieHeader(value: string, maxAge: number, secure: boolean): string {
  const parts = [
    `${COOKIE_NAME}=${value}`,
    `Path=${BASE_PATH}`,
    `Max-Age=${maxAge}`,
    "HttpOnly",
    "SameSite=Lax"
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

const isSecure = (request: Request) => new URL(request.url).protocol === "https:";

async function sessionIdFromRequest(env: Env, request: Request): Promise<string | undefined> {
  const value = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
  if (!value) return undefined;
  const [sessionId, signature] = value.split(".");
  if (!sessionId || !signature) return undefined;
  const expected = await sign(env, sessionId);
  const enc = new TextEncoder();
  return timingSafeEqual(enc.encode(signature), enc.encode(expected)) ? sessionId : undefined;
}

export async function login(
  env: Env,
  request: Request,
  username: string,
  password: string,
  ip: string
): Promise<{ user: AdminUser; cookie: string } | undefined> {
  await assertRateLimit(env.DB, ip);
  await deleteExpiredSessions(env.DB);
  const row = await env.DB.prepare(
    "SELECT id, username, password_hash FROM admin_users WHERE username = ?"
  )
    .bind(username)
    .first<{ id: string; username: string; password_hash: string }>();

  const ok = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) {
    await recordFailedLogin(env.DB, ip);
    return undefined;
  }

  await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
  const sessionId = crypto.randomUUID();
  const now = new Date();
  await env.DB.prepare(
    "INSERT INTO admin_sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  )
    .bind(
      sessionId,
      row.id,
      new Date(now.getTime() + SESSION_DAYS * 86_400_000).toISOString(),
      now.toISOString()
    )
    .run();

  return {
    user: { id: row.id, username: row.username },
    cookie: cookieHeader(
      `${sessionId}.${await sign(env, sessionId)}`,
      SESSION_DAYS * 86_400,
      isSecure(request)
    )
  };
}

export async function logout(env: Env, request: Request): Promise<string> {
  const sessionId = await sessionIdFromRequest(env, request);
  if (sessionId) {
    await env.DB.prepare("DELETE FROM admin_sessions WHERE id = ?").bind(sessionId).run();
  }
  return cookieHeader("", 0, isSecure(request));
}

export async function getCurrentAdmin(
  env: Env,
  request: Request
): Promise<AdminUser | undefined> {
  const sessionId = await sessionIdFromRequest(env, request);
  if (!sessionId) return undefined;
  const row = await env.DB.prepare(
    `SELECT admin_users.id, admin_users.username, admin_sessions.expires_at
     FROM admin_sessions
     JOIN admin_users ON admin_users.id = admin_sessions.user_id
     WHERE admin_sessions.id = ?`
  )
    .bind(sessionId)
    .first<{ id: string; username: string; expires_at: string }>();
  if (!row) return undefined;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await env.DB.prepare("DELETE FROM admin_sessions WHERE id = ?").bind(sessionId).run();
    return undefined;
  }
  return { id: row.id, username: row.username };
}

// --- Login rate limit: 10 failures per IP per 15 minutes, persisted in D1
// so it survives isolate restarts. ---

async function assertRateLimit(db: D1Database, ip: string): Promise<void> {
  const row = await db
    .prepare("SELECT count, reset_at FROM login_attempts WHERE ip = ?")
    .bind(ip)
    .first<{ count: number; reset_at: number }>();
  if (!row) return;
  if (row.reset_at < Date.now()) {
    await db.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
    return;
  }
  if (row.count >= RATE_LIMIT_MAX) {
    throw new RateLimitError("登录尝试过多，请稍后再试");
  }
}

async function recordFailedLogin(db: D1Database, ip: string): Promise<void> {
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO login_attempts (ip, count, reset_at) VALUES (?, 1, ?)
       ON CONFLICT(ip) DO UPDATE SET
         count = CASE WHEN login_attempts.reset_at < ? THEN 1 ELSE login_attempts.count + 1 END,
         reset_at = CASE WHEN login_attempts.reset_at < ? THEN excluded.reset_at ELSE login_attempts.reset_at END`
    )
    .bind(ip, now + RATE_LIMIT_WINDOW_MS, now, now)
    .run();
}

async function deleteExpiredSessions(db: D1Database): Promise<void> {
  await db
    .prepare("DELETE FROM admin_sessions WHERE expires_at <= ?")
    .bind(new Date().toISOString())
    .run();
}

// --- helpers ---

function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64url(value: string): Uint8Array {
  const padded = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
