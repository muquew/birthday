export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_USERNAME?: string;
  /** Secret; used only to create the first admin user. */
  ADMIN_PASSWORD?: string;
  /** Secret; long random string signing session cookies. */
  SESSION_SECRET?: string;
};

export type AdminUser = { id: string; username: string };

export type AppEnv = {
  Bindings: Env;
  Variables: { adminUser: AdminUser };
};

export function requireSecret(env: Env, name: "SESSION_SECRET" | "ADMIN_PASSWORD"): string {
  const value = env[name];
  if (!value || value.length < 8) {
    throw new Error(`${name} secret is not configured`);
  }
  return value;
}
