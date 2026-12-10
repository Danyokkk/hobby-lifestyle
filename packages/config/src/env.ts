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
  google: () => env().GOOGLE_CLIENT_ID.length > 0 && env().GOOGLE_CLIENT_SECRET.length > 0,
};
