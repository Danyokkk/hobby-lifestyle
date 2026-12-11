#!/usr/bin/env node
/**
 * hobby: the Hobby Lifestyle command line.
 *
 *   hobby login <token>            save a personal token (create one at /connections)
 *   hobby today                    today's and the next sessions
 *   hobby week                     the next 7 days
 *   hobby done <session-id>        mark a session done
 *   hobby skip <session-id>        skip a session
 *   hobby move <id> <date> <time>  e.g. hobby move ps_123 2026-12-14 19:00
 *   hobby habit "<title>"          add a daily habit
 *   hobby ask "<anything>"         talk to the Hobby Lifestyle Assistant
 *   hobby json <tool> '<args>'     call any tool and print JSON (for scripts and automations)
 *
 * Settings: ~/.config/hobby-lifestyle.json; HOBBY_URL and HOBBY_TOKEN override them.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const CONFIG = join(homedir(), ".config", "hobby-lifestyle.json");
const c = { dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m`, orange: (s) => `\x1b[38;5;209m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m` };

function config() {
  let file = {};
  try {
    file = JSON.parse(readFileSync(CONFIG, "utf8"));
  } catch {}
  return { url: (process.env.HOBBY_URL || file.url || "https://hobby.daan1k.xyz").replace(/\/$/, ""), token: process.env.HOBBY_TOKEN || file.token || "" };
}

async function api(method, path, body) {
  const { url, token } = config();
  if (!token) throw new Error("Not signed in. Run: hobby login <token>  (create a token at " + url + "/connections)");
  const res = await fetch(url + "/api/v1/" + path, {
    method,
    headers: { authorization: "Bearer " + token, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "The server answered " + res.status);
  return json;
}

const tool = (name, args) => api("POST", "tool", { name, args });
const iso = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function printSessions(list) {
  if (!list.length) return console.log(c.dim("  Nothing planned."));
  let day = "";
  for (const s of list) {
    if (s.date !== day) {
      day = s.date;
      console.log("\n" + c.bold(new Date(s.date + "T12:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })));
    }
    const mark = s.status === "done" ? c.green("✓") : s.status === "skipped" ? c.dim("–") : c.orange("●");
    console.log(`  ${mark} ${s.start}  ${s.title} ${c.dim(`· ${s.hobby} · ${s.minutes} min · ${s.id}`)}`);
  }
}

const [cmd, ...args] = process.argv.slice(2).filter((a) => a !== "--");
try {
  switch (cmd) {
    case "login": {
      if (!args[0]?.startsWith("hl_")) throw new Error("Usage: hobby login hl_…");
      mkdirSync(dirname(CONFIG), { recursive: true });
      writeFileSync(CONFIG, JSON.stringify({ url: config().url, token: args[0] }, null, 2), { mode: 0o600 });
      const o = await api("GET", "overview");
      console.log(c.green("✓ Signed in.") + ` Level ${o.level}, ${o.streak?.current ?? 0}-day streak, ${o.goals.length} goal(s).`);
      break;
    }
    case "today":
    case undefined: {
      const o = await api("GET", "overview");
      console.log(c.orange("Hobby Lifestyle") + c.dim(` · level ${o.level} · ${o.xp} XP · 🔥 ${o.streak?.current ?? 0} days`));
      printSessions(o.next7days.filter((s) => s.date === o.today).concat(o.next7days.filter((s) => s.date > o.today).slice(0, 2)));
      break;
    }
    case "week": {
      const from = iso();
      const to = iso(new Date(Date.now() + 6 * 86400000));
      printSessions(await api("GET", `sessions?from=${from}&to=${to}`));
      break;
    }
    case "done":
    case "skip":
      console.log((await tool(cmd === "done" ? "complete_session" : "skip_session", { session_id: args[0] })).result);
      break;
    case "move":
      console.log((await tool("move_session", { session_id: args[0], date: args[1], start: args[2] })).result);
      break;
    case "habit":
      console.log((await tool("create_habit", { title: args.join(" ") })).result);
      break;
    case "ask": {
      const r = await api("POST", "ask", { message: args.join(" ") });
      if (r.tools?.length) console.log(c.dim(r.tools.map((t) => "✓ " + t).join("\n")));
      console.log(r.answer);
      break;
    }
    case "json":
      console.log(JSON.stringify(await tool(args[0], args[1] ? JSON.parse(args[1]) : {}), null, 2));
      break;
    default:
      console.log(readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(2, 15).map((l) => l.replace(/^ \* ?/, "")).join("\n"));
  }
} catch (e) {
  console.error("\x1b[31m✗\x1b[0m " + e.message);
  process.exit(1);
}
