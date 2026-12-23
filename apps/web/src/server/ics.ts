import "server-only";
import { env } from "@hobby/config/env";
import { BRAND } from "@hobby/config";

/** Minutes that a time zone is ahead of UTC at a moment. */
function offsetMinutes(ts: number, tz: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(ts))
      .map((x) => [x.type, x.value]),
  );
  return Math.round((Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!) - ts) / 60_000);
}

/** A local date and time in a time zone, as a real moment. */
export function zonedToUtc(date: string, time: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let utc = guess - offsetMinutes(guess, tz) * 60_000;
  const again = offsetMinutes(utc, tz);
  utc = guess - again * 60_000;
  return new Date(utc);
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
/** Lines longer than 75 bytes are folded (RFC 5545). */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > 73) {
      out.push(cur);
      cur = " " + ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
}

export type IcsSession = { id: string; date: string; start: string; minutes: number; title: string; detail: string; hobby: string; emoji: string; steps: { title: string; minutes: number }[] };

/** An .ics file with one event per lesson and a 15-minute alert: Apple Calendar, Outlook, Google and others. */
export function buildIcs(sessions: IcsSession[], tz: string, name: string): string {
  const now = stamp(new Date());
  const base = env().PUBLIC_URL;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${BRAND.name}//Plan//EN`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`, `X-WR-TIMEZONE:${tz}`];
  for (const s of sessions) {
    const start = zonedToUtc(s.date, s.start, tz);
    const end = new Date(start.getTime() + s.minutes * 60_000);
    const steps = s.steps.map((x) => `• ${x.title} (${x.minutes} min)`).join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@${new URL(base).hostname}`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${esc(`${s.title} · ${s.hobby}`)}`,
      `DESCRIPTION:${esc(`${s.hobby}${s.detail ? `: ${s.detail}` : ""}${steps ? `\n\n${steps}` : ""}\n\nStart the session: ${base}/lesson/${s.id}`)}`,
      `URL:${base}/lesson/${s.id}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(s.title)}`,
      "TRIGGER:-PT15M",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
