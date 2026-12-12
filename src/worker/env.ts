export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  SEED_SAMPLE_DATA?: string;
};

export type AppEnv = {
  Bindings: Env;
  Variables: {
    adminUser: { id: string; username: string };
  };
};

export function requireSecret(env: Env, name: "SESSION_SECRET" | "ADMIN_PASSWORD"): string {
  const value = env[name];
  if (!value || value.length < 8) {
    throw new Error(`${name} secret is not configured`);
  }
  return value;
}
