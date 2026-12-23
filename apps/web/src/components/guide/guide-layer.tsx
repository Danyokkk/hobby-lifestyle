"use client";
import * as React from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { useT } from "@/lib/i18n-client";
import { findGuideTarget, isGuideTarget, type GuideStep } from "./bus";

type Rect = { x: number; y: number; w: number; h: number; r: number };

/**
 * Draws the assistant's orange spotlight over real buttons. Two uses:
 * - a guide: steps across pages; clicking the highlighted element moves on (or "Next");
 * - a spotlight: one element highlighted while the app fills something in by itself.
 */
export function GuideLayer() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const [steps, setSteps] = React.useState<GuideStep[]>([]);
  const [idx, setIdx] = React.useState(0);
  const [spot, setSpot] = React.useState<{ el: HTMLElement | null; name: string; text?: string } | null>(null);
  const [el, setEl] = React.useState<HTMLElement | null>(null);
  const [missing, setMissing] = React.useState(false);
  // Look for the element again: the menu it is in has just opened (or closed).
  const [again, lookAgain] = React.useReducer((n: number) => n + 1, 0);
  const [rect, setRect] = React.useState<Rect | null>(null);
  const step = steps[idx];
  const active = Boolean(step) || Boolean(spot);

  React.useEffect(() => {
    const onGuide = (e: Event) => {
      const s = (e as CustomEvent<{ steps: GuideStep[] }>).detail.steps.filter((x) => x?.target);
      setSpot(null);
      setSteps(s);
      setIdx(0);
    };
    const onSpot = (e: Event) => {
      const d = (e as CustomEvent<{ target: string | HTMLElement | null; text?: string }>).detail;
      if (!d.target) return setSpot(null);
      if (typeof d.target === "string") setSpot({ el: null, name: d.target, text: d.text });
      else {
        setSpot({ el: d.target, name: "", text: d.text });
        setEl(d.target);
      }
    };
    window.addEventListener("hobby:guide", onGuide);
    window.addEventListener("hobby:spotlight", onSpot);
    return () => {
      window.removeEventListener("hobby:guide", onGuide);
      window.removeEventListener("hobby:spotlight", onSpot);
    };
  }, []);

  // Go to the step's page, then wait for its element to appear.
  React.useEffect(() => {
    if (!step) return;
    if (step.path && !pathname.startsWith(step.path)) {
      router.push(step.path);
      return;
    }
    let tries = 0;
    let found: HTMLElement | null = null;
    const id = setInterval(() => {
      found = findGuideTarget(step.target);
      tries++;
      if (found || tries > 40) {
        clearInterval(id);
        setEl(found);
        setMissing(!found);
        found?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }, 150);
    return () => clearInterval(id);
  }, [step, pathname, router, again]);

  // Spotlight mode resolves its element by name too.
  React.useEffect(() => {
    if (!spot || spot.el) return;
    let tries = 0;
    const id = setInterval(() => {
      const f = findGuideTarget(spot.name);
      if (f || ++tries > 20) {
        clearInterval(id);
        setEl(f);
        f?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }, 100);
    return () => clearInterval(id);
  }, [spot]);

  // Follow the element as the page moves (scroll, resize, animations).
  React.useEffect(() => {
    if (!active || !el) return;
    let raf = 0;
    const tick = () => {
      if (!el.isConnected) {
        const found = step ? findGuideTarget(step.target) : spot?.name ? findGuideTarget(spot.name) : null;
        if (found && found !== el) setEl(found);
      } else {
        const b = el.getBoundingClientRect();
        const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12;
        setRect((prev) => (prev && Math.abs(prev.x - b.x) < 0.5 && Math.abs(prev.y - b.y) < 0.5 && Math.abs(prev.w - b.width) < 0.5 && Math.abs(prev.h - b.height) < 0.5 ? prev : { x: b.x, y: b.y, w: b.width, h: b.height, r }));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, el, step, spot]);

  const next = React.useCallback(() => {
    setEl(null);
    setRect(null);
    setMissing(false);
    setIdx((i) => {
      if (i + 1 >= steps.length) {
        setSteps([]);
        return 0;
      }
      return i + 1;
    });
  }, [steps.length]);

  const stop = () => {
    setSteps([]);
    setIdx(0);
    setSpot(null);
    setEl(null);
    setRect(null);
  };

  // Clicking the highlighted element is the step: move on once the app has reacted.
  React.useEffect(() => {
    if (!step || !el) return;
    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Node) || !el.contains(e.target)) return;
      if (isGuideTarget(el, step.target)) setTimeout(next, 450);
      else setTimeout(lookAgain, 250);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [step, el, next]);

  React.useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stop();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  if (typeof document === "undefined" || !active) return null;
  const text = step ? step.text : spot?.text;
  const pad = 6;
  // A guide's hint goes under the button; the autopilot's goes above, so it never hides the next choice.
  const below = rect ? (step ? rect.y + rect.h + 170 < window.innerHeight : rect.y < 110) : true;
  const bubbleLeft = rect ? Math.max(12, Math.min(window.innerWidth - 332, rect.x + rect.w / 2 - 160)) : window.innerWidth / 2 - 160;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[80]">
      <AnimatePresence>
        {rect && (
          <motion.div
            key="ring"
            className="absolute"
            initial={{ opacity: 0, scale: 1.15 }}
            animate={{ opacity: 1, scale: 1, left: rect.x - pad, top: rect.y - pad, width: rect.w + pad * 2, height: rect.h + pad * 2 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            style={{ borderRadius: rect.r + pad, boxShadow: step ? "0 0 0 9999px rgb(10 10 10 / 0.32)" : undefined }}
          >
            <motion.span
              className="absolute inset-0 rounded-[inherit] border-[2.5px] border-accent"
              animate={{ boxShadow: ["0 0 0 0 rgb(238 106 53 / 0.55)", "0 0 0 10px rgb(238 106 53 / 0)"] }}
              transition={{ duration: 1.4, repeat: Infinity }}
            />
          </motion.div>
        )}
      </AnimatePresence>
      {text && (rect || missing) && (
        <motion.div
          key={`${idx}-${text}`}
          initial={{ opacity: 0, y: below ? -6 : 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="pointer-events-auto absolute w-[320px] rounded-2xl bg-ink p-3.5 text-on-ink shadow-[var(--shadow-float)]"
          style={
            rect
              ? { left: bubbleLeft, top: below ? rect.y + rect.h + pad + 12 : undefined, bottom: below ? undefined : window.innerHeight - rect.y + pad + 12 }
              : { left: bubbleLeft, bottom: 120 }
          }
        >
          <div className="flex items-start gap-2.5">
            <span className="orb mt-0.5 grid size-6 shrink-0 place-items-center rounded-full">
              <Sparkles className="size-3 text-white" />
            </span>
            <p className="min-w-0 flex-1 text-[14px] leading-snug">{text}</p>
            {step && (
              <button onClick={stop} className="-mr-1 -mt-1 grid size-6 shrink-0 place-items-center rounded-full text-on-ink/60 hover:bg-on-ink/10 hover:text-on-ink" aria-label={t("Close")}>
                <X className="size-3.5" />
              </button>
            )}
          </div>
          {step && (
            <div className="mt-2.5 flex items-center justify-between pl-8 text-[12px] text-on-ink/60">
              <span className="tabular">
                {idx + 1} / {steps.length}
              </span>
              <button onClick={next} className="inline-flex items-center gap-1 rounded-full bg-on-ink/10 px-2.5 py-1 font-medium text-on-ink hover:bg-on-ink/15">
                {idx + 1 >= steps.length ? t("Done") : t("Next")} <ArrowRight className="size-3" />
              </button>
            </div>
          )}
        </motion.div>
      )}
    </div>,
    document.body,
  );
}
