import path from "node:path";

/**
 * Central, validated configuration. Read once; never import `process.env`
 * directly from services.
 *
 * In production the secrets below MUST be provided. In development we fall
 * back to fixed, obviously-insecure values so `npm run dev` works with zero setup.
 */

const isProd = process.env.NODE_ENV === "production";

function secret(name: string, devFallback: string): string {
  const v = process.env[name];
  if (v && v.length > 0) return v;
  if (isProd) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return devFallback;
}

function bool(name: string, fallback: boolean): boolean {
  const v = process.env[name];
  if (v === undefined) return fallback;
  return v === "1" || v.toLowerCase() === "true";
}

function int(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}

let cached: ReturnType<typeof build> | null = null;

function build() {
  const appSecret = secret(
    "APP_SECRET",
    "dev-only-app-secret-change-me-0123456789abcdef",
  );
  if (isProd && appSecret.length < 32) {
    throw new Error("APP_SECRET must be at least 32 characters long");
  }

  // 32 random bytes, base64 encoded. Generate with:
  //   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
  const encKeyB64 = secret(
    "DATA_ENCRYPTION_KEY",
    Buffer.alloc(32, "nova-dev-key").toString("base64"),
  );
  const encKey = Buffer.from(encKeyB64, "base64");
  if (encKey.length !== 32) {
    throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes, base64 encoded");
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (isProd && !databaseUrl) {
    throw new Error("Missing required environment variable DATABASE_URL");
  }

  return {
    isProd,
    appSecret,
    encKey,
    /** Postgres connection string (Neon). Required in production. */
    databaseUrl: process.env.DATABASE_URL?.trim() || null,
    /** Local development fallback when DATABASE_URL is not set: an embedded Postgres (PGlite). */
    localDbDir: process.env.LOCAL_DB_DIR ?? path.join(process.cwd(), "data", "pglite"),
    timezone: process.env.APP_TIMEZONE ?? "Africa/Cairo",
    currency: "EGP" as const,
    sessionTtlDays: int("SESSION_TTL_DAYS", 7),
    /**
     * DEMO_MODE=true lets a deployment run with simulated SMS, card and bank
     * providers and show login codes on screen. Nothing real is charged or sent.
     * It must never be on for a deployment that holds real customers' money.
     */
    demoMode: bool("DEMO_MODE", false),
    /** Echo OTP codes in API responses: development, or demo mode only. */
    otpDevEcho: (!isProd && bool("OTP_DEV_ECHO", true)) || bool("DEMO_MODE", false),
    /** Extra browser origins allowed to call the API (comma separated). */
    allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    /** Simulated external providers are refused in production unless DEMO_MODE is on. */
    simulateProviders: !isProd || bool("DEMO_MODE", false),
  };
}

export function env() {
  if (!cached) cached = build();
  return cached;
}
