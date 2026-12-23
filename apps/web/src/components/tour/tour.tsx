"use client";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { markTourSeenAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { ease } from "@/lib/motion";

type Step = { target?: string; route?: string; title: string; body: string };

/** Live tutorials: each step spotlights a real part of the screen (data-tour="…"). */
const TOURS: Record<string, Step[]> = {
  app: [
    { route: "/today", target: "next-up", title: "Today: what to do now", body: "One session, picked for today. Start it, or take the 10-minute version when the day is full." },
    { route: "/today", target: "nav-calendar", title: "Plan: when you practise", body: "Your sessions as a list, a week or a month. Add one, or move one to a better time." },
    { route: "/today", target: "nav-goals", title: "Hobbies: where you are going", body: "Each hobby has its goal, its path week by week, the skills in it, and free videos to learn from." },
    { route: "/today", target: "nav-stats", title: "Progress: how it adds up", body: "The time you practised, your days in a row and your small habits." },
    { route: "/today", target: "assistant", title: "Your coach", body: "Ask anything about your hobby, by text or by voice. It can also plan your week and move sessions for you." },
  ],
  calendar: [
    { route: "/calendar", target: "cal-views", title: "Three ways to look at it", body: "The list says what comes next. The week shows your free time. The month shows the whole picture." },
    { route: "/calendar", target: "cal-grid", title: "Open or move a session", body: "Tap a session to see its steps, move it or skip it. In the week view you can also drag it." },
  ],
  lesson: [{ route: "/today", target: "start-lesson", title: "Your session, step by step", body: "Each step has its own timer and a tip. Pause any time; your place is kept." }],
  habits: [
    { route: "/habits", target: "habit-form", title: "Pick a small habit", body: "Two to five minutes. The smaller it is, the easier it is to keep." },
    { route: "/habits", target: "habit-list", title: "Tick it off", body: "Tap a day to tick it. Ticks keep your days in a row going, also on days without a session." },
  ],
  connections: [
    { route: "/connections", target: "google", title: "Your own calendar", body: "Connect Google once. Sessions appear there, and changes you make there come back to your plan." },
    { route: "/connections", target: "mcp", title: "The AI you already use", body: "Pick ChatGPT, Claude or another one, and follow the two or three steps next to it." },
  ],
};

/** The first visible element marked data-tour="name" (some exist once for phones and once for desktop). */
function findTarget(name: string): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)];
  return all.find((el) => el.getClientRects().length > 0) ?? null;
}

/** A short walk through the app, only when somebody asks for it (Settings, search or the coach). */
export function TourHost() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const [tour, setTour] = React.useState<{ name: string; index: number } | null>(null);
  const [rect, setRect] = React.useState<DOMRect | null>(null);

  React.useEffect(() => {
    const onTour = (e: Event) => {
      const name = (e as CustomEvent<{ name: string }>).detail?.name;
      if (name && TOURS[name]) setTour({ name, index: 0 });
    };
    window.addEventListener("hobby:tour", onTour);
    return () => window.removeEventListener("hobby:tour", onTour);
  }, []);

  const steps = tour ? TOURS[tour.name]! : [];
  const step = tour ? steps[tour.index] : undefined;

  // Go to the step's page, then find its element (it may render a moment later).
  React.useEffect(() => {
    if (!step) return;
    // Drop the previous step's highlight right away so it cannot linger while the next target is found.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRect(null);
    if (step.route && pathname !== step.route) {
      router.push(step.route);
      return;
    }
    let tries = 0;
    let raf = 0;
    const find = () => {
      const el = step.target ? (findTarget(step.target)) : null;
      const r = el?.getBoundingClientRect();
      if (el && r && r.width > 0) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        setTimeout(() => setRect(el.getBoundingClientRect()), 350);
      } else if (step.target && tries++ < 30) {
        raf = window.setTimeout(find, 100) as unknown as number;
      } else setRect(null);
    };
    find();
    const update = () => {
      const el = step.target ? findTarget(step.target) : null;
      const r = el?.getBoundingClientRect();
      if (r && r.width > 0) setRect(r);
    };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      clearTimeout(raf);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [step, pathname, router]);

  const close = React.useCallback(() => {
    if (tour) markTourSeenAction(tour.name).catch(() => {});
    setTour(null);
    setRect(null);
  }, [tour]);
  const next = React.useCallback(() => {
    if (!tour) return;
    if (tour.index >= steps.length - 1) close();
    else setTour({ ...tour, index: tour.index + 1 });
  }, [tour, steps.length, close]);
  const back = () => tour && tour.index > 0 && setTour({ ...tour, index: tour.index - 1 });

  React.useEffect(() => {
    if (!tour) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "Enter") next();
      if (e.key === "ArrowLeft") back();
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const pad = 8;
  const box = rect ? { x: rect.left - pad, y: rect.top - pad, w: rect.width + pad * 2, h: rect.height + pad * 2 } : null;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const cardW = Math.min(360, vw - 24);
  let cardPos: React.CSSProperties = { left: vw / 2 - cardW / 2, top: vh / 2 - 120 };
  if (box) {
    const below = box.y + box.h + 16;
    const top = below + 220 < vh ? below : Math.max(12, box.y - 236);
    const left = Math.min(vw - cardW - 12, Math.max(12, box.x + box.w / 2 - cardW / 2));
    cardPos = box.x > vw * 0.6 && box.h > vh * 0.3 ? { left: Math.max(12, box.x - cardW - 16), top: Math.max(12, box.y) } : { left, top };
  }

  return (
    <AnimatePresence>
      {tour && step && (
        <motion.div key="tour" className="fixed inset-0 z-[100]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <svg className="absolute inset-0 h-full w-full" onClick={close}>
            <defs>
              <mask id="tour-mask">
                <rect width="100%" height="100%" fill="white" />
                {box && <motion.rect fill="black" rx={18} initial={false} animate={{ x: box.x, y: box.y, width: box.w, height: box.h }} transition={{ duration: 0.45, ease }} />}
              </mask>
            </defs>
            <rect width="100%" height="100%" fill="rgb(0 0 0 / 55%)" mask="url(#tour-mask)" />
            {box && (
              <motion.rect fill="none" stroke="var(--accent)" strokeWidth={2} rx={18} initial={false} animate={{ x: box.x, y: box.y, width: box.w, height: box.h }} transition={{ duration: 0.45, ease }} />
            )}
          </svg>
          <motion.div
            key={`${tour.name}-${tour.index}`}
            role="dialog"
            aria-label={t(step.title)}
            className="absolute rounded-[22px] border border-line bg-surface p-5 shadow-[var(--shadow-float)]"
            style={{ width: cardW, ...cardPos }}
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.32, ease }}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="text-[13px] text-muted">
                {t("{n} of {total}", { n: tour.index + 1, total: steps.length })}
              </span>
              <button onClick={close} className="grid size-7 place-items-center rounded-full text-faint hover:bg-wash hover:text-ink" aria-label={t("Close")}>
                <X className="size-4" />
              </button>
            </div>
            <h3 className="mt-1 text-[20px] font-semibold tracking-[-0.02em] text-ink">{t(step.title)}</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-body">{t(step.body)}</p>
            <div className="mt-4 flex items-center justify-between">
              <div className="flex gap-1">
                {steps.map((_, i) => (
                  <motion.span key={i} className="h-1.5 rounded-full" animate={{ width: i === tour.index ? 18 : 6, background: i <= tour.index ? "var(--accent)" : "var(--line-strong)" }} />
                ))}
              </div>
              <div className="flex gap-1.5">
                {tour.index > 0 && (
                  <Button size="sm" variant="ghost" onClick={back} aria-label={t("Back")}>
                    <ArrowLeft />
                  </Button>
                )}
                <Button size="sm" onClick={next}>
                  {tour.index >= steps.length - 1 ? t("Done") : t("Next")} {tour.index < steps.length - 1 && <ArrowRight />}
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
