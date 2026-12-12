/**
 * Hobby Lifestyle 2.0 database. Everything lives in the Postgres schema `hl`, next to (and separate
 * from) the tables of the first version, so both can run on the same Supabase database.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const hl = pgSchema("hl");

const id = () => text("id").primaryKey();
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ---------------------------------------------------------------- Better Auth */

export const user = hl.table("user", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("user"),
  isDemo: boolean("is_demo").notNull().default(false),
  legacyId: text("legacy_id"),
  createdAt: created(),
  updatedAt: updated(),
});

export const session = hl.table(
  "session",
  {
    id: id(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    /** How this session was opened: google, email, passkey, demo (developer admin access needs google). */
    signInMethod: text("sign_in_method"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = hl.table(
  "account",
  {
    id: id(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = hl.table("verification", {
  id: id(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: created(),
  updatedAt: updated(),
});

export const passkey = hl.table("passkey", {
  id: id(),
  name: text("name"),
  publicKey: text("public_key").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  credentialID: text("credential_id").notNull(),
  counter: integer("counter").notNull(),
  deviceType: text("device_type").notNull(),
  backedUp: boolean("backed_up").notNull(),
  transports: text("transports"),
  aaguid: text("aaguid"),
  createdAt: created(),
});

/* ---------------------------------------------------------------- Product */

export type FreeSlot = { day: number; start: string; end: string };

export const profile = hl.table("profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  timezone: text("timezone").notNull().default("UTC"),
  sessionMinutes: integer("session_minutes").notNull().default(30),
  freeSlots: jsonb("free_slots").$type<FreeSlot[]>().notNull().default([]),
  xp: integer("xp").notNull().default(0),
  city: text("city").notNull().default(""),
  avatarColor: text("avatar_color").notNull().default("#EE6A35"),
  showOnLeaderboard: boolean("show_on_leaderboard").notNull().default(true),
  /** The assistant may keep this user's chats to improve (disclosed on first use; opt-out in Settings). */
  assistantLearning: boolean("assistant_learning").notNull().default(true),
  learningNoticeSeen: boolean("learning_notice_seen").notNull().default(false),
  onboarded: boolean("onboarded").notNull().default(false),
  toursSeen: jsonb("tours_seen").$type<string[]>().notNull().default([]),
  lang: text("lang").notNull().default("en"),
  /** Which notifications they get, by kind; a missing kind is on. */
  notifyPrefs: jsonb("notify_prefs").$type<NotifyPrefs>().notNull().default({}),
  createdAt: created(),
  updatedAt: updated(),
});

export type NotifyKind = "security" | "achievement" | "announcement" | "coach" | "reminder";
export type NotifyPrefs = Partial<Record<NotifyKind, { app?: boolean; push?: boolean }>>;

export const goal = hl.table(
  "goal",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    hobby: text("hobby").notNull(),
    emoji: text("emoji").notNull().default("sparkle"),
    color: text("color").notNull().default("#EE6A35"),
    target: text("target").notNull(),
    level: text("level").notNull(),
    startDate: date("start_date").notNull(),
    deadline: date("deadline").notNull(),
    weeks: integer("weeks").notNull(),
    summary: text("summary").notNull().default(""),
    status: text("status").notNull().default("active"), // active | done | archived
    source: text("source").notNull().default("ai"), // ai | builtin | imported
    /** Free courses, channels and tutorials picked for this goal (filled in the background). */
    library: jsonb("library").$type<LibraryItem[]>().notNull().default([]),
    libraryAt: timestamp("library_at", { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("goal_user_idx").on(t.userId)],
);

export const milestone = hl.table(
  "milestone",
  {
    id: id(),
    goalId: text("goal_id")
      .notNull()
      .references(() => goal.id, { onDelete: "cascade" }),
    week: integer("week").notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    done: boolean("done").notNull().default(false),
  },
  (t) => [index("milestone_goal_idx").on(t.goalId)],
);

export type LessonStep = { title: string; minutes: number; tip?: string };
export type Resource = { title: string; url: string; kind: string; source: string };
export type LibraryItem = {
  title: string;
  url: string;
  kind: "course" | "video" | "channel" | "article" | "app" | "book";
  source: string;
  why: string;
  free: boolean;
  /** Which week of the plan it fits best (0 = the whole way). */
  week: number;
};

/** One planned practice session (a "lesson"). */
export const practice = hl.table(
  "practice",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    goalId: text("goal_id")
      .notNull()
      .references(() => goal.id, { onDelete: "cascade" }),
    week: integer("week").notNull().default(1),
    date: date("date").notNull(),
    start: text("start").notNull(), // "HH:MM" local time
    minutes: integer("minutes").notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    steps: jsonb("steps").$type<LessonStep[]>().notNull().default([]),
    resources: jsonb("resources").$type<Resource[]>().notNull().default([]),
    status: text("status").notNull().default("planned"), // planned | done | skipped
    doneAt: timestamp("done_at", { withTimezone: true }),
    focusSeconds: integer("focus_seconds").notNull().default(0),
    note: text("note").notNull().default(""),
    mood: integer("mood"),
    gcalEventId: text("gcal_event_id"),
    /** When the "starts soon" push reminder went out. */
    remindedAt: timestamp("reminded_at", { withTimezone: true }),
    /** The day a missed session was first planned for, before it moved itself to the next free slot. */
    movedFrom: date("moved_from"),
    movedAt: timestamp("moved_at", { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("practice_user_date_idx").on(t.userId, t.date), index("practice_goal_idx").on(t.goalId)],
);

export const skill = hl.table(
  "skill",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    goalId: text("goal_id")
      .notNull()
      .references(() => goal.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    stage: text("stage").notNull().default("todo"), // todo | practicing | mastered
    position: integer("position").notNull().default(0),
    createdAt: created(),
  },
  (t) => [index("skill_goal_idx").on(t.goalId)],
);

export const habit = hl.table(
  "habit",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    goalId: text("goal_id").references(() => goal.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    emoji: text("emoji").notNull().default("check"),
    color: text("color").notNull().default("#EE6A35"),
    perWeek: integer("per_week").notNull().default(7),
    archived: boolean("archived").notNull().default(false),
    createdAt: created(),
  },
  (t) => [index("habit_user_idx").on(t.userId)],
);

export const habitLog = hl.table(
  "habit_log",
  {
    habitId: text("habit_id")
      .notNull()
      .references(() => habit.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
  },
  (t) => [primaryKey({ columns: [t.habitId, t.date] })],
);

export const xpEvent = hl.table(
  "xp_event",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    points: integer("points").notNull(),
    label: text("label").notNull().default(""),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("xp_user_idx").on(t.userId, t.at)],
);

/** Google Calendar connection (tokens live in Better Auth's `account` row for provider google). */
export const googleLink = hl.table("google_link", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  email: text("email").notNull().default(""),
  calendarId: text("calendar_id").notNull().default(""),
  syncToken: text("sync_token").notNull().default(""),
  status: text("status").notNull().default("ok"), // ok | syncing | error | setup | reconnect
  lastError: text("last_error").notNull().default(""),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  createdAt: created(),
  updatedAt: updated(),
});

/** Personal access tokens for the MCP server and the CLI (only a SHA-256 of the token is stored). */
export const apiToken = hl.table(
  "api_token",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull(),
    prefix: text("prefix").notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [uniqueIndex("api_token_hash_idx").on(t.tokenHash)],
);

/* ---------------------------------------------------------------- Assistant */

export const assistantThread = hl.table(
  "assistant_thread",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("New chat"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("thread_user_idx").on(t.userId, t.updatedAt)],
);

export type ToolCallLog = { name: string; args: unknown; result: string };

export const assistantMessage = hl.table(
  "assistant_message",
  {
    id: id(),
    threadId: text("thread_id")
      .notNull()
      .references(() => assistantThread.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant
    content: text("content").notNull(),
    toolCalls: jsonb("tool_calls").$type<ToolCallLog[]>().notNull().default([]),
    page: text("page").notNull().default(""),
    voice: boolean("voice").notNull().default(false),
    latencyMs: integer("latency_ms"),
    model: text("model").notNull().default(""),
    rating: integer("rating").notNull().default(0), // -1 | 0 | 1
    /** False when the user opted out of learning: kept for their history only, never reviewed. */
    learnable: boolean("learnable").notNull().default(true),
    reviewed: boolean("reviewed").notNull().default(false),
    createdAt: created(),
  },
  (t) => [
    index("message_thread_idx").on(t.threadId, t.createdAt),
    index("message_review_idx").on(t.reviewed, t.learnable),
  ],
);

/** What the assistant has learned: reused in every answer that matches. */
export const assistantKnowledge = hl.table(
  "assistant_knowledge",
  {
    id: id(),
    kind: text("kind").notNull(), // faq | tip | correction | insight
    title: text("title").notNull(),
    content: text("content").notNull(),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    status: text("status").notNull().default("active"), // active | pending | disabled
    confidence: real("confidence").notNull().default(0.5),
    uses: integer("uses").notNull().default(0),
    evidence: integer("evidence").notNull().default(1),
    createdBy: text("created_by").notNull().default("reviewer"), // reviewer | admin
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    index("knowledge_search_idx").using(
      "gin",
      sql`to_tsvector('simple', ${t.title} || ' ' || ${t.content})`,
    ),
  ],
);

export type ReviewInsight = { topic: string; count: number; note: string };

export const assistantReview = hl.table("assistant_review", {
  id: id(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  messages: integer("messages").notNull().default(0),
  created: integer("created").notNull().default(0),
  updated: integer("updated").notNull().default(0),
  summary: text("summary").notNull().default(""),
  insights: jsonb("insights").$type<ReviewInsight[]>().notNull().default([]),
  ok: boolean("ok").notNull().default(true),
});

/** Admin-controlled settings (model, effort, auto-approve threshold, extra instructions). */
export const appSetting = hl.table("app_setting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updated(),
});

/** A browser or phone that asked for reminders (Web Push). */
export const pushSubscription = hl.table(
  "push_subscription",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent").notNull().default(""),
    /** The local date of the last evening "keep your streak" nudge. */
    lastNudgeOn: date("last_nudge_on"),
    createdAt: created(),
  },
  (t) => [uniqueIndex("push_endpoint_idx").on(t.endpoint), index("push_user_idx").on(t.userId)],
);

/* ---------------------------------------------------------------- OAuth for AI tools (MCP sign-in) */
// Generated from the Better Auth jwt + mcp (oauth-provider) plugins: property names must match theirs.

export const jwks = hl.table(
  "jwks",
  {
    id: id(),
    publicKey: text("public_key").notNull(),
    privateKey: text("private_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    alg: text("alg"),
    crv: text("crv"),
  },
);

export const oauthClient = hl.table(
  "oauth_client",
  {
    id: id(),
    clientId: text("client_id").notNull().unique(),
    clientSecret: text("client_secret"),
    clientDiscoveryId: text("client_discovery_id"),
    disabled: boolean("disabled").default(false),
    skipConsent: boolean("skip_consent"),
    enableEndSession: boolean("enable_end_session"),
    subjectType: text("subject_type"),
    scopes: text("scopes").array(),
    clientCredentialsScopes: text("client_credentials_scopes").array().default(sql`'{}'::text[]`),
    userId: text("user_id").references((): AnyPgColumn => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    name: text("name"),
    uri: text("uri"),
    icon: text("icon"),
    contacts: text("contacts").array(),
    tos: text("tos"),
    policy: text("policy"),
    softwareId: text("software_id"),
    softwareVersion: text("software_version"),
    softwareStatement: text("software_statement"),
    redirectUris: text("redirect_uris").array().notNull(),
    postLogoutRedirectUris: text("post_logout_redirect_uris").array(),
    backchannelLogoutUri: text("backchannel_logout_uri"),
    backchannelLogoutSessionRequired: boolean("backchannel_logout_session_required"),
    tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
    applicationType: text("application_type"),
    jwks: text("jwks"),
    jwksUri: text("jwks_uri"),
    grantTypes: text("grant_types").array(),
    responseTypes: text("response_types").array(),
    requirePKCE: boolean("require_pkce"),
    dpopBoundAccessTokens: boolean("dpop_bound_access_tokens").default(false),
    referenceId: text("reference_id"),
    metadata: jsonb("metadata"),
  },
  (t) => [index("oauth_client_user_id_idx").on(t.userId)],
);

export const oauthResource = hl.table(
  "oauth_resource",
  {
    id: id(),
    identifier: text("identifier").notNull().unique(),
    name: text("name").notNull(),
    accessTokenTtl: integer("access_token_ttl"),
    refreshTokenTtl: integer("refresh_token_ttl"),
    signingAlgorithm: text("signing_algorithm"),
    signingKeyId: text("signing_key_id"),
    allowedScopes: text("allowed_scopes").array(),
    customClaims: jsonb("custom_claims"),
    dpopBoundAccessTokensRequired: boolean("dpop_bound_access_tokens_required").default(false),
    disabled: boolean("disabled").default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    policyVersion: integer("policy_version").default(1),
    metadata: jsonb("metadata"),
  },
);

export const oauthClientResource = hl.table(
  "oauth_client_resource",
  {
    id: id(),
    clientId: text("client_id").notNull().references((): AnyPgColumn => oauthClient.clientId, { onDelete: "cascade" }),
    resourceId: text("resource_id").notNull().references((): AnyPgColumn => oauthResource.identifier, { onDelete: "cascade" }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [index("oauth_client_resource_client_id_idx").on(t.clientId), index("oauth_client_resource_resource_id_idx").on(t.resourceId)],
);

export const oauthRefreshToken = hl.table(
  "oauth_refresh_token",
  {
    id: id(),
    token: text("token").notNull().unique(),
    clientId: text("client_id").notNull().references((): AnyPgColumn => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("session_id").references((): AnyPgColumn => session.id, { onDelete: "set null" }),
    userId: text("user_id").notNull().references((): AnyPgColumn => user.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    revoked: timestamp("revoked", { withTimezone: true }),
    rotatedAt: timestamp("rotated_at", { withTimezone: true }),
    rotationReplayResponse: text("rotation_replay_response"),
    rotationReplayExpiresAt: timestamp("rotation_replay_expires_at", { withTimezone: true }),
    authTime: timestamp("auth_time", { withTimezone: true }),
    confirmation: jsonb("confirmation"),
    scopes: text("scopes").array().notNull(),
  },
  (t) => [index("oauth_refresh_token_client_id_idx").on(t.clientId), index("oauth_refresh_token_session_id_idx").on(t.sessionId), index("oauth_refresh_token_user_id_idx").on(t.userId), index("oauth_refresh_token_authorization_code_id_idx").on(t.authorizationCodeId)],
);

export const oauthAccessToken = hl.table(
  "oauth_access_token",
  {
    id: id(),
    token: text("token").unique(),
    clientId: text("client_id").notNull().references((): AnyPgColumn => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("session_id").references((): AnyPgColumn => session.id, { onDelete: "set null" }),
    userId: text("user_id").references((): AnyPgColumn => user.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    refreshId: text("refresh_id").references((): AnyPgColumn => oauthRefreshToken.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    revoked: timestamp("revoked", { withTimezone: true }),
    confirmation: jsonb("confirmation"),
    scopes: text("scopes").array().notNull(),
  },
  (t) => [index("oauth_access_token_client_id_idx").on(t.clientId), index("oauth_access_token_session_id_idx").on(t.sessionId), index("oauth_access_token_user_id_idx").on(t.userId), index("oauth_access_token_authorization_code_id_idx").on(t.authorizationCodeId), index("oauth_access_token_refresh_id_idx").on(t.refreshId)],
);

export const oauthConsent = hl.table(
  "oauth_consent",
  {
    id: id(),
    clientId: text("client_id").notNull().references((): AnyPgColumn => oauthClient.clientId, { onDelete: "cascade" }),
    userId: text("user_id").references((): AnyPgColumn => user.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    resources: text("resources").array(),
    requestedUserInfoClaims: text("requested_user_info_claims").array(),
    scopes: text("scopes").array().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (t) => [index("oauth_consent_client_id_idx").on(t.clientId), index("oauth_consent_user_id_idx").on(t.userId)],
);

export const oauthClientAssertion = hl.table(
  "oauth_client_assertion",
  {
    id: id(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
);

/**
 * Product analytics: anonymous counts only, to see whether people get from a hobby to a planned and practised
 * session. No user id, no names, no text; props hold small numbers and fixed labels.
 */
export const event = hl.table(
  "event",
  {
    id: id(),
    name: text("name").notNull(),
    props: jsonb("props").$type<Record<string, string | number | boolean>>().notNull().default({}),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("event_name_at_idx").on(t.name, t.at)],
);

/* ---------------------------------------------------------------- Activity log and notifications */

/**
 * What people do in the app, tied to their account (unlike `event`): sign-ins and sign-ups (method, device,
 * shortened IP), pages opened and actions taken. For the admin panel, the statistics, and the coach's view of
 * their week. Removed with the account; rows older than 90 days are deleted.
 */
export const activity = hl.table(
  "activity",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** sign_in | sign_up | sign_out | page | action */
    kind: text("kind").notNull(),
    /** The method (google, email, passkey, demo), the path, or the action's name. */
    name: text("name").notNull(),
    props: jsonb("props").$type<Record<string, string | number | boolean>>().notNull().default({}),
    /** Browser and system, e.g. "Chrome on Windows". */
    device: text("device"),
    /** Shortened, never the full address: 203.0.113.x */
    ip: text("ip"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_user_at_idx").on(t.userId, t.at), index("activity_kind_at_idx").on(t.kind, t.at), index("activity_at_idx").on(t.at)],
);

/** Stored notifications (the bell's "Updates"): one per event, read on any device. */
export const notification = hl.table(
  "notification",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").$type<NotifyKind>().notNull(),
    /** One notification per event and person, e.g. "level-5" or "signin-<session>". */
    key: text("key").notNull(),
    /** Announcements carry their own text; other kinds are written on the client from `data`, in the app's language. */
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    href: text("href").notNull().default("/today"),
    data: jsonb("data").$type<Record<string, string | number | boolean>>().notNull().default({}),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [uniqueIndex("notification_user_key_idx").on(t.userId, t.key), index("notification_user_created_idx").on(t.userId, t.createdAt)],
);
