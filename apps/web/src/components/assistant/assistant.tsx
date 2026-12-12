"use client";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, AudioLines, Check, Clock, Keyboard, Mic, Plus, Settings2, Sparkles, Square, ThumbsDown, ThumbsUp, Volume2, VolumeX, X, Zap, Loader2 } from "lucide-react";
import { updateProfileAction } from "@/app/actions";
import { listenForBargeIn, useDictation, voiceSupport, type BargeIn, type SttProvider } from "@/components/voice/voice-button";
import { isGoodbye } from "@/lib/talk";
import { useLang } from "@/lib/i18n-client";
import { detectLang, speechLang } from "@/lib/i18n";
import { isShownLink, type CoachEffect } from "@/lib/coach";
import { cn, stripEmoji } from "@/lib/utils";
import { runEffect } from "./effects";
import { toast } from "sonner";
import { collectScreen } from "./screen";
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
  /** Tappable answers to the coach's question. */
  choices?: string[];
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
      // Only known video sites and this app become links; anything else stays plain text.
      if (/^https?:\/\//.test(part)) return isShownLink(part) ? <a key={`${k}-${i}`} href={part} target="_blank" rel="noreferrer" className="text-accent-deep underline underline-offset-2">{part.replace(/^https?:\/\//, "").slice(0, 40)}</a> : part;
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

/** Text to speech: the browser's own voices (a server voice could plug in here later). */
function speak(text: string, lang?: string, onEnd?: () => void, onProgress?: (saidSoFar: string) => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return onEnd?.();
  const clean = stripEmoji(text).replace(/\*\*|`|#+/g, "").replace(/https?:\/\/\S+/g, "").slice(0, 600);
  const u = new SpeechSynthesisUtterance(clean);
  if (lang) u.lang = lang;
  u.rate = 1.05;
  // How far it got, for an interruption: the coach then knows what they heard before they cut in.
  u.onboundary = (e) => onProgress?.(clean.slice(0, e.charIndex));
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    onEnd?.();
  };
  u.onend = end;
  u.onerror = end;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

type VoicePrefs = { replies: boolean; handsFree: boolean; hold: boolean; interrupt: boolean; lang: "auto" | "en" | "ru" | "el"; input: SttProvider };
const DEFAULT_VOICE: VoicePrefs = { replies: true, handsFree: false, hold: false, interrupt: true, lang: "auto", input: "auto" };
/**
 * iPhone and iPad: listening while speaking switches the phone's audio to call mode (quieter, sometimes the
 * earpiece), so talking over the coach starts off there and can be switched on in Voice settings.
 */
function appleTouch(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function loadVoice(): VoicePrefs {
  const base = { ...DEFAULT_VOICE, interrupt: !appleTouch() };
  try {
    return { ...base, ...(JSON.parse(localStorage.getItem("hl.voice") ?? "{}") as Partial<VoicePrefs>) };
  } catch {
    return base;
  }
}
type Notice = { kind: "busy" | "limit" | "offline"; until: number };
/** The conversation they are in, so it opens again after a reload ("new" after New chat). */
const THREAD_KEY = "hl.coach.thread";
type SavedMsg = { id: string; role: "user" | "assistant"; content: string; rating: number; tools: string[] };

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
  const appLang = useLang();
  // Read on the client only: the panel (the only place these show) never renders on the server.
  const [voice, setVoiceState] = React.useState<VoicePrefs>(() => (typeof window === "undefined" ? DEFAULT_VOICE : loadVoice()));
  const [settings, setSettings] = React.useState(false);
  const [busyNotice, setBusyNotice] = React.useState<Notice | null>(null);
  const [, tickNotice] = React.useReducer((n: number) => n + 1, 0);
  const [canTalk] = React.useState(() => typeof window === "undefined" || voiceSupport().any);
  const setVoice = (patch: Partial<VoicePrefs>) =>
    setVoiceState((v) => {
      const next = { ...v, ...patch };
      localStorage.setItem("hl.voice", JSON.stringify(next));
      return next;
    });
  // Auto: listen in the language they last wrote or spoke in (English or Russian), whatever the app's language.
  const [lastLang, setLastLang] = React.useState<"en" | "ru" | "el" | null>(null);
  const voiceLang = voice.lang === "auto" ? (lastLang ?? appLang) : voice.lang;
  const openRef = React.useRef(false);
  React.useEffect(() => {
    openRef.current = open;
  }, [open]);
  // Chats are saved on the server as they happen: the panel opens where they left it, on any page or device.
  React.useEffect(() => {
    const id = setTimeout(async () => {
      const saved = localStorage.getItem(THREAD_KEY);
      if (saved === "new") return;
      try {
        const r = await fetch(`/api/assistant?scope=app${saved ? `&thread=${encodeURIComponent(saved)}` : ""}`);
        if (!r.ok) return;
        const j = (await r.json()) as { threadId: string | null; messages: SavedMsg[] };
        if (!j.threadId || !j.messages.length) return;
        setMsgs((m) => (m.length ? m : j.messages.map((x) => ({ id: x.id, role: x.role, content: x.content, tools: x.tools, rating: x.rating || undefined }))));
        setThreadId((t) => t ?? j.threadId ?? undefined);
      } catch {
        /* offline: start a new chat */
      }
    }, 900);
    return () => clearTimeout(id);
  }, []);
  // The busy notice counts down, then goes away by itself.
  React.useEffect(() => {
    if (!busyNotice) return;
    const id = setInterval(() => (Date.now() >= busyNotice.until ? setBusyNotice(null) : tickNotice()), 1000);
    return () => clearInterval(id);
  }, [busyNotice]);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const viaVoice = React.useRef(false);
  // On a phone the panel steps aside when the screen is the answer; the written reply then shows as a toast.
  const steppedAside = React.useRef(false);
  // Pages outside the app (a lesson) unmount the coach: there the page is the answer, and "Open chat" could not work.
  const mounted = React.useRef(false);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const dictation = useDictation(
    (t, final) => {
      setText(t);
      if (final && t.trim()) {
        viaVoice.current = true;
        void send(t.trim(), true);
      }
    },
    { lang: voiceLang, provider: voice.input, detect: voice.lang === "auto" },
  );
  const holding = React.useRef(false);

  // Talk mode: a spoken conversation. It listens, answers out loud, then listens again, until you end it.
  const [talk, setTalk] = React.useState(false);
  const talkRef = React.useRef(false);
  const [speaking, setSpeaking] = React.useState(false);
  // Talking over the coach stops it and it listens, like on a call. The next message says they cut in
  // (and what they had heard), so the coach answers the new question without repeating itself.
  const interrupted = React.useRef<{ heard: string } | null>(null);
  const bargeIn = React.useRef<BargeIn | null>(null);
  const cutIn = React.useRef<(() => void) | null>(null);
  // Listening to what they say after cutting in (the barge-in recognition keeps going, nothing is lost).
  const [catching, setCatching] = React.useState(false);
  const say = (words: string, lang: string, onEnd: () => void) => {
    setSpeaking(true);
    let heard = "";
    let finished = false;
    // The reply ended by itself, or they tapped the circle.
    const ended = async (cut: boolean) => {
      if (finished) return;
      finished = true;
      cutIn.current = null;
      const listening = bargeIn.current;
      bargeIn.current = null;
      if (cut) {
        interrupted.current = { heard };
        speechSynthesis.cancel();
      }
      setSpeaking(false);
      // One recognition at a time: the next listen starts only once this one has let go of the microphone.
      await listening?.stop();
      if (!cut) return onEnd();
      if (talkRef.current && openRef.current) void dictation.start();
    };
    cutIn.current = () => void ended(true);
    speak(
      words,
      lang,
      () => void ended(false),
      (soFar) => {
        heard = soFar;
      },
    );
    if (!talkRef.current || !loadVoice().interrupt) return;
    bargeIn.current = listenForBargeIn({
      spoken: words,
      lang,
      onBargeIn: () => {
        if (finished) return;
        finished = true;
        cutIn.current = null;
        interrupted.current = { heard };
        speechSynthesis.cancel();
        setSpeaking(false);
        setCatching(true);
        setText("");
      },
      onHeard: (said) => setText(said),
      onDone: (said) => {
        bargeIn.current = null;
        setCatching(false);
        if (!talkRef.current || !openRef.current) return;
        if (said) {
          setText(said);
          viaVoice.current = true;
          void sendRef.current(said, true);
        } else void dictation.start();
      },
    });
  };
  const startTalk = () => {
    // iOS lets a page speak only after a tap: a silent utterance inside this tap unlocks the voice for the replies.
    try {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      speechSynthesis.speak(u);
    } catch {
      /* no speech synthesis: replies are shown, not spoken */
    }
    talkRef.current = true;
    setTalk(true);
    setOpen(true);
    void dictation.start();
  };
  const endTalk = () => {
    if (!talkRef.current) return;
    talkRef.current = false;
    setTalk(false);
    void bargeIn.current?.stop();
    bargeIn.current = null;
    cutIn.current = null;
    setCatching(false);
    dictation.stop();
    if (typeof window !== "undefined" && "speechSynthesis" in window) speechSynthesis.cancel();
    setSpeaking(false);
  };
  const closePanel = () => {
    endTalk();
    setOpen(false);
  };
  /** The big circle: interrupt the reply, stop listening (and send), or start listening. */
  const tapTalk = () => {
    if (catching) return bargeIn.current?.finish(); // they cut in and are done: send what was heard
    if (speaking) return cutIn.current ? cutIn.current() : speechSynthesis.cancel(); // then it listens
    if (dictation.listening) return dictation.stop();
    if (!busy && !dictation.busy) void dictation.start();
  };
  const talkPhase: "listening" | "thinking" | "speaking" | "idle" = speaking ? "speaking" : dictation.listening || catching ? "listening" : busy || dictation.busy ? "thinking" : "idle";
  const startTalkRef = React.useRef(startTalk);
  const closeRef = React.useRef(closePanel);
  React.useEffect(() => {
    startTalkRef.current = startTalk;
    closeRef.current = closePanel;
  });

  // The listener below is set up once per thread; it calls the latest send (current page, busy flag, voice setting).
  const sendRef = React.useRef(send);
  React.useEffect(() => {
    sendRef.current = send;
  });
  React.useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ prompt?: string; voice?: boolean; talk?: boolean }>).detail ?? {};
      if (d.talk) return startTalkRef.current();
      setOpen(true);
      if (d.prompt) void sendRef.current(d.prompt, Boolean(d.voice));
      else setTimeout(() => inputRef.current?.focus(), 250);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        if (openRef.current) closeRef.current();
        else setOpen(true);
      }
      if (e.key === "Escape") closeRef.current();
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
    const said = detectLang(message);
    if (said) setLastLang(said);
    // In a voice conversation a goodbye ends it after the coach says goodbye back; the chat itself is kept.
    const goodbye = talkRef.current && isGoodbye(message);
    const cut = interrupted.current;
    interrupted.current = null;
    setText("");
    setBusy(true);
    const uid = `u${Date.now()}`;
    const aid = `a${Date.now()}`;
    setMsgs((m) => [...m, { id: uid, role: "user", content: message, tools: [] }, { id: aid, role: "assistant", content: "", tools: [], pending: true }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let full = "";
    let refresh = false;
    steppedAside.current = false;
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: message.slice(0, 1500), threadId, page: pathname, voice, screen: collectScreen(), ...(cut ? { interrupted: cut.heard.slice(-400) } : {}), ...(goodbye ? { goodbye: true } : {}) }),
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
          const ev = JSON.parse(line) as { type: string; id?: string; name?: string; text?: string; label?: string; effect?: CoachEffect; kind?: Notice["kind"]; retryAfter?: number; messageId?: string; latencyMs?: number; message?: string };
          if (ev.type === "thread" && ev.id) {
            setThreadId(ev.id);
            localStorage.setItem(THREAD_KEY, ev.id);
          }
          if (ev.type === "delta" && ev.text) {
            full += ev.text;
            setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, content: full } : x)));
          }
          if (ev.type === "tool" && ev.label && ev.name !== "ask_choice") setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, tools: [...x.tools, ev.label!] } : x)));
          if (ev.type === "effect" && ev.effect?.kind === "choices") {
            const options = ev.effect.options;
            setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, choices: options } : x)));
          } else if (ev.type === "effect" && ev.effect) {
            // The coach acts on the real screen; on a phone the panel steps aside so the person sees it.
            // Guided tours and the goal wizard are the whole answer; for the rest the reply follows as a toast.
            const kind = ev.effect.kind;
            const close = () => {
              if (talkRef.current) return;
              if (kind !== "guide" && kind !== "tour" && kind !== "wizard") steppedAside.current = true;
              setOpen(false);
            };
            if (runEffect(ev.effect, { push: router.push, close, narrow: window.innerWidth < 640 })) refresh = true;
          }
          if (ev.type === "notice" && ev.kind) setBusyNotice({ kind: ev.kind, until: Date.now() + Math.min(3600, ev.retryAfter ?? 30) * 1000 });
          if (ev.type === "error") setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, error: true, content: x.content || (ev.message ?? "Something went wrong.") } : x)));
          if (ev.type === "done" && ev.messageId) setMsgs((m) => m.map((x) => (x.id === aid ? { ...x, id: ev.messageId!, pending: false, ms: ev.latencyMs } : x)));
        }
      }
      if (refresh) router.refresh();
      if (full.trim()) {
        const reply = full.replace(/[*_#`>]+/g, "").replace(/\s+/g, " ").trim();
        // The panel may step aside a moment after the answer (see effects.ts), so look a little later.
        setTimeout(() => {
          if (!steppedAside.current || openRef.current || !mounted.current) return;
          toast(t("Your coach"), {
            description: reply.length > 240 ? `${reply.slice(0, 239).trimEnd()}…` : reply,
            duration: 10_000,
            action: { label: t("Open chat"), onClick: () => setOpen(true) },
          });
        }, 900);
      }
      const spoken = voice || viaVoice.current;
      // Hands-free and Talk mode: after the reply (read aloud or not) it listens again, while the panel is open.
      const listenAgain = () => {
        if (goodbye) return endTalk();
        if (spoken && voice && openRef.current && (loadVoice().handsFree || talkRef.current)) setTimeout(() => void dictation.start(), 300);
      };
      // Spoken in the reply's own language: a Russian answer is read in Russian even in an English app.
      if (spoken && (loadVoice().replies || talkRef.current) && full) say(full, speechLang(detectLang(full) ?? voiceLang), listenAgain);
      else listenAgain();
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
            aria-label={t("Open the Hobby Lifestyle Coach")}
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
            className={cn(
              "fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-[55] flex flex-col overflow-hidden rounded-[26px] border border-line bg-surface shadow-[var(--shadow-float)] sm:inset-x-auto sm:right-5 sm:w-[420px] lg:bottom-5",
              // Talking: a compact bar, so what the coach points at on screen stays visible.
              talk ? (notice ? "h-[min(500px,80dvh)]" : "h-[min(390px,72dvh)]") : "top-16 sm:top-auto sm:h-[min(680px,calc(100dvh-40px))]",
            )}
            role="dialog"
            aria-label={t("Hobby Lifestyle Coach")}
            data-coach-panel
          >
            <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-3 sm:gap-3 sm:px-4">
              <motion.span className="orb grid size-9 place-items-center rounded-full" animate={busy ? { rotate: 360 } : { rotate: 0 }} transition={busy ? { duration: 2, repeat: Infinity, ease: "linear" } : {}}>
                <Sparkles className="size-4 text-white" />
              </motion.span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold text-ink">{t("Your coach")}</div>
                <div className="flex min-w-0 items-center gap-1 truncate whitespace-nowrap text-[12px] text-muted">
                  <span className={cn("size-1.5 rounded-full", busyNotice ? "bg-accent" : "bg-green")} /> {talk ? t("Voice conversation") : busy ? t("Thinking…") : voice.handsFree ? t("Hands-free is on") : (
                    <>
                      {t("Chat or talk")}
                      {/* The shortcut only where there is a keyboard, in that keyboard's words. */}
                      <span className="hidden [@media(pointer:fine)]:inline" suppressHydrationWarning>
                        {" · "}
                        {typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘J" : "Ctrl+J"}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="-mr-1 flex shrink-0 items-center">
              <button onClick={() => setVoice({ replies: !voice.replies })} className="grid size-8 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink" aria-label={voice.replies ? t("Mute spoken replies") : t("Speak replies")} aria-pressed={voice.replies}>
                {voice.replies ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              </button>
              <button onClick={() => setSettings((v) => !v)} className={cn("grid size-8 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink", settings && "bg-wash text-ink")} aria-label={t("Voice settings")} aria-expanded={settings}>
                <Settings2 className="size-4" />
              </button>
              <button onClick={() => { setMsgs([]); setThreadId(undefined); localStorage.setItem(THREAD_KEY, "new"); }} className="grid size-8 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink" aria-label={t("New chat")}>
                <Plus className="size-4" />
              </button>
              <button onClick={closePanel} className="grid size-8 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink" aria-label={t("Close")}>
                <X className="size-4" />
              </button>
              </div>
            </div>

            {settings && (
              <div className="space-y-2.5 border-b border-line bg-surface-2 px-4 py-3 text-[13px]">
                <Toggle label={t("Hands-free: listen again after each reply")} on={voice.handsFree} set={(v) => setVoice({ handsFree: v })} />
                <Toggle label={t("Hold the mic to talk")} on={voice.hold} set={(v) => setVoice({ hold: v })} />
                <Toggle label={t("Interrupt the coach by talking over it")} on={voice.interrupt} set={(v) => setVoice({ interrupt: v })} />
                <Choice label={t("Voice language")} value={voice.lang} set={(v) => setVoice({ lang: v as VoicePrefs["lang"] })} options={[["auto", t("Same as the app")], ["en", "English"], ["ru", "Русский"], ["el", "Ελληνικά"]]} />
                <Choice label={t("Speech to text")} value={voice.input} set={(v) => setVoice({ input: v as SttProvider })} options={[["auto", t("Automatic")], ["browser", t("In the browser")], ["server", t("On our server")]]} />
                {!canTalk && <p className="text-muted">{t("Voice is not supported in this browser. Type instead.")}</p>}
              </div>
            )}

            {busyNotice && (
              <div role="status" className="flex items-start gap-2 border-b border-line bg-wash px-4 py-2.5 text-[13px] text-body">
                <Clock className="mt-0.5 size-3.5 shrink-0 text-muted" />
                <span>
                  {busyNotice.kind === "offline"
                    ? t("The AI coach is not set up here yet, so quick actions answered.")
                    : busyNotice.kind === "limit"
                      ? t("You have sent a lot of messages, so quick actions answered. Full answers are back in {time}.", { time: waitLabel(busyNotice.until) })
                      : t("The free AI is busy, so quick actions answered. Full answers are back in {time}.", { time: waitLabel(busyNotice.until) })}
                </span>
              </div>
            )}

            {notice && (
              <div className="border-b border-line bg-accent-wash/60 px-4 py-3 text-[13px] text-body">
                {learning
                  ? t("Chats help the assistant get better for everyone: they are kept and reviewed by the Hobby Lifestyle team. You can switch this off any time in Settings → Privacy.")
                  : t("Your chats are not used for learning (you switched it off in Settings).")}
                <button className="tap ml-2 inline-block px-1 font-semibold text-accent-deep" onClick={() => { setNotice(false); updateProfileAction({ learningNoticeSeen: true }).catch(() => {}); }}>
                  {t("Got it")}</button>
              </div>
            )}

            {talk ? (
              <TalkStage
                phase={talkPhase}
                level={dictation.level}
                heard={text}
                reply={[...msgs].reverse().find((m) => m.role === "assistant")}
                onTap={tapTalk}
                onType={() => {
                  endTalk();
                  setTimeout(() => inputRef.current?.focus(), 50);
                }}
                onEnd={closePanel}
              />
            ) : (
            <>
            <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {!msgs.length && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="pt-4">
                  <div className="text-[24px] font-semibold leading-tight tracking-[-0.03em] text-ink">{t("Hi")}{" "}{firstName}!</div>
                  <p className="mt-1 text-[14px] text-muted">{t("Ask me anything about your hobby, or tell me what to change. I can move sessions, add habits, start lessons and show you around.")}</p>
                  {canTalk && (
                    <button onClick={startTalk} data-ai-id="coach-talk" className="mt-4 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-[14px] font-semibold text-on-ink transition hover:opacity-90">
                      <AudioLines className="size-4" /> {t("Talk with your coach")}
                    </button>
                  )}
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
                      {m.choices && !m.pending && !busy && m.id === msgs.at(-1)?.id && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label={t("Choose an answer")} data-ai-id="coach-choices">
                          {m.choices.map((c) => (
                            <button key={c} onClick={() => void send(c)} className="rounded-full border border-accent-line bg-accent-wash px-3.5 py-2 text-[13px] font-medium text-accent-deep transition hover:border-accent hover:bg-accent hover:text-white">
                              {c}
                            </button>
                          ))}
                        </div>
                      )}
                      {!m.pending && !m.error && m.content && (
                        <div className="mt-2 flex items-center gap-1 text-faint">
                          <button onClick={() => rate(m.id, m.rating === 1 ? 0 : 1)} className={cn("grid size-7 place-items-center rounded-full hover:bg-wash", m.rating === 1 && "text-green")} aria-label={t("Helpful")}>
                            <ThumbsUp className="size-3.5" />
                          </button>
                          <button onClick={() => rate(m.id, m.rating === -1 ? 0 : -1)} className={cn("grid size-7 place-items-center rounded-full hover:bg-wash", m.rating === -1 && "text-red")} aria-label={t("Not helpful")}>
                            <ThumbsDown className="size-3.5" />
                          </button>
                          <button onClick={() => speak(m.content, speechLang(detectLang(m.content)))} className="grid size-7 place-items-center rounded-full hover:bg-wash" aria-label={t("Read aloud")}>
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
                  maxLength={1500}
                  aria-label={t("Message to your coach")}
                  className="max-h-32 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-[14px] text-ink outline-none placeholder:truncate placeholder:text-faint"
                />
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  disabled={!canTalk}
                  title={canTalk ? (voice.hold ? t("Hold to dictate") : t("Dictate")) : t("Voice is not supported in this browser. Type instead.")}
                  onClick={() => !voice.hold && dictation.toggle()}
                  onPointerDown={() => {
                    if (!voice.hold || dictation.listening) return;
                    holding.current = true;
                    void dictation.start();
                  }}
                  onPointerUp={() => {
                    if (holding.current) dictation.stop();
                    holding.current = false;
                  }}
                  onPointerLeave={() => {
                    if (holding.current) dictation.stop();
                    holding.current = false;
                  }}
                  className={cn("relative grid size-9 shrink-0 place-items-center rounded-full transition", dictation.listening ? "bg-accent text-on-accent" : "text-muted hover:bg-wash hover:text-ink")} aria-label={dictation.listening ? t("Stop") : t("Dictate")} aria-busy={dictation.busy}>
                  {dictation.listening && <motion.span className="absolute inset-0 rounded-full bg-accent/40" animate={{ scale: [1, 1.4 + dictation.level], opacity: [0.6, 0] }} transition={{ duration: 0.9, repeat: Infinity }} />}
                  {dictation.listening ? <Square className="relative size-3.5 fill-current" /> : dictation.busy ? <Loader2 className="relative size-[18px] animate-spin" /> : <Mic className="relative size-[18px]" />}
                </motion.button>
                {busy ? (
                  <button type="button" onClick={() => abortRef.current?.abort()} className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-on-ink" aria-label={t("Stop")}>
                    <Square className="size-3.5 fill-current" />
                  </button>
                ) : !text.trim() && canTalk && !dictation.listening ? (
                  // Nothing typed: the round button starts a voice conversation (the mic beside it only dictates).
                  <button type="button" onClick={startTalk} className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-on-ink transition hover:opacity-90" aria-label={t("Talk with your coach")} title={t("Talk with your coach")}>
                    <AudioLines className="size-[18px]" />
                  </button>
                ) : (
                  <button type="submit" disabled={!text.trim()} className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-on-ink transition disabled:opacity-30" aria-label={t("Send")}>
                    <ArrowUp className="size-[18px]" />
                  </button>
                )}
              </div>
              {text.length > 1200 && <p className="mt-1 px-3 text-right text-[11px] text-muted">{text.length} / 1500</p>}
            </form>
            </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** Talk mode's stage: one big circle (tap to talk, stop or interrupt), what you said, and the coach's answer. */
function TalkStage({ phase, level, heard, reply, onTap, onType, onEnd }: { phase: "listening" | "thinking" | "speaking" | "idle"; level: number; heard: string; reply?: Msg; onTap: () => void; onType: () => void; onEnd: () => void }) {
  const t = useT();
  const status = { listening: t("Listening… just talk"), thinking: t("Thinking…"), speaking: t("Speaking. Talk or tap to interrupt."), idle: t("Tap the circle and talk") }[phase];
  const tapLabel = { listening: t("Stop and send"), thinking: t("Thinking…"), speaking: t("Interrupt"), idle: t("Start talking") }[phase];
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center px-5 pb-4 pt-5 text-center">
      <button onClick={onTap} disabled={phase === "thinking"} aria-label={tapLabel} data-ai-id="talk-orb" className="relative grid size-24 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface">
        {phase === "listening" && <motion.span className="absolute inset-0 rounded-full bg-accent/30" animate={{ scale: [1, 1.25 + level * 0.6], opacity: [0.7, 0] }} transition={{ duration: 1, repeat: Infinity }} />}
        {phase === "speaking" && <motion.span className="absolute inset-0 rounded-full border-2 border-accent/50" animate={{ scale: [1, 1.3], opacity: [0.8, 0] }} transition={{ duration: 1.4, repeat: Infinity }} />}
        <motion.span
          className="orb relative grid size-24 place-items-center rounded-full"
          animate={phase === "thinking" ? { rotate: 360 } : phase === "listening" ? { scale: 1 + level * 0.12 } : { scale: 1, rotate: 0 }}
          transition={phase === "thinking" ? { duration: 2, repeat: Infinity, ease: "linear" } : { duration: 0.15 }}
        >
          {phase === "listening" ? <Mic className="size-8 text-white" /> : phase === "speaking" ? <Volume2 className="size-8 text-white" /> : phase === "thinking" ? <Sparkles className="size-8 text-white" /> : <AudioLines className="size-8 text-white" />}
        </motion.span>
      </button>
      <div role="status" aria-live="polite" className="mt-4 text-[15px] font-semibold text-ink">{status}</div>
      <div className="mt-3 min-h-0 w-full flex-1 space-y-2 overflow-y-auto text-[14px] leading-relaxed">
        {heard && phase !== "speaking" && <p className="italic text-muted">“{heard}”</p>}
        {reply && (phase === "speaking" || phase === "idle" || !heard) && reply.content && (
          <div className="text-left text-body">
            {reply.tools.length > 0 && (
              <div className="mb-1.5 flex flex-wrap justify-center gap-1.5">
                {reply.tools.map((x, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-full bg-accent-wash px-2.5 py-1 text-[12px] font-medium text-accent-deep">
                    <Check className="size-3" /> {x}
                  </span>
                ))}
              </div>
            )}
            <Rich text={reply.content} />
          </div>
        )}
      </div>
      <div className="mt-3 flex w-full gap-2">
        <button onClick={onType} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-line-strong px-4 py-2.5 text-[14px] font-medium text-ink transition hover:bg-wash">
          <Keyboard className="size-4" /> {t("Type instead")}
        </button>
        <button onClick={onEnd} data-ai-id="talk-end" className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-red-bg px-4 py-2.5 text-[14px] font-semibold text-red transition hover:opacity-90">
          <X className="size-4" /> {t("End talk")}
        </button>
      </div>
    </div>
  );
}

function waitLabel(until: number) {
  const s = Math.max(1, Math.round((until - Date.now()) / 1000));
  return s < 90 ? `${s} s` : `${Math.round(s / 60)} min`;
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span className="text-body">{label}</span>
      <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", on ? "bg-ink" : "bg-line-strong")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-surface shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
      </button>
    </label>
  );
}

function Choice({ label, value, set, options }: { label: string; value: string; set: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span className="text-body">{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)} className="rounded-lg border border-line-strong bg-surface px-2 py-1 text-[13px] text-ink">
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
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
