"use client";
import { useT } from "@/lib/i18n-client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, GraduationCap, X } from "lucide-react";
import { markTourSeenAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { ease } from "@/lib/motion";

type Step = { target?: string; route?: string; title: string; body: string };

/** Live tutorials: each step spotlights a real part of the screen (data-tour="…"). */
const TOURS: Record<string, Step[]> = {
  app: [
    { route: "/today", title: "Welcome to Hobby Lifestyle", body: "A 60-second tour of how your AI coach turns a hobby into a plan you actually follow. Use the arrows or press → ." },
    { route: "/today", target: "next-up", title: "Your next lesson", body: "Every session has a time, steps and tutorials. Press Start lesson for a live, timed lesson with a focus timer." },
    { route: "/today", target: "streak", title: "Streak and level", body: "Practise or tick a habit each day to keep the flame alive. Every finished session earns XP and levels you up." },
    { route: "/today", target: "habits", title: "Tiny daily habits", body: "Five minutes a day keeps a hobby alive between sessions. One tap, a little confetti, +10 XP." },
    { target: "nav-calendar", title: "Calendar", body: "Day, week, month and agenda views. Drag a session to move it; Google Calendar follows." },
    { target: "new-goal", title: "Start any hobby", body: "Say what you want to learn. Your coach writes week-by-week milestones and a lesson for every session, in seconds." },
    { target: "nav-connections", title: "Connections", body: "Google Calendar in one click, and plug Hobby Lifestyle into ChatGPT, Claude, Gemini or the CLI." },
    { target: "assistant", title: "Your coach, always here", body: "Ask anything, by voice too. It can move sessions, add habits, start lessons, and show you around. Shortcut: ⌘J." },
  ],
  calendar: [
    { route: "/calendar", target: "cal-views", title: "Four ways to see your plan", body: "Day and week show times, month gives the big picture, agenda lists what is next." },
    { route: "/calendar", target: "cal-grid", title: "Drag to reschedule", body: "In the week view, drag a session to another day or time. It snaps to 15 minutes and Google Calendar updates too." },
    { route: "/calendar", target: "cal-grid", title: "Tap for details", body: "Tap a session to see its steps and tutorials, start the lesson, mark it done, skip it or delete it." },
  ],
  lesson: [
    { route: "/today", target: "start-lesson", title: "Live lessons", body: "Start lesson opens a full-screen lesson: each step has a timer, a coaching tip and tutorials. Space pauses. Finish for XP and confetti." },
  ],
  habits: [
    { route: "/habits", target: "habit-form", title: "Add a tiny habit", body: "Pick an icon, name it, choose how often. The smaller the habit, the longer the streak." },
    { route: "/habits", target: "habit-list", title: "Tick it off", body: "Tap a day to tick it. The heatmap shows your last 20 weeks; the flame counts your streak." },
  ],
  connections: [
    { route: "/connections", target: "google", title: "Google Calendar in one click", body: "Connect once. Sessions appear in a calendar of their own, and changes you make in Google come back to your plan." },
    { route: "/connections", target: "mcp", title: "Use it from any AI", body: "Create a token, pick your AI, copy the setup. Then ask ChatGPT or Claude to move tonight's practice." },
  ],
};

/** The first visible element marked data-tour="name" (some exist once for phones and once for desktop). */
function findTarget(name: string): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)];
  return all.find((el) => el.getClientRects().length > 0) ?? null;
}

/** Also remembered on this device: moving on right after closing the tour can cut off the save to the account. */
const deviceKey = (name: string) => `hl.tour.${name}`;
const closedHere = (name: string) => {
  try {
    return localStorage.getItem(deviceKey(name)) === "closed";
  } catch {
    return false;
  }
};

export function TourHost({ seen }: { seen: string[] }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const [tour, setTour] = React.useState<{ name: string; index: number } | null>(null);
  const [rect, setRect] = React.useState<DOMRect | null>(null);
  const autoStarted = React.useRef(false);

  React.useEffect(() => {
    const onTour = (e: Event) => {
      const name = (e as CustomEvent<{ name: string }>).detail?.name;
      if (name && TOURS[name]) setTour({ name, index: 0 });
    };
    window.addEventListener("hobby:tour", onTour);
    return () => window.removeEventListener("hobby:tour", onTour);
  }, []);

  // First visit: the app tour starts by itself (once per account).
  const appSeen = seen.includes("app");
  React.useEffect(() => {
    if (autoStarted.current || pathname !== "/today" || appSeen) return;
    if (closedHere("app")) {
      autoStarted.current = true;
      markTourSeenAction("app").catch(() => {});
      return;
    }
    const t = setTimeout(() => {
      autoStarted.current = true;
      setTour({ name: "app", index: 0 });
    }, 1400);
    return () => clearTimeout(t);
  }, [pathname, appSeen]);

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
    if (tour) {
      try {
        localStorage.setItem(deviceKey(tour.name), "closed");
      } catch {
        /* private mode: the account still remembers it */
      }
      // If the next page cuts this off, the device remembers and saves it again on the next visit to Today.
      markTourSeenAction(tour.name).catch(() => {});
    }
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
            className="absolute rounded-[22px] border border-line bg-surface p-5 shadow-[var(--shadow-float)]"
            style={{ width: cardW, ...cardPos }}
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.32, ease }}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-wash px-2.5 py-1 text-[12px] font-medium text-accent-deep">
                <GraduationCap className="size-3.5" /> {t("Live tutorial ·")}{" "}{tour.index + 1}/{steps.length}
              </span>
              <button onClick={close} className="grid size-7 place-items-center rounded-full text-faint hover:bg-wash hover:text-ink" aria-label={t("Close tutorial")}>
                <X className="size-4" />
              </button>
            </div>
            <h3 className="mt-3 text-[18px] font-semibold tracking-[-0.02em] text-ink">{t(step.title)}</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{t(step.body)}</p>
            <div className="mt-4 flex items-center justify-between">
              <div className="flex gap-1">
                {steps.map((_, i) => (
                  <motion.span key={i} className="h-1.5 rounded-full" animate={{ width: i === tour.index ? 18 : 6, background: i <= tour.index ? "var(--accent)" : "var(--line-strong)" }} />
                ))}
              </div>
              <div className="flex gap-1.5">
                {tour.index > 0 && (
                  <Button size="sm" variant="ghost" onClick={back}>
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
