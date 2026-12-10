import "server-only";
import { scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { nextCookies } from "better-auth/next-js";
import { passkey as passkeyPlugin } from "@better-auth/passkey";
import { BRAND } from "@hobby/config";
import { env, features } from "@hobby/config/env";
import { account, db, passkey, profile, session, user, verification } from "@hobby/db";

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

/** Version 1 stored `scrypt$N$r$p$salt$digest` (Python hashlib); those passwords keep working. */
async function verifyLegacy(password: string, stored: string): Promise<boolean> {
  const [kind, n, r, p, salt, digest] = stored.split("$");
  if (kind !== "scrypt" || !n || !r || !p || !salt || !digest) return false;
  const expected = Buffer.from(digest, "base64");
  const got = await scrypt(password, Buffer.from(salt, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: 64 * 1024 * 1024,
  });
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Google Calendar: only a calendar of its own (narrowest scope) plus free/busy to find free time. */
export const CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.app.created",
  "https://www.googleapis.com/auth/calendar.freebusy",
];

function origins(): string[] {
  const e = env();
  return [e.PUBLIC_URL, ...e.TRUSTED_ORIGINS.split(",")].map((o) => o.trim()).filter(Boolean);
}

function createAuth() {
  const e = env();
  const host = new URL(e.PUBLIC_URL).hostname;
  return betterAuth({
    appName: BRAND.name,
    baseURL: e.PUBLIC_URL,
    secret: e.APP_SECRET,
    trustedOrigins: origins(),
    database: drizzleAdapter(db(), {
      provider: "pg",
      schema: { user, session, account, verification, passkey },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      autoSignIn: true,
      password: {
        hash: hashPassword,
        verify: async ({ hash, password }) =>
          hash.startsWith("scrypt$") ? verifyLegacy(password, hash) : verifyPassword({ hash, password }),
      },
    },
    socialProviders: features.google()
      ? {
          google: {
            clientId: e.GOOGLE_CLIENT_ID,
            clientSecret: e.GOOGLE_CLIENT_SECRET,
            redirectURI: `${e.PUBLIC_URL}/auth/google/callback`,
            scope: CALENDAR_SCOPES,
            accessType: "offline",
            prompt: "select_account consent",
          },
        }
      : {},
    account: { accountLinking: { enabled: true, trustedProviders: ["google"] } },
    user: {
      additionalFields: {
        role: { type: "string", input: false, defaultValue: "user" },
        isDemo: { type: "boolean", input: false, defaultValue: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    advanced: { cookiePrefix: "hobby" },
    databaseHooks: {
      user: {
        create: {
          after: async (created) => {
            await db().insert(profile).values({ userId: created.id }).onConflictDoNothing();
          },
        },
      },
    },
    plugins: [
      passkeyPlugin({ rpID: host, rpName: BRAND.name, origin: origins() }),
      nextCookies(),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
const g = globalThis as unknown as { __hobbyAuth?: Auth };

export function auth(): Auth {
  g.__hobbyAuth ??= createAuth();
  return g.__hobbyAuth;
}
