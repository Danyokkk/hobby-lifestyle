import "server-only";
import { scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { nextCookies } from "better-auth/next-js";
import { passkey as passkeyPlugin } from "@better-auth/passkey";
import { jwt } from "better-auth/plugins";
import { mcp } from "@better-auth/mcp";
import { BRAND } from "@hobby/config";
import { PASSKEY_EMAIL_DOMAIN } from "@/lib/utils";
import { DEMO_DOMAIN, methodOf } from "@/lib/device";
import { visitorLang } from "@/lib/visitor-lang";
import { eq } from "drizzle-orm";
import { env, features } from "@hobby/config/env";
import {
  account,
  db,
  jwks,
  oauthAccessToken,
  oauthClient,
  oauthClientAssertion,
  oauthClientResource,
  oauthConsent,
  oauthRefreshToken,
  oauthResource,
  passkey,
  profile,
  session,
  user,
  verification,
} from "@hobby/db";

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

const PASSKEY_NEW = "new_";
function passkeyName(context: string | null | undefined): string {
  let name = "";
  try {
    name = String((JSON.parse(context ?? "{}") as { name?: unknown }).name ?? "");
  } catch {
    name = context ?? "";
  }
  return name.replace(/\s+/g, " ").trim().slice(0, 60) || "Friend";
}

/** The MCP server address that OAuth access tokens are issued for. */
export function mcpResource(): string {
  return `${env().PUBLIC_URL.replace(/\/$/, "")}/api/mcp`;
}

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
      schema: { user, session, account, verification, passkey, jwks, oauthClient, oauthResource, oauthClientResource, oauthRefreshToken, oauthAccessToken, oauthConsent, oauthClientAssertion },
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
      // Settings → Delete my account. Deleting the user removes everything they made (foreign keys cascade).
      deleteUser: {
        enabled: true,
        beforeDelete: async (u) => {
          const { revokeGoogle } = await import("@/server/account");
          await revokeGoogle(u.id);
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
      additionalFields: {
        signInMethod: { type: "string", input: false, required: false },
      },
    },
    advanced: { cookiePrefix: "hobby" },
    databaseHooks: {
      session: {
        create: {
          // How the session was opened (google, email, passkey, demo): the activity log and developer access use it.
          before: async (s, ctx) => {
            const [who] = await db().select({ email: user.email }).from(user).where(eq(user.id, s.userId));
            const provider = (ctx?.params as { id?: string } | undefined)?.id ?? null;
            return { data: { ...s, signInMethod: methodOf(ctx?.path, provider, who?.email) } };
          },
          after: async (s) => {
            // Not awaited: nobody should wait for the log to be written before they are signed in.
            const { recordSignIn } = await import("@/server/activity");
            void recordSignIn(s).catch((err: unknown) => console.warn("[activity] sign-in:", err instanceof Error ? err.message : err));
          },
        },
      },
      user: {
        create: {
          // Known as a demo from its first moment, so its session cookie says so too (no second sign-in needed).
          before: async (u) => (u.email.endsWith(DEMO_DOMAIN) ? { data: { ...u, isDemo: true, emailVerified: true } } : undefined),
          // The app opens in the language the person signed up in (they can change it in Settings).
          after: async (created, ctx) => {
            await db().insert(profile).values({ userId: created.id, lang: ctx?.headers ? visitorLang(ctx.headers) : "en" }).onConflictDoNothing();
          },
        },
      },
    },
    plugins: [
      passkeyPlugin({
        rpID: host,
        rpName: BRAND.name,
        origin: origins(),
        registration: {
          // Passkey-first sign-up: "Create account" asks only for a name, then Face ID / Touch ID.
          // Signed-in people adding a passkey still get it on their own account (the plugin uses the session).
          requireSession: false,
          resolveUser: ({ context }) => {
            const name = passkeyName(context);
            return { id: `${PASSKEY_NEW}${crypto.randomUUID().replace(/-/g, "")}`, name, displayName: name };
          },
          afterVerification: async ({ ctx, user: who, context }) => {
            if (!who.id.startsWith(PASSKEY_NEW)) return; // an existing account adding a passkey
            const created = await ctx.context.internalAdapter.createUser({
              name: passkeyName(context),
              email: `${who.id.slice(PASSKEY_NEW.length)}@${PASSKEY_EMAIL_DOMAIN}`,
              emailVerified: false,
            }, { method: "passkey" });
            return { userId: created.id };
          },
        },
      }),
      // "Sign in with Hobby Lifestyle" for AI apps (ChatGPT, Claude, Cursor…): OAuth 2.1 for the MCP server.
      jwt(),
      mcp({
        loginPage: "/login",
        consentPage: "/oauth/consent",
        resource: mcpResource(),
        // AI apps register themselves the first time they connect (no manual client setup).
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        // Desktop tools (Claude Code, Cursor) call back to http://localhost without saying they are native apps.
        clientRegistrationDefaultApplicationType: "infer",
        // The sign-in page can say which app is asking (the request is signed, so only real flows can ask).
        allowPublicClientPrelogin: true,
      }),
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
