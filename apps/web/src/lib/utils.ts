import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "2026-12-11" for a Date, in local time (never UTC-shifted). */
export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseIso(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function addDays(date: string, days: number): string {
  const d = parseIso(date);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

/** Monday of the week that contains `date`. */
export function weekStart(date: string): string {
  const d = parseIso(date);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return isoDate(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86_400_000);
}

export function minutesLabel(min: number, lang = "en"): string {
  const [mi, hr] = lang === "ru" ? ["мин", "ч"] : ["min", "h"];
  if (min < 60) return `${min} ${mi}`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} ${hr} ${m} ${mi}` : `${h} ${hr}`;
}

/** How a person appears to others: "Maria Ivanova" -> "Maria I.", and an address is never shown. */
export function publicName(name: string): string {
  const parts = name.split("@")[0]!.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Friend";
  const last = parts.length > 1 ? [...parts.at(-1)!][0] : undefined;
  return last ? `${parts[0]} ${last.toUpperCase()}.` : parts[0]!;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToTime(total: number): string {
  const t = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return "Late night";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Accounts made with a passkey only get a placeholder email on this domain (never mailed). */
export const PASSKEY_EMAIL_DOMAIN = "passkey.hobby.local";
/** The email to show for an account: nothing for passkey-only accounts. */
export function shownEmail(email: string): string {
  return email.endsWith(`@${PASSKEY_EMAIL_DOMAIN}`) ? "" : email;
}

/** The 11-character id of a YouTube video link, or null. */
export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1]! : null;
}

/** The site a link points to ("youtube.com"), or "" for a malformed URL. Never throws. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** The small line under a tutorial: "Video · Andy Guitar", or just the site when kind and source are empty. */
export function resourceMeta(r: { kind?: string; source?: string; url: string }, t: (s: string) => string = (s) => s): string {
  const parts = [r.kind ? t(r.kind) : "", r.source?.trim() ?? ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : hostOf(r.url);
}

/** Removes emoji (pictographs, their variation selectors and joiners): the UI uses line icons only. */
export function stripEmoji(text: string): string {
  return text.replace(/\p{Extended_Pictographic}[\u{FE0F}\u{200D}\p{Emoji_Modifier}]*/gu, "").replace(/[\u{FE0F}\u{200D}]/gu, "").replace(/ {2,}/g, " ");
}
