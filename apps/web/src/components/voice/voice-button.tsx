"use client";
import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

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

function getRecognition(): Recognition | null {
  if (typeof window === "undefined") return null;
  const C = (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition })
    .SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition;
  return C ? new C() : null;
}

/**
 * Voice dictation everywhere. Uses the browser's live speech recognition (instant, words appear while
 * you talk); where it is missing, records audio and transcribes it on the server.
 */
export function useDictation(onText: (text: string, final: boolean) => void, lang?: string) {
  const [listening, setListening] = React.useState(false);
  const [level, setLevel] = React.useState(0);
  const recRef = React.useRef<Recognition | null>(null);
  const mediaRef = React.useRef<{ rec: MediaRecorder; stream: MediaStream; raf: number } | null>(null);
  const cb = React.useRef(onText);
  React.useLayoutEffect(() => {
    cb.current = onText;
  });

  const stop = React.useCallback(() => {
    recRef.current?.stop();
    if (mediaRef.current) {
      mediaRef.current.rec.stop();
      cancelAnimationFrame(mediaRef.current.raf);
    }
  }, []);

  const meter = (stream: MediaStream) => {
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 256;
    src.connect(an);
    const buf = new Uint8Array(an.frequencyBinCount);
    const tick = () => {
      an.getByteFrequencyData(buf);
      setLevel(buf.reduce((a, b) => a + b, 0) / buf.length / 128);
      if (mediaRef.current) mediaRef.current.raf = requestAnimationFrame(tick);
    };
    return { ctx, tick };
  };

  const start = React.useCallback(async () => {
    const rec = getRecognition();
    if (rec) {
      rec.lang = lang || navigator.language || "en-US";
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (e) => {
        let text = "";
        let final = false;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          text += e.results[i]![0].transcript;
          final = final || e.results[i]!.isFinal;
        }
        cb.current(text, final);
      };
      rec.onend = () => {
        setListening(false);
        setLevel(0);
      };
      rec.onerror = (e) => {
        if (e.error !== "aborted" && e.error !== "no-speech") toast.error("The microphone did not work: " + e.error);
      };
      recRef.current = rec;
      setListening(true);
      rec.start();
      // Animate the waveform from the mic level too, when the browser allows it.
      navigator.mediaDevices
        ?.getUserMedia({ audio: true })
        .then((stream) => {
          const { tick } = meter(stream);
          mediaRef.current = { rec: { stop: () => stream.getTracks().forEach((t) => t.stop()) } as unknown as MediaRecorder, stream, raf: 0 };
          tick();
          const end = rec.onend;
          rec.onend = () => {
            stream.getTracks().forEach((t) => t.stop());
            if (mediaRef.current) cancelAnimationFrame(mediaRef.current.raf);
            mediaRef.current = null;
            end?.();
          };
        })
        .catch(() => {});
      return;
    }
    // Fallback: record, then transcribe on the server.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setListening(false);
        setLevel(0);
        mediaRef.current = null;
        const form = new FormData();
        form.append("audio", new Blob(chunks, { type: mr.mimeType || "audio/webm" }), "speech.webm");
        const res = await fetch("/api/transcribe", { method: "POST", body: form });
        const json = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
        if (json.text) cb.current(json.text, true);
        else toast.error(json.error ?? "Could not understand the recording.");
      };
      const { tick } = meter(stream);
      mediaRef.current = { rec: mr, stream, raf: 0 };
      tick();
      setListening(true);
      mr.start();
    } catch {
      toast.error("Allow the microphone to talk to Hobby Lifestyle.");
    }
  }, [lang]);

  return { listening, level, start, stop, toggle: () => (listening ? stop() : void start()) };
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
  const { listening, level, toggle } = useDictation((text, final) => (final ? onText(text) : onInterim?.(text)));
  const px = size === "sm" ? 32 : size === "lg" ? 52 : 40;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={listening ? "Stop dictation" : "Dictate with your voice"}
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full transition-colors",
        listening ? "bg-accent text-white" : "bg-wash text-ink hover:bg-line",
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
      {listening ? <Square className="relative size-3.5 fill-current" /> : <Mic className={cn("relative", size === "sm" ? "size-4" : "size-[18px]")} />}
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
