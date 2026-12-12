import { describe, expect, it } from "vitest";
import { isEcho, isGoodbye, isInterruption, stripEcho, talkWords } from "@/lib/talk";
import { deviceOf, methodOf, shortIp } from "@/lib/device";
import { noticeText } from "@/lib/notices";
import { wants } from "@/server/notify";
import { pagePattern } from "@/server/activity";
import { isDeveloper } from "@/server/admin";

describe("voice conversation", () => {
  const reply = "Your guitar sessions are set for 30 minutes each this week. That is a solid length.";

  it("hears the coach's own voice as an echo, and the person as the person", () => {
    expect(isEcho("guitar sessions are set for 30 minutes", reply)).toBe(true);
    // Recognition often mishears the echo ("30" as "thirty"): most words still match, so it is an echo.
    expect(isEcho("set for thirty", reply)).toBe(true);
    expect(isEcho("no wait", reply)).toBe(false);
    expect(isEcho("wait, can we move it to Friday", reply)).toBe(false);
    expect(isEcho("", reply)).toBe(true);
    expect(isEcho("подожди, перенеси на пятницу", reply)).toBe(false);
    expect(talkWords("Πόσο συχνά;")).toEqual(["ποσο", "συχνα"]);
  });

  it("is interrupted by the person's words, never by its own voice coming back from the speakers", () => {
    const say = "Start with today's 30-minute guitar lesson: chord changes. Go slowly and make each change ring cleanly.";
    // Its own words, also misheard or in other forms, do not interrupt.
    for (const echo of ["start with today's 30 minute guitar lesson", "cord changes go slowly", "thirty minute guitar", "make each change ring", "changes", "um", ""])
      expect(isInterruption(echo, say), echo).toBe(false);
    // The person does: a cue word, or words of their own.
    for (const cut of ["wait", "stop", "wait, move it to Friday", "can you move it to Friday instead", "подожди", "стоп", "перенеси на пятницу", "Περίμενε", "άλλαξε το για την Παρασκευή"])
      expect(isInterruption(cut, say), cut).toBe(true);
    // A cue the coach is saying itself is its own echo.
    expect(isInterruption("wait", "Wait a minute between sets.")).toBe(false);
    // Russian word forms count as the coach's own words.
    expect(isInterruption("занятия по гитаре", "Сегодня у вас занятие по гитаре.")).toBe(false);
  });

  it("keeps what they said after cutting in, without the coach's last words before it", () => {
    const say = "Go slowly and make each change ring cleanly.";
    expect(stripEcho("ring cleanly wait move it to Friday", say)).toBe("wait move it to Friday");
    expect(stripEcho("wait move it to Friday", say)).toBe("wait move it to Friday");
    expect(stripEcho("change ring", say)).toBe("ring");
  });

  it("notices a goodbye in English, Russian and Greek, and only a short one", () => {
    for (const bye of ["bye", "Okay, thanks, bye!", "goodbye", "that's all for today", "see you tomorrow", "good night", "Пока", "спасибо, пока", "До свидания", "на сегодня всё", "Αντίο", "τα λέμε αύριο", "καληνύχτα"])
      expect(isGoodbye(bye), bye).toBe(true);
    for (const not of [
      "how do I say goodbye to my bad habit of skipping practice",
      "я пока не знаю",
      "пока не получилось сыграть аккорд",
      "γεια σου",
      "move my session to Friday",
      "",
    ])
      expect(isGoodbye(not), not).toBe(false);
  });
});

describe("activity log", () => {
  it("names the device without keeping the user agent", () => {
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0 Safari/537.36")).toBe("Chrome on Windows");
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1")).toBe("Safari on iPhone");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0 Safari/537.36 Edg/146.0")).toBe("Edge on Windows");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0 Mobile Safari/537.36")).toBe("Chrome on Android");
    expect(deviceOf("")).toBe("Unknown device");
  });

  it("keeps only part of the address", () => {
    expect(shortIp("203.0.113.42")).toBe("203.0.113.x");
    expect(shortIp("::ffff:198.51.100.7")).toBe("198.51.100.x");
    expect(shortIp("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe("2001:db8:85a3::x");
    expect(shortIp("127.0.0.1")).toBe("local");
    expect(shortIp("0000:0000:0000:0000:0000:0000:0000:0001")).toBe("local");
    expect(shortIp("2001:0db8:0000:0042::1")).toBe("2001:db8:0::x");
    expect(shortIp("")).toBeNull();
    expect(shortIp("not an address")).toBeNull();
  });

  it("knows how a session was opened", () => {
    expect(methodOf("/callback/:id", "google", "a@b.co")).toBe("google");
    expect(methodOf("/sign-in/email", null, "a@b.co")).toBe("email");
    expect(methodOf("/sign-up/email", null, "a@b.co")).toBe("email");
    expect(methodOf("/passkey/verify-authentication", null, "a@b.co")).toBe("passkey");
    expect(methodOf("/sign-in/email", null, "demo-1a2b@demo.hobby.local")).toBe("demo");
    expect(methodOf(null, null, "a@b.co")).toBe("server");
  });

  it("groups pages with ids", () => {
    expect(pagePattern("/goals/g_123?tab=week")).toEqual({ name: "/goals/[id]", id: "g_123" });
    expect(pagePattern("/lesson/p_9")).toEqual({ name: "/lesson/[id]", id: "p_9" });
    expect(pagePattern("/calendar/")).toEqual({ name: "/calendar" });
    expect(pagePattern("/goals")).toEqual({ name: "/goals" });
  });
});

describe("notifications", () => {
  it("writes each kind in the app's language", () => {
    const signin = { kind: "security" as const, title: "", body: "", data: { type: "signin", device: "Chrome on Windows", method: "google" } };
    expect(noticeText(signin, "en").title).toBe("New sign-in to your account");
    expect(noticeText(signin, "en").body).toContain("Chrome on Windows, with Google");
    expect(noticeText(signin, "ru").title).toBe("Новый вход в ваш аккаунт");
    expect(noticeText({ kind: "achievement", title: "", body: "", data: { type: "level", level: 5 } }, "en").title).toBe("Level 5 reached");
    expect(noticeText({ kind: "achievement", title: "", body: "", data: { type: "streak", days: 7 } }, "ru").title).toBe("7 дней подряд");
    expect(noticeText({ kind: "coach", title: "", body: "", data: { type: "rescheduled", count: 2 } }, "en").body).toBe("Your coach moved 2 missed sessions to your free time.");
    expect(noticeText({ kind: "announcement", title: "New: voice", body: "Talk over it.", data: {} }, "ru")).toEqual({ title: "New: voice", body: "Talk over it." });
  });

  it("follows their choices, but always shows security in the app", () => {
    expect(wants({}, "achievement", "app")).toBe(true);
    expect(wants({ achievement: { app: false } }, "achievement", "app")).toBe(false);
    expect(wants({ achievement: { app: false } }, "achievement", "push")).toBe(true);
    expect(wants({ security: { app: false } }, "security", "app")).toBe(true);
    expect(wants({ security: { push: false } }, "security", "push")).toBe(false);
  });
});

describe("developer admin access", () => {
  // The developer's own address is kept only as a hash and never written here (the repository is public);
  // the same rule is checked with addresses given through ADMIN_EMAILS.
  it("lets a listed address in only with a Google sign-in", () => {
    process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
    process.env.APP_SECRET ??= "test-secret-test-secret-test-secret-0123";
    process.env.ADMIN_EMAILS = "owner@example.com, Second@Example.org";
    expect(isDeveloper("owner@example.com", "google")).toBe(true);
    expect(isDeveloper("  OWNER@example.com ", "google")).toBe(true);
    expect(isDeveloper("second@example.org", "google")).toBe(true);
    // Email sign-up does not check the address, so a password session on it is not enough.
    expect(isDeveloper("owner@example.com", "email")).toBe(false);
    expect(isDeveloper("owner@example.com", "passkey")).toBe(false);
    expect(isDeveloper("owner@example.com", null)).toBe(false);
    expect(isDeveloper("someone@example.com", "google")).toBe(false);
    expect(isDeveloper("", "google")).toBe(false);
  });
});
