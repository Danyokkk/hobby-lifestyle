"use client";
import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useLang, useT } from "@/lib/i18n-client";
import { isEcho, talkWords } from "@/lib/talk";

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

/** Listening language: English, Russian or Greek. */
function listenLang(lang: string): string {
  return lang === "ru" ? "ru-RU" : lang === "el" ? "el-GR" : "en-US";
}

function getRecognition(): Recognition | null {
  if (typeof window === "undefined") return null;
  const C = (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition })
    .SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition;
  return C ? new C() : null;
}

/** Recorder formats the transcription accepts, best first (Safari records mp4). */
function recorderType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
}

/** What this browser can do: live recognition (Chrome, Edge, Safari) and/or recording for the server. */
export function voiceSupport() {
  if (typeof window === "undefined") return { browser: false, record: false, any: false };
  const browser = Boolean((window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition);
  const record = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
  return { browser, record, any: browser || record };
}

/** Where speech becomes text: "browser" (live, nothing uploaded), "server" (recorded and transcribed), "auto" (both). */
export type SttProvider = "auto" | "browser" | "server";

const SILENCE_MS = 1600; // stop by itself after this much quiet once you have spoken
const MAX_MS = 60_000;

/**
 * Voice dictation everywhere. The microphone is recorded and transcribed by the AI (in the app's language),
 * so it works in every browser and on networks that block Google. Where the browser also has live speech
 * recognition, your words appear while you talk; if that fails, nothing breaks. It stops by itself when
 * you pause, or when you tap again.
 */
export function useDictation(onText: (text: string, final: boolean) => void, opts?: string | { lang?: string; provider?: SttProvider; detect?: boolean }) {
  const appLang = useLang();
  const o: { lang?: string; provider?: SttProvider; detect?: boolean } = typeof opts === "string" ? { lang: opts } : (opts ?? {});
  const lang = o.lang ?? appLang;
  // detect: the server works out whether it was English or Russian (the browser's own recogniser needs one language).
  const detect = o.detect ?? false;
  const provider: SttProvider = o.provider ?? "auto";
  const t = useT();
  const [listening, setListening] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [level, setLevel] = React.useState(0);
  const run = React.useRef<{ stop: () => void } | null>(null);
  const cb = React.useRef(onText);
  React.useLayoutEffect(() => {
    cb.current = onText;
  });

  const stop = React.useCallback(() => run.current?.stop(), []);

  /** Start listening. A barge-in hands over its open microphone, so not a word is lost to a new permission prompt. */
  const start = React.useCallback(async (handed?: unknown) => {
    const given = typeof MediaStream !== "undefined" && handed instanceof MediaStream ? handed : null;
    if (run.current) {
      given?.getTracks().forEach((tr) => tr.stop());
      return;
    }
    const support = voiceSupport();
    if (!support.any) {
      toast.error(t("Voice is not supported in this browser. Type instead."));
      return;
    }
    // Browser-only recognition: nothing is recorded or uploaded; the browser's words are the final text.
    if ((provider === "browser" && support.browser) || (!support.record && support.browser)) {
      given?.getTracks().forEach((tr) => tr.stop());
      const rec = getRecognition()!;
      rec.lang = listenLang(lang);
      rec.interimResults = true;
      rec.continuous = false;
      let text = "";
      let ended = false;
      rec.onresult = (e) => {
        text = "";
        for (let i = 0; i < e.results.length; i++) text += e.results[i]![0].transcript;
        cb.current(text, false);
      };
      rec.onerror = (e) => {
        if (e.error === "not-allowed") toast.error(t("Allow the microphone to talk to Hobby Lifestyle."));
      };
      rec.onend = () => {
        if (ended) return;
        ended = true;
        run.current = null;
        setListening(false);
        setLevel(0);
        if (text.trim()) cb.current(text.trim(), true);
      };
      run.current = { stop: () => rec.stop() };
      try {
        rec.start();
        setListening(true);
        setLevel(0.4);
      } catch {
        run.current = null;
      }
      return;
    }
    let stream: MediaStream;
    try {
      stream = given ?? (await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }));
    } catch {
      toast.error(t("Allow the microphone to talk to Hobby Lifestyle."));
      return;
    }
    const type = recorderType();
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    // Live words while you talk (Chrome, Edge, Safari). Only a preview: the AI transcript is the final text.
    let live = "";
    const rec = provider === "server" ? null : getRecognition();
    if (rec) {
      rec.lang = listenLang(lang);
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (e) => {
        let text = "";
        for (let i = 0; i < e.results.length; i++) text += e.results[i]![0].transcript;
        live = text;
        cb.current(text, false);
      };
      rec.onerror = () => {};
      rec.onend = null;
      try {
        rec.start();
      } catch {
        /* the recording still works */
      }
    }

    // Level meter for the waveform, and the pause detector.
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const began = Date.now();
    let spoke = Boolean(given);
    let quietSince = Date.now();
    let raf = 0;
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      const rms = Math.sqrt(sum / buf.length);
      setLevel(Math.min(1, rms * 6));
      const now = Date.now();
      if (rms > 0.04) {
        spoke = true;
        quietSince = now;
      }
      if ((spoke && now - quietSince > SILENCE_MS) || now - began > MAX_MS) return finish();
      raf = requestAnimationFrame(tick);
    };

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      try {
        rec?.stop();
      } catch {
        /* already stopped */
      }
      if (mr.state !== "inactive") mr.stop();
    };
    mr.onstop = async () => {
      stream.getTracks().forEach((tr) => tr.stop());
      void ctx.close();
      run.current = null;
      setListening(false);
      setLevel(0);
      const blob = new Blob(chunks, { type: mr.mimeType || type || "audio/webm" });
      if (blob.size < 1200) {
        if (live.trim()) cb.current(live.trim(), true);
        return;
      }
      setBusy(true);
      try {
        const form = new FormData();
        form.append("audio", blob, `speech.${blob.type.includes("mp4") ? "mp4" : blob.type.includes("ogg") ? "ogg" : "webm"}`);
        form.append("lang", detect ? "auto" : lang);
        const res = await fetch("/api/transcribe", { method: "POST", body: form });
        const json = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
        const text = (json.text ?? "").trim() || live.trim();
        if (text) cb.current(text, true);
        else toast.error(json.error ?? t("Could not understand the recording."));
      } catch {
        if (live.trim()) cb.current(live.trim(), true);
        else toast.error(t("Could not understand the recording."));
      } finally {
        setBusy(false);
      }
    };

    run.current = { stop: finish };
    mr.start(250);
    setListening(true);
    tick();
  }, [lang, t, provider, detect]);

  React.useEffect(() => () => run.current?.stop(), []);

  return { listening, busy, level, start, stop, toggle: () => (listening ? stop() : busy ? undefined : void start()) };
}

/**
 * While the coach reads a reply aloud in a voice conversation: listens for the person talking over it, like on
 * a phone call. The microphone runs with echo cancellation; the coach's own voice sets the bar in the first
 * moments, and only a voice clearly above it, held for a moment, counts. Where the browser has live
 * recognition, words that are the reply's own (an echo from the speakers) never count, and real words that
 * are not in the reply confirm it at once. Calls onBargeIn once with the open microphone, then stops.
 * Returns a function that stops listening.
 */
export function listenForBargeIn(opts: { spoken: string; lang: string; onBargeIn: (stream: MediaStream | null) => void }): () => void {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) return () => {};
  let stopped = false;
  let fired = false;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let timer = 0;
  let rec: Recognition | null = null;
  const cleanup = (keepStream: boolean) => {
    stopped = true;
    window.clearInterval(timer);
    try {
      rec?.stop();
    } catch {
      /* already stopped */
    }
    rec = null;
    void ctx?.close().catch(() => {});
    if (!keepStream) stream?.getTracks().forEach((tr) => tr.stop());
  };
  const fire = () => {
    if (fired || stopped) return;
    fired = true;
    const s = stream;
    cleanup(true);
    opts.onBargeIn(s);
  };

  void (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      return; // no microphone: tapping the circle still interrupts
    }
    if (stopped) return stream.getTracks().forEach((tr) => tr.stop());
    ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const began = Date.now();
    const calibration: number[] = [];
    let bar = 0.05;
    let echoy = false; // the speakers are loud enough to be heard as words: only real words count then
    const recent: boolean[] = [];
    timer = window.setInterval(() => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      const rms = Math.sqrt(sum / buf.length);
      if (Date.now() - began < 700) {
        calibration.push(rms);
        return;
      }
      if (calibration.length) {
        const sorted = [...calibration].sort((a, b) => a - b);
        const p85 = sorted[Math.floor(sorted.length * 0.85)] ?? 0;
        bar = Math.min(0.3, Math.max(0.05, p85 * 2.5));
        calibration.length = 0;
      }
      recent.push(rms > bar);
      if (recent.length > 8) recent.shift();
      // About 300 ms of voice in the last 400 ms.
      if (!echoy && recent.filter(Boolean).length >= 6) fire();
    }, 50);

    rec = getRecognition();
    if (rec) {
      rec.lang = listenLang(opts.lang);
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (e) => {
        let heard = "";
        for (let i = e.resultIndex; i < e.results.length; i++) heard += e.results[i]![0].transcript;
        if (!heard.trim()) return;
        if (isEcho(heard, opts.spoken)) echoy = true;
        else if (talkWords(heard).length >= 2) fire();
      };
      rec.onerror = () => {};
      rec.onend = null;
      try {
        rec.start();
      } catch {
        rec = null;
      }
    }
  })();

  return () => cleanup(false);
}

/** A mic button with a live waveform ring. Calls onText with the final words. */
export function VoiceButton({
  onText,
  onInterim,
  size = "md",
  className,
}: {
  onText: (text: string) => void;
  onInterim?: (text: string) => void;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const t = useT();
  const { listening, busy, level, toggle } = useDictation((text, final) => (final ? onText(text) : onInterim?.(text)));
  const px = size === "sm" ? 32 : size === "lg" ? 52 : 40;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={listening ? t("Stop dictation") : busy ? t("Writing it down…") : t("Dictate with your voice")}
      aria-busy={busy}
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full transition-colors",
        listening ? "bg-accent text-on-accent" : "bg-wash text-ink hover:bg-line",
        className,
      )}
      style={{ width: px, height: px }}
    >
      <AnimatePresence>
        {listening && (
          <motion.span
            className="absolute inset-0 rounded-full bg-accent/40"
            initial={{ scale: 1, opacity: 0.6 }}
            animate={{ scale: 1.35 + level * 0.8, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, repeat: Infinity }}
          />
        )}
      </AnimatePresence>
      {listening ? (
        <Square className="relative size-3.5 fill-current" />
      ) : busy ? (
        <Loader2 className={cn("relative animate-spin", size === "sm" ? "size-4" : "size-[18px]")} />
      ) : (
        <Mic className={cn("relative", size === "sm" ? "size-4" : "size-[18px]")} />
      )}
    </button>
  );
}

/** Animated bars that dance with the voice level. */
export function Waveform({ level, bars = 5, className }: { level: number; bars?: number; className?: string }) {
  return (
    <span className={cn("inline-flex h-5 items-center gap-[3px]", className)}>
      {Array.from({ length: bars }).map((_, i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full bg-current"
          animate={{ height: 4 + Math.max(0.15, level) * 16 * (0.5 + Math.abs(Math.sin(i * 1.7 + level * 13))) }}
          transition={{ duration: 0.12 }}
        />
      ))}
    </span>
  );
}
