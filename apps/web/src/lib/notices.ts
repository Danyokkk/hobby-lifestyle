import { plural, translate } from "./i18n";

/** A stored notification as the client gets it. */
export type StoredNotice = {
  id: string;
  kind: "security" | "achievement" | "announcement" | "coach" | "reminder";
  title: string;
  body: string;
  href: string;
  data: Record<string, string | number | boolean>;
  readAt: string | null;
  createdAt: string;
};

const METHOD: Record<string, string> = { google: "Google", email: "Email and password", passkey: "Passkey", demo: "Demo" };

/**
 * The words of a stored notification in the app's language (the bell, the notifications page, and push).
 * Announcements carry their own words; the rest are written here from their data.
 */
export function noticeText(n: Pick<StoredNotice, "kind" | "title" | "body" | "data">, lang: string): { title: string; body: string } {
  const t = (text: string, vars?: Record<string, string | number>) => translate(text, lang, vars);
  const d = n.data;
  if (n.kind === "announcement" || d.type === undefined) return { title: n.title || t("Announcement"), body: n.body };
  if (d.type === "signin")
    return {
      title: t("New sign-in to your account"),
      body: t("{device}, with {method}. Not you? Change your password and sign out other devices in Settings.", {
        device: String(d.device ?? ""),
        method: t(METHOD[String(d.method)] ?? String(d.method ?? "")),
      }),
    };
  if (d.type === "level") return { title: t("Level {level} reached", { level: Number(d.level) }), body: t("Every session counts. Keep going!") };
  if (d.type === "milestone") return { title: t("Milestone done: {title}", { title: String(d.title ?? "") }), body: t("A whole week of your plan, finished.") };
  if (d.type === "streak") {
    const days = Number(d.days);
    return { title: t("{days} {word} in a row", { days, word: plural(days, lang, ["day", "days"], ["день", "дня", "дней"]) }), body: t("Your streak is growing. Practise today to keep it.") };
  }
  if (d.type === "rescheduled") {
    const count = Number(d.count);
    return {
      title: t("Missed sessions moved"),
      body: t("Your coach moved {count} missed {word} to your free time.", { count, word: plural(count, lang, ["session", "sessions"], ["занятие", "занятия", "занятий"]) }),
    };
  }
  return { title: n.title, body: n.body };
}
