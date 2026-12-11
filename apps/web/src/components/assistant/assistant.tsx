"use client";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Check, Mic, Plus, Sparkles, Square, ThumbsDown, ThumbsUp, Volume2, VolumeX, X, Zap, Loader2 } from "lucide-react";
import { updateProfileAction } from "@/app/actions";
import { useDictation } from "@/components/voice/voice-button";
import { startTour } from "@/components/tour/bus";
import { queueWizardFill, startGuide, type GuideStep, type WizardFill } from "@/components/guide/bus";
import { cn, stripEmoji } from "@/lib/utils";
import { ease } from "@/lib/motion";

type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  tools: string[];
  rating?: number;
  pending?: boolean;
  error?: boolean;
  ms?: number;
};

const SUGGESTIONS: Record<string, string[]> = {
  "/today": ["What should I focus on today?", "Move my next session to tomorrow evening", "Give me a 10-minute warm-up"],
  "/calendar": ["Show me how the calendar works", "Find me a free evening this week", "Skip Saturday's session"],
  "/goals": ["How am I doing on my goal?", "Make next week a bit harder", "What does the skill board do?"],
  "/habits": ["Suggest a tiny daily habit for my hobby", "Why do streaks matter?"],
  "/connections": ["How do I connect Google Calendar?", "How do I use this with ChatGPT or Claude?"],
  default: ["Show me around the app", "What should I practise tonight?", "How do I connect Google Calendar?"],
};

/** Minimal Markdown: **bold**, `code`, links and "- " lists. */
function Rich({ text }: { text: string }) {
  const lines = stripEmoji(text).split("\n");
  const inline = (s: string, k: number) =>
    s.split(/(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/\S+)/g).map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) return <strong key={`${k}-${i}`} className="font-semibold text-ink">{part.slice(2, -2)}</strong>;
      if (part.startsWith("`") && part.endsWith("`")) return <code key={`${k}-${i}`} className="rounded bg-wash px-1 font-mono text-[12.5px]">{part.slice(1, -1)}</code>;
      if (/^https?:\/\//.test(part)) return <a key={`${k}-${i}`} href={part} target="_blank" rel="noreferrer" className="text-accent-deep underline underline-offset-2">{part.replace(/^https?:\/\//, "").slice(0, 40)}</a>;
      return part;
    });
  return (
    <div className="space-y-1.5">
      {lines.map((l, i) =>
        /^\s*([-*•]|\d+\.)\s+/.test(l) ? (
          <div key={i} className="flex gap-2">
            <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-accent" />
            <span>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""), i)}</span>
          </div>
        ) : l.trim() ? (
          <p key={i}>{inline(l, i)}</p>
        ) : null,
      )}
    </div>
  );
}

function speak(text: string, lang?: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const clean = text.replace(/\*\*|`|#+/g, "").replace(/https?:\/\/\S+/g, "").slice(0, 600);
  const u = new SpeechSynthesisUtterance(clean);
  if (lang) u.lang = lang;
  u.rate = 1.05;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

export function Assistant({ firstName, learning, noticeSeen }: { firstName: string; learning: boolean; noticeSeen: boolean }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [msgs, setMsgs] = React.useState<Msg[]>([]);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [threadId, setThreadId] = React.useState<string | undefined>();
  const [notice, setNotice] = React.useState(!noticeSeen);
  const [voiceReplies, setVoiceReplies] = React.useState(true);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const viaVoice = React.useRef(false);

  const dictation = useDictation((t, final) => {
    setText(t);
    if (final && t.trim()) {
      viaVoice.current = true;
      void send(t.trim(), true);
    }
  });

  // The listener below is set up once per thread; it calls the latest send (current page, busy flag, voice setting).
  const sendRef = React.useRef(send);
  React.useEffect(() => {
    sendRef.current = send;
  });
  React.useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ prompt?: string; voice?: boolean }>).detail ?? {};
      setOpen(true);
      if (d.prompt) void sendRef.current(d.prompt, Boolean(d.voice));
      else setTimeout(() => inputRef.current?.focus(), 250);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("hobby:assistant", onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("hobby:assistant", onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, [threadId]);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  async function send(message: string, voice = false) {
    if (!message.trim() || busy) return;
    setText("");
    setBusy(true);
    const uid = `u${Date.now()}`;
    const aid = `a${Date.now()}`;
    setMsgs((m) => [...m, { id: uid, role: "user", content: message, tools: [] }, { id: aid, role: "assistant", content: "", tools: [], pending: true }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let full = "";
    let refresh = false;
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, threadId, page: pathname, voice }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) throw new Error("The assistant is not available.");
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
          const ev = JSON.parse(line) as { type: string; id?: string; text?: string; label?: string; effect?: { kind: string; href?: string; name?: string; steps?: GuideStep[]; fill?: WizardFill }; messageId?: string; latencyMs?: number; message?: string };
          if (ev.type === "thread" && ev.id) setThreadId(ev.id);
          if (ev.type === "delta" && ev.text) {
            full += ev.text;
            setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, content: full } : x)));
          }
          if (ev.type === "tool" && ev.label) setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, tools: [...x.tools, ev.label!] } : x)));
          if (ev.type === "effect" && ev.effect) {
            if (ev.effect.kind === "refresh") refresh = true;
            if (ev.effect.kind === "navigate" && ev.effect.href) router.push(ev.effect.href);
            if (ev.effect.kind === "guide" && ev.effect.steps?.length) {
              const steps = ev.effect.steps;
              // Tuck the panel away so it never covers what the person has to click.
              setTimeout(() => {
                setOpen(false);
                startGuide(steps);
              }, 700);
            }
            if (ev.effect.kind === "wizard" && ev.effect.fill) {
              const fill = ev.effect.fill;
              setTimeout(() => {
                setOpen(false);
                queueWizardFill(fill);
                if (window.location.pathname !== "/new") router.push("/new");
              }, 700);
            }
            if (ev.effect.kind === "tour" && ev.effect.name) {
              const name = ev.effect.name;
              setTimeout(() => {
                setOpen(false);
                startTour(name);
              }, 900);
            }
          }
          if (ev.type === "error") setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, error: true, content: x.content || (ev.message ?? "Something went wrong.") } : x)));
          if (ev.type === "done" && ev.messageId) setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, id: ev.messageId!, pending: false, ms: ev.latencyMs } : x)));
        }
      }
      if (refresh) router.refresh();
      if ((voice || viaVoice.current) && voiceReplies && full) speak(full);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, pending: false, error: true, content: "I could not reach the server. Try again." } : x)));
    } finally {
      viaVoice.current = false;
      setBusy(false);
      setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, pending: false } : x)));
    }
  }

  const rate = async (id: string, rating: number) => {
    setMsgs((m) => m.map((x) => (x.id === id ? { ...x, rating } : x)));
    await fetch("/api/assistant/rate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messageId: id, rating }) });
  };

  const suggestions = SUGGESTIONS[Object.keys(SUGGESTIONS).find((k) => pathname.startsWith(k)) ?? "default"] ?? SUGGESTIONS.default!;

  return (
    <>
      {/* Orb */}
      <AnimatePresence>
        {!open && (
          <motion.button
            data-tour="assistant"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => setOpen(true)}
            className="fixed bottom-6 right-6 z-50 hidden lg:block"
            aria-label={t("Open the Hobby Lifestyle Assistant")}
          >
            <motion.span className="absolute inset-0 rounded-full bg-accent/40" animate={{ scale: [1, 1.5], opacity: [0.5, 0] }} transition={{ duration: 2.4, repeat: Infinity }} />
            <motion.span className="orb relative grid size-14 place-items-center rounded-full" animate={{ rotate: [0, 6, -6, 0] }} transition={{ duration: 5, repeat: Infinity }}>
              <Sparkles className="size-6 text-white" />
            </motion.span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.94, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 24, scale: 0.96, filter: "blur(6px)" }}
            transition={{ duration: 0.32, ease }}
            style={{ originX: 1, originY: 1 }}
            className="fixed inset-x-2 bottom-2 top-16 z-[55] flex flex-col overflow-hidden rounded-[26px] border border-line bg-surface shadow-[var(--shadow-float)] sm:inset-x-auto sm:right-5 sm:top-auto sm:h-[min(680px,calc(100dvh-40px))] sm:w-[420px] lg:bottom-5"
            role="dialog"
            aria-label={t("Hobby Lifestyle Assistant")}
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <motion.span className="orb grid size-9 place-items-center rounded-full" animate={busy ? { rotate: 360 } : { rotate: 0 }} transition={busy ? { duration: 2, repeat: Infinity, ease: "linear" } : {}}>
                <Sparkles className="size-4 text-white" />
              </motion.span>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold text-ink">{t("Hobby Lifestyle Assistant")}</div>
                <div className="flex items-center gap-1 text-[12px] text-muted">
                  <span className="size-1.5 rounded-full bg-green" /> {busy ? t("Thinking…") : t("Coach and guide · ⌘J")}
                </div>
              </div>
              <button onClick={() => setVoiceReplies((v) => !v)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink" aria-label={voiceReplies ? "Mute spoken replies" : "Speak replies"} title={voiceReplies ? "Replies to voice questions are read aloud" : "Spoken replies off"}>
                {voiceReplies ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              </button>
              <button onClick={() => { setMsgs([]); setThreadId(undefined); }} className="grid size-8 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink" aria-label={t("New chat")}>
                <Plus className="size-4" />
              </button>
              <button onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink" aria-label={t("Close")}>
                <X className="size-4" />
              </button>
            </div>

            {notice && (
              <div className="border-b border-line bg-accent-wash/60 px-4 py-3 text-[13px] text-body">
                {learning
                  ? t("Chats help the assistant get better for everyone: they are kept and reviewed by the Hobby Lifestyle team. You can switch this off any time in Settings → Privacy.")
                  : t("Your chats are not used for learning (you switched it off in Settings).")}
                <button className="ml-2 font-semibold text-accent-deep" onClick={() => { setNotice(false); void updateProfileAction({ learningNoticeSeen: true }); }}>
                  {t("Got it")}</button>
              </div>
            )}

            <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {!msgs.length && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="pt-4">
                  <div className="text-[24px] font-semibold leading-tight tracking-[-0.03em] text-ink">{t("Hi")}{" "}{firstName}!</div>
                  <p className="mt-1 text-[14px] text-muted">{t("Ask me anything about your hobby, or tell me what to change. I can move sessions, add habits, start lessons and show you around. Press the mic and just talk.")}</p>
                  <div className="mt-5 space-y-2">
                    {suggestions.map((s, i) => (
                      <motion.button key={s} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05 }} onClick={() => send(t(s))} className="flex w-full items-center gap-2 rounded-2xl border border-line px-3.5 py-2.5 text-left text-[14px] text-body transition hover:border-line-strong hover:bg-surface-2 hover:text-ink">
                        <Zap className="size-3.5 shrink-0 text-accent" /> {t(s)}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}
              {msgs.map((m) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                  {m.role === "user" ? (
                    <div className="max-w-[85%] rounded-[20px] rounded-br-md bg-ink px-4 py-2.5 text-[14px] text-on-ink">{m.content}</div>
                  ) : (
                    <div className="max-w-[92%] text-[14px] leading-relaxed text-body">
                      {m.tools.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {m.tools.map((t, i) => (
                            <motion.span key={i} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="inline-flex items-center gap-1 rounded-full bg-accent-wash px-2.5 py-1 text-[12px] font-medium text-accent-deep">
                              <Check className="size-3" /> {t}
                            </motion.span>
                          ))}
                        </div>
                      )}
                      {m.content ? <Rich text={m.content} /> : m.pending ? <Dots /> : null}
                      {!m.pending && !m.error && m.content && (
                        <div className="mt-2 flex items-center gap-1 text-faint">
                          <button onClick={() => rate(m.id, m.rating === 1 ? 0 : 1)} className={cn("grid size-7 place-items-center rounded-full hover:bg-wash", m.rating === 1 && "text-green")} aria-label={t("Helpful")}>
                            <ThumbsUp className="size-3.5" />
                          </button>
                          <button onClick={() => rate(m.id, m.rating === -1 ? 0 : -1)} className={cn("grid size-7 place-items-center rounded-full hover:bg-wash", m.rating === -1 && "text-red")} aria-label={t("Not helpful")}>
                            <ThumbsDown className="size-3.5" />
                          </button>
                          <button onClick={() => speak(m.content)} className="grid size-7 place-items-center rounded-full hover:bg-wash" aria-label={t("Read aloud")}>
                            <Volume2 className="size-3.5" />
                          </button>
                          {m.ms !== undefined && <span className="ml-1 text-[11px]">{(m.ms / 1000).toFixed(1)} s</span>}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send(text);
              }}
              className="border-t border-line p-3"
            >
              <div className={cn("flex items-end gap-2 rounded-[22px] border bg-surface-2 p-1.5 transition", dictation.listening ? "border-accent shadow-[0_0_0_4px_var(--accent-wash)]" : "border-line-strong focus-within:border-ink")}>
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send(text);
                    }
                  }}
                  placeholder={dictation.listening ? t("Listening…") : dictation.busy ? t("Writing it down…") : t("Ask or tell me what to do…")}
                  className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-3 py-2 text-[14px] text-ink outline-none placeholder:text-faint"
                />
                <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={dictation.toggle} className={cn("relative grid size-9 shrink-0 place-items-center rounded-full transition", dictation.listening ? "bg-accent text-white" : "text-muted hover:bg-wash hover:text-ink")} aria-label={dictation.listening ? t("Stop") : t("Talk")} aria-busy={dictation.busy}>
                  {dictation.listening && <motion.span className="absolute inset-0 rounded-full bg-accent/40" animate={{ scale: [1, 1.4 + dictation.level], opacity: [0.6, 0] }} transition={{ duration: 0.9, repeat: Infinity }} />}
                  {dictation.listening ? <Square className="relative size-3.5 fill-current" /> : dictation.busy ? <Loader2 className="relative size-[18px] animate-spin" /> : <Mic className="relative size-[18px]" />}
                </motion.button>
                {busy ? (
                  <button type="button" onClick={() => abortRef.current?.abort()} className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-on-ink" aria-label={t("Stop")}>
                    <Square className="size-3.5 fill-current" />
                  </button>
                ) : (
                  <button type="submit" disabled={!text.trim()} className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-on-ink transition disabled:opacity-30" aria-label={t("Send")}>
                    <ArrowUp className="size-[18px]" />
                  </button>
                )}
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function Dots() {
  return (
    <span className="inline-flex gap-1 py-2">
      {[0, 1, 2].map((i) => (
        <motion.span key={i} className="size-1.5 rounded-full bg-faint" animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
      ))}
    </span>
  );
}
