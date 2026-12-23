import { z } from "zod";

/**
 * Server environment, checked once on first use. A missing required value stops the app with a
 * clear message instead of failing later inside a request.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required (Supabase -> Connect -> Session pooler URI)"),
  APP_SECRET: z.string().min(16, "APP_SECRET is required (it signs sessions and encrypts Google tokens)"),
  PUBLIC_URL: z.string().url().default("http://localhost:3005"),
  /** Extra origins allowed to sign in (comma separated), e.g. the backup address of the demo. */
  TRUSTED_ORIGINS: z.string().default(""),
  OPENAI_API_KEY: z.string().default(""),
  OPENAI_BASE_URL: z.string().default(""),
  MODEL: z.string().default("gpt-6-luna"),
  /** Chat effort is low on purpose: answers start in about a second. */
  ASSISTANT_REASONING_EFFORT: z.string().default("low"),
  /** Plan drafting effort (named differently from version 1, whose PLANNER_REASONING_EFFORT was "high"). */
  PLAN_REASONING_EFFORT: z.string().default("low"),
  TRANSCRIBE_MODEL: z.string().default("gpt-transcribe"),
  /**
   * Free AI for the coach (any one is enough; they are tried in this order). Keys stay on the server.
   * Groq: free tier, OpenAI-compatible, fast tool calling. OpenRouter: free models, a small daily allowance.
   * Gemini: opt-in only (AI_ALLOW_GEMINI=1), because its free tier may use prompts for training and is not
   * offered for users in the EEA, UK and Switzerland.
   */
  GROQ_API_KEY: z.string().default(""),
  GROQ_MODEL: z.string().default("openai/gpt-oss-120b"),
  GROQ_TRANSCRIBE_MODEL: z.string().default("whisper-large-v3-turbo"),
  OPENROUTER_API_KEY: z.string().default(""),
  OPENROUTER_MODEL: z.string().default("google/gemma-4-31b-it:free"),
  GEMINI_API_KEY: z.string().default(""),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
  AI_ALLOW_GEMINI: z.enum(["0", "1"]).default("0"),
  /** Optional order, e.g. "groq,openrouter,openai". Unknown or unconfigured names are ignored. */
  AI_PROVIDERS: z.string().default(""),
  /** Comma-separated addresses that get the admin panel without a password when signed in with Google. */
  ADMIN_EMAILS: z.string().default(""),
  /** Claude (paid, optional): when its key is set, Claude answers the coach first. */
  ANTHROPIC_API_KEY: z.string().default(""),
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-5"),
  /** Coach messages one person may send: per minute and per day. */
  COACH_PER_MINUTE: z.coerce.number().int().positive().default(8),
  COACH_PER_DAY: z.coerce.number().int().positive().default(120),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  ADMIN_PASSWORD: z.string().default(""),
  DATABASE_POOL_SIZE: z.coerce.number().int().positive().default(5),
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Hobby Lifestyle cannot start; fix these environment values:\n${problems}`);
  }
  cached = parsed.data;
  return cached;
}

export const features = {
  ai: () => env().OPENAI_API_KEY.length > 0,
  /** Any model the coach can talk to (free providers included). */
  coach: () => {
    const e = env();
    return Boolean(e.ANTHROPIC_API_KEY || e.GROQ_API_KEY || e.OPENROUTER_API_KEY || (e.GEMINI_API_KEY && e.AI_ALLOW_GEMINI === "1") || e.OPENAI_API_KEY);
  },
  google: () => env().GOOGLE_CLIENT_ID.length > 0 && env().GOOGLE_CLIENT_SECRET.length > 0,
};
