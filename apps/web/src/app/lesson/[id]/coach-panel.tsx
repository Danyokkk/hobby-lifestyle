"use client";
import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Sparkles, Volume2, VolumeX } from "lucide-react";
import type { Visual } from "@/server/assistant/tools";
import { useLang, useT } from "@/lib/i18n-client";
import { VoiceButton } from "@/components/voice/voice-button";
import { cn } from "@/lib/utils";
import { detectLang, speechLang } from "@/lib/i18n";
import { VisualCard } from "./visuals";

export type CoachMsg = { id: string; role: "coach" | "me"; text: string; visual?: Visual; pending?: boolean; local?: boolean };

/** Reads a reply aloud in the app's language. */
function speak(text: string, lang: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text.replace(/\*\*|`|#+/g, "").replace(/https?:\/\/\S+/g, "").slice(0, 400));
  u.lang = speechLang(detectLang(text) ?? lang);
  u.rate = 1.04;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

/**
 * The live coach beside a lesson: talk or type, short answers (spoken when you talk), and visuals it
 * puts on screen. The lesson adds its own lines too (step changes, halfway, last step) at no AI cost.
 */
export function CoachPanel({
  sessionId,
  step,
  elapsed,
  color,
  msgs,
  setMsgs,
  onVisual,
  suggestions,
  ask,
  claimAsk,
}: {
  sessionId: string;
  step: number;
  elapsed: number;
  color: string;
  msgs: CoachMsg[];
  setMsgs: React.Dispatch<React.SetStateAction<CoachMsg[]>>;
  onVisual?: () => void;
  suggestions: string[];
  /** A question from outside the panel (a tapped live cue); claimAsk makes sure only one panel sends it. */
  ask?: { n: number; text: string } | null;
  claimAsk?: (n: number) => boolean;
}) {
  const t = useT();
  const lang = useLang();
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [voiceOn, setVoiceOn] = React.useState(true);
  const thread = React.useRef<string | undefined>(undefined);
  const scroller = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  // This lesson's chat is saved as it happens: after a reload it is back above today's first line.
  const threadKey = `hl.lesson.${sessionId}.thread`;
  React.useEffect(() => {
    const id = setTimeout(async () => {
      try {
        const saved = localStorage.getItem(threadKey) ?? "";
        const r = await fetch(`/api/assistant?scope=${encodeURIComponent(`/lesson/${sessionId}`)}${saved ? `&thread=${encodeURIComponent(saved)}` : ""}`);
        if (!r.ok) return;
        const j = (await r.json()) as { threadId: string | null; messages: { id: string; role: string; content: string }[] };
        if (!j.threadId || !j.messages.length) return;
        thread.current = thread.current ?? j.threadId;
        setMsgs((m) => {
          if (m.some((x) => x.role === "me")) return m;
          const have = new Set(m.map((x) => x.id));
          const old = j.messages.filter((x) => !have.has(x.id)).map((x): CoachMsg => ({ id: x.id, role: x.role === "assistant" ? "coach" : "me", text: x.content }));
          return old.length ? [...old, ...m] : m;
        });
      } catch {
        /* offline: a fresh chat */
      }
    }, 300);
    return () => clearTimeout(id);
  }, [sessionId, threadKey, setMsgs]);

  const sendRef = React.useRef<(message: string) => void>(() => {});
  const send = async (message: string, voice = false) => {
    const q = message.trim();
    if (!q || busy) return;
    setText("");
    setBusy(true);
    const mine: CoachMsg = { id: `me-${Date.now()}`, role: "me", text: q };
    const aid = `c-${Date.now()}`;
    setMsgs((m) => [...m, mine, { id: aid, role: "coach", text: "", pending: true }]);
    let full = "";
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: q, threadId: thread.current, page: `/lesson/${sessionId}`, voice, lesson: { sessionId, step, elapsed: Math.round(elapsed) } }),
      });
      if (!res.ok || !res.body) throw new Error("bad");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i);
          buf = buf.slice(i + 1);
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as { type: string; id?: string; text?: string; message?: string; effect?: { kind: string; visual?: Visual } };
          if (ev.type === "thread" && ev.id) {
            thread.current = ev.id;
            localStorage.setItem(threadKey, ev.id);
          }
          if (ev.type === "delta" && ev.text) {
            full += ev.text;
            setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, text: full } : x)));
          }
          if (ev.type === "effect" && ev.effect?.kind === "visual" && ev.effect.visual) {
            const visual = ev.effect.visual;
            setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, visual } : x)));
            onVisual?.();
          }
          if (ev.type === "error") full = full || ev.message || t("The coach could not answer right now.");
        }
      }
      setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, text: full || x.text, pending: false } : x)));
      if (voice && voiceOn && full) speak(full, lang);
    } catch {
      setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, text: t("The coach could not answer right now."), pending: false } : x)));
    } finally {
      setBusy(false);
    }
  };
  React.useEffect(() => {
    sendRef.current = (m: string) => void send(m);
  });
  // After sendRef is current (effects run in order), so a panel that mounts with a question still sends it.
  React.useEffect(() => {
    if (ask && (claimAsk?.(ask.n) ?? true)) sendRef.current(ask.text);
  }, [ask, claimAsk]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between pb-2">
        <div className="flex items-center gap-2">
          <span className="orb grid size-7 place-items-center rounded-full">
            <Sparkles className="size-3.5 text-white" />
          </span>
          <span className="text-[14px] font-semibold">{t("Your live coach")}</span>
        </div>
        <button onClick={() => setVoiceOn((v) => !v)} className="grid size-8 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white" aria-label={voiceOn ? t("Mute spoken replies") : t("Speak replies")}>
          {voiceOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
        </button>
      </div>

      <div ref={scroller} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1 [scrollbar-width:thin]">
        <AnimatePresence initial={false}>
          {msgs.map((m) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn("flex flex-col gap-2", m.role === "me" ? "items-end" : "items-start")}>
              {(m.text || m.pending) && (
                <div className={cn("max-w-[92%] break-words [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5 text-[14px] leading-snug", m.role === "me" ? "bg-white text-black" : m.local ? "border border-white/10 text-white/85" : "bg-white/10 text-white")}>
                  {m.text ? <Rich text={m.text} /> : (
                    <span className="inline-flex gap-1 py-1">
                      {[0, 1, 2].map((i) => (
                        <motion.span key={i} className="size-1.5 rounded-full bg-white/60" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
                      ))}
                    </span>
                  )}
                </div>
              )}
              {m.visual && (
                <div className="w-full">
                  <VisualCard v={m.visual} color={color} />
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="shrink-0 pt-2.5">
        {msgs.filter((m) => m.role === "me").length === 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <button key={s} onClick={() => void send(s)} className="rounded-full border border-white/15 px-3 py-1.5 text-[12px] text-white/80 transition hover:border-white/30 hover:text-white">
                {s}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
          className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] p-1 pl-4 focus-within:border-white/40"
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Ask your coach, or hold the mic")} className="h-9 min-w-0 flex-1 bg-transparent text-[14px] text-white outline-none placeholder:text-white/35" />
          <VoiceButton size="sm" className="bg-white/10 text-white hover:bg-white/15" onInterim={setText} onText={(q) => void send(q, true)} />
          <button type="submit" disabled={!text.trim() || busy} className="grid size-9 place-items-center rounded-full bg-white text-black transition disabled:opacity-30" aria-label={t("Send")}>
            <ArrowUp className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

/** **bold** in the coach's replies, without a markdown library. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={i} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}
