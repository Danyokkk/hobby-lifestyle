"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AnimatePresence, motion, useInView, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import { ArrowRight, Bot, CalendarCheck2, Check, Flag, Flame, GraduationCap, LayoutGrid, Mic, Minus, Play, Sparkles, Target, Terminal, Timer, TrendingUp } from "lucide-react";
import { BRAND, HOBBIES } from "@hobby/config";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { FlameIcon } from "@/components/ui/animated-icon";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { startDemo } from "@/lib/demo";
import { PublicLangProvider, usePublicLang, usePublicT } from "@/lib/public-lang";
import { LangSwitch } from "@/components/shell/lang-switch";
import type { Lang } from "@/lib/i18n";

// "Learn …": Russian needs its own list, because the words change their ending after the verb.
const WORDS: Record<Lang, string[]> = {
  en: ["guitar", "running", "drawing", "piano", "cooking", "chess", "yoga", "any hobby"],
  ru: ["гитару", "бег", "рисование", "пианино", "кулинарию", "шахматы", "йогу", "любое хобби"],
};

function useDemo() {
  const router = useRouter();
  const t = usePublicT();
  const [busy, setBusy] = React.useState(false);
  const start = async () => {
    setBusy(true);
    const r = await startDemo();
    if (r.ok) return router.push("/today");
    setBusy(false);
    toast.error(t(r.message), r.limited ? { action: { label: t("Create account"), onClick: () => router.push("/login?mode=signup") } } : undefined);
  };
  return { busy, start };
}

export function Landing({ signedIn, lang }: { signedIn: boolean; lang: Lang }) {
  return (
    <PublicLangProvider lang={lang}>
      <Page signedIn={signedIn} />
    </PublicLangProvider>
  );
}

function Page({ signedIn }: { signedIn: boolean }) {
  const demo = useDemo();
  const { lang } = usePublicLang();
  return (
    // Light and clean, like a product site, whatever the device theme (the app itself follows your theme).
    <div lang={lang} className="light landing-light relative overflow-x-clip bg-bg text-body">
      <Nav signedIn={signedIn} />
      <Hero signedIn={signedIn} demo={demo} />
      <Marquee />
      <Story />
      <Features />
      <Compare />
      <Cta signedIn={signedIn} demo={demo} />
      <Footer />
    </div>
  );
}

/* ---------------------------------------------------------------- Nav */

function Nav({ signedIn }: { signedIn: boolean }) {
  const t = usePublicT();
  const { lang } = usePublicLang();
  const { scrollY } = useScroll();
  // The landing is always light, so real colours (motion cannot animate CSS variables).
  const bg = useTransform(scrollY, [0, 80], ["rgba(255,255,255,0)", "rgba(255,255,255,0.86)"]);
  const border = useTransform(scrollY, [0, 80], ["rgba(0,0,0,0)", "rgba(0,0,0,0.08)"]);
  return (
    <motion.header style={{ backgroundColor: bg, borderColor: border }} className="fixed inset-x-0 top-0 z-50 border-b backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo size={30} />
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink">{BRAND.name}</span>
        </Link>
        <nav className={cn("hidden items-center gap-7 text-[14px] text-muted", lang === "ru" ? "lg:flex" : "md:flex")}>
          <a href="#how" className="hover:text-ink">{t("How it works")}</a>
          <a href="#features" className="hover:text-ink">{t("Features")}</a>
          <a href="#compare" className="hover:text-ink">{t("Compare")}</a>
          <a href="#ai" className="hover:text-ink">{t("AI tools")}</a>
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <LangSwitch short />
          {signedIn ? (
            <Button asChild>
              <Link href="/today">{t("Open the app")}</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="hidden sm:inline-flex">
                <Link href="/login">{t("Sign in")}</Link>
              </Button>
              <Button asChild>
                {/* The full Russian text does not fit beside the name on a phone. */}
                <Link href="/login?mode=signup">{lang === "ru" ? "Начать" : "Start free"}</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </motion.header>
  );
}

/* ---------------------------------------------------------------- Hero */

function ChromeCredit({ className }: { className?: string }) {
  const t = usePublicT();
  return (
    <a href={BRAND.author.url} target="_blank" rel="noreferrer" className={cn("group relative inline-flex items-center gap-2 rounded-full p-[1.5px]", className)}>
      <span className="chrome-ring absolute inset-0 rounded-full opacity-90" />
      <span className="relative inline-flex items-center gap-2 rounded-full bg-bg px-3.5 py-1.5 text-[13px]">
        <span className="text-muted">{t("Developed by")}</span>
        <span className="chrome-text text-[14px] font-bold tracking-[-0.01em]">daan1k</span>
        <ArrowRight className="size-3.5 text-faint transition group-hover:translate-x-0.5 group-hover:text-ink" />
      </span>
    </a>
  );
}

function Hero({ signedIn, demo }: { signedIn: boolean; demo: ReturnType<typeof useDemo> }) {
  const t = usePublicT();
  const { lang } = usePublicLang();
  const words = WORDS[lang];
  const [i, setI] = React.useState(0);
  React.useEffect(() => {
    const id = setInterval(() => setI((x) => (x + 1) % WORDS.en.length), 1900);
    return () => clearInterval(id);
  }, []);
  return (
    <section className="relative px-5 pb-20 pt-32 sm:pt-40">
      <div className="dotgrid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <motion.div className="pointer-events-none absolute left-1/2 top-24 size-[720px] -translate-x-1/2 rounded-full bg-accent/20 blur-[120px]" animate={{ scale: [1, 1.1, 1], opacity: [0.6, 0.9, 0.6] }} transition={{ duration: 8, repeat: Infinity }} />
      <div className="relative mx-auto max-w-[1240px]">
        {/* Visible from the first paint (it is the largest element): a small rise only, no fade or blur. */}
        <motion.h1 className="display mx-auto mt-7 max-w-[980px] text-center" initial={{ y: 10 }} animate={{ y: 0 }} transition={{ duration: 0.6, ease }}>
          {lang === "ru" ? "Освойте" : "Learn"}{" "}
          {/* Where the longest word does not fit beside it, every word gets its own line: the page below must not jump. */}
          <br className={lang === "ru" ? "sm:hidden" : "min-[360px]:hidden"} />
          {/* Baseline-aligned with "Learn": overflow-clip (unlike hidden) keeps the text baseline; the padding only makes room for descenders. */}
          <span className="relative inline-grid overflow-clip align-baseline">
            <AnimatePresence mode="popLayout">
              <motion.span key={words[i]} className="col-start-1 row-start-1 bg-gradient-to-br from-accent to-accent-deep bg-clip-text pb-[0.16em] text-transparent" initial={{ y: "100%", opacity: 0 }} animate={{ y: "0%", opacity: 1 }} exit={{ y: "-100%", opacity: 0 }} transition={{ duration: 0.5, ease }}>
                {words[i]}
              </motion.span>
            </AnimatePresence>
          </span>
          {/* A block of its own: its lines are evened out once, not again each time the word above changes. */}
          <span className="block text-balance">{t("in the free time you really have.")}</span>
        </motion.h1>
        <motion.p className="mx-auto mt-6 max-w-[620px] text-center text-[18px] leading-relaxed text-muted" initial={{ y: 8 }} animate={{ y: 0 }} transition={{ delay: 0.15, duration: 0.6, ease }}>
          {t("Tell it when you are free. Hobby Lifestyle builds a weekly plan around that time, coaches you through each session, and keeps you going, even on busy weeks.")}
        </motion.p>
        {/* Visible from the first paint (a slow phone may run scripts late): a small rise only. */}
        <motion.div className="mt-9 flex flex-wrap justify-center gap-3" initial={{ y: 8 }} animate={{ y: 0 }} transition={{ delay: 0.25, duration: 0.5, ease }}>
          <Button asChild size="xl" variant="accent">
            <Link href={signedIn ? "/today" : "/login?mode=signup"}>
              {signedIn ? t("Open the app") : t("Start free")} <ArrowRight />
            </Link>
          </Button>
          <Button size="xl" variant="outline" loading={demo.busy} onClick={demo.start}>
            <Play className="fill-current" /> {t("Try the live demo")}
          </Button>
        </motion.div>
        <p className="mt-4 text-center text-[13px] text-faint">{t("Free · No card · Works on phone and desktop")}</p>
        <HeroMock />
      </div>
    </section>
  );
}

function HeroMock() {
  const t = usePublicT();
  const ref = React.useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const rotate = useSpring(useTransform(scrollYProgress, [0, 0.5], [14, 0]), { stiffness: 120, damping: 24 });
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.92, 1]);
  const [typed, setTyped] = React.useState("");
  const line = t("Move tonight's guitar to tomorrow 19:00 and make it a bit harder.");
  React.useEffect(() => {
    let k = 0;
    const id = setInterval(() => {
      k = (k + 1) % (line.length + 40);
      setTyped(line.slice(0, Math.min(k, line.length)));
    }, 55);
    return () => clearInterval(id);
  }, [line]);
  const done = typed.length === line.length;
  return (
    <motion.div ref={ref} style={{ rotateX: rotate, scale, transformPerspective: 1400 }} className="relative mx-auto mt-16 max-w-[1080px]">
      <div className="overflow-hidden rounded-[28px] border border-line bg-surface shadow-[0_40px_120px_-40px_rgb(0_0_0/45%)]">
        <div className="flex items-center gap-1.5 border-b border-line px-4 py-3">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
          <span className="mx-auto rounded-full bg-wash px-3 py-1 text-[12px] text-muted">hobby.daan1k.xyz/today</span>
        </div>
        <div className="grid gap-4 p-4 sm:p-6 md:grid-cols-[1fr_300px]">
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-[22px] bg-ink p-6 text-on-ink">
              <motion.div className="absolute -right-16 -top-16 size-64 rounded-full bg-accent blur-3xl" animate={{ opacity: [0.35, 0.6, 0.35] }} transition={{ duration: 5, repeat: Infinity }} />
              <div className="relative">
                <div className="flex items-center gap-1.5 text-[12px] text-on-ink/60">{t("Next up")} · <HobbyIcon value="guitar" size="xs" framed={false} className="size-3.5" /> {t("Guitar")} · {t("Today 19:00–19:30")}</div>
                <div className="mt-3 text-[28px] font-semibold leading-tight tracking-[-0.03em]">{t("G–C–D changes at 80 bpm")}</div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {["Warm up · 5′", "One-minute changes · 10′", "Song 2 slow · 12′", "Record · 3′"].map((s) => (
                    <span key={s} className="rounded-full border border-white/15 px-3 py-1 text-[12px] text-on-ink/85">
                      {t(s)}
                    </span>
                  ))}
                </div>
                <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-[14px] font-medium text-on-accent">
                  <Play className="size-4 fill-current" /> {t("Start lesson")}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5 rounded-[22px] border border-line p-4">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, k) => (
                <div key={d} className="space-y-1.5">
                  <div className="text-center text-[11px] text-faint">{t(d)}</div>
                  {[0, 1].map((r) =>
                    (k + r) % 3 === 0 ? (
                      <motion.div key={r} initial={{ opacity: 0, y: -10 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + k * 0.08 + r * 0.1 }} viewport={{ once: true }} className="h-10 rounded-lg border-l-[3px] px-1.5 py-1 text-[10px] font-medium text-ink" style={{ borderColor: r ? "#16A34A" : "#EE6A35", background: r ? "rgb(22 163 74 / 10%)" : "rgb(238 106 53 / 12%)" }}>
                        <span className="flex items-center gap-1"><HobbyIcon value={r ? "running" : "guitar"} size="xs" framed={false} className="size-3" />{r ? t("Run") : t("Lesson")}</span>
                      </motion.div>
                    ) : (
                      <div key={r} className="h-10 rounded-lg bg-surface-2" />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <div className="rounded-[22px] border border-line p-4">
              <div className="flex items-center gap-2">
                <FlameIcon size={30} />
                <span className="text-[34px] font-bold tracking-[-0.04em] text-ink">18</span>
                <span className="text-[13px] text-muted">{t("day streak")}</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-wash">
                <motion.div className="h-full rounded-full bg-accent" initial={{ width: "10%" }} whileInView={{ width: "72%" }} viewport={{ once: true }} transition={{ duration: 1.4, ease }} />
              </div>
              <div className="mt-2 text-[12px] text-faint">{t("Level 5 · 66 XP to level 6")}</div>
            </div>
            <div className="rounded-[22px] border border-line p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <span className="orb grid size-6 place-items-center rounded-full">
                  <Sparkles className="size-3 text-white" />
                </span>
                {t("Assistant")}
              </div>
              <div className="mt-3 rounded-2xl rounded-br-md bg-ink px-3 py-2 text-[12.5px] text-on-ink">
                {typed}
                {!done && <span className="ml-0.5 inline-block h-3 w-[2px] animate-pulse bg-current align-middle" />}
              </div>
              <AnimatePresence>
                {done && (
                  <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2 space-y-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent-wash px-2 py-0.5 text-[11px] font-medium text-accent-deep">
                      <Check className="size-3" /> {t("Moved to Fri 19:00")}
                    </span>
                    <p className="text-[12.5px] text-body">{t("Done, and I bumped the drill to 90 bpm. Google Calendar is updated too.")}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
      {/* Floating chips */}
      {[
        { t: "+70 XP", c: "left-[6%] bottom-[-14px]", d: 0, icon: Sparkles },
        { t: "Milestone: Song 1", c: "right-[-18px] top-[12%]", d: 1, icon: Flag },
        { t: "Synced to Google", c: "right-[6%] bottom-[-14px]", d: 2, icon: Check },
      ].map((f) => (
        <motion.div key={f.t} className={cn("absolute hidden rounded-full border border-line bg-surface px-3.5 py-2 text-[13px] font-medium text-ink shadow-[var(--shadow-float)] md:block", f.c)} animate={{ y: [0, -8, 0] }} transition={{ duration: 3.5, repeat: Infinity, delay: f.d * 0.6 }}>
          <span className="flex items-center gap-1.5"><f.icon className="size-3.5 text-muted" aria-hidden />{t(f.t)}</span>
        </motion.div>
      ))}
    </motion.div>
  );
}

/* ---------------------------------------------------------------- Marquee */

function Marquee() {
  const t = usePublicT();
  const items = [...HOBBIES, ...HOBBIES];
  return (
    <div className="relative border-y border-line py-5 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
      <motion.div className="flex w-max gap-3" animate={{ x: ["0%", "-50%"] }} transition={{ duration: 30, repeat: Infinity, ease: "linear" }}>
        {items.map((h, k) => (
          <span key={k} className="flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-[14px] text-ink">
            <HobbyIcon value={h.icon} size="sm" framed={false} className="text-muted" /> {t(h.name)}
          </span>
        ))}
      </motion.div>
    </div>
  );
}

/* ---------------------------------------------------------------- Story */

const STORY = [
  { kicker: "01", title: "Pick a hobby.", body: "Guitar, running, drawing, or one of your own. One tap.", visual: "hobby" },
  { kicker: "02", title: "Tell us your free time.", body: "Tap the evenings and mornings that usually work. Sessions only ever go there.", visual: "free" },
  { kicker: "03", title: "Get your weekly plan.", body: "A lesson for every session, placed in your free time and your calendar. Missed one? It moves itself.", visual: "calendar" },
  { kicker: "04", title: "Practise with your AI coach.", body: "Warm-up, practice, check, reflect, with a timer. Ask by voice; it points at the right button.", visual: "lesson" },
  { kicker: "05", title: "Track progress.", body: "Streaks, minutes and milestones. Ten minutes still counts.", visual: "streak" },
] as const;

/**
 * How it works: five steps as alternating rows of words and a picture, like a product site. Each row rises in
 * once as it scrolls into view; with reduced motion they are simply there.
 */
function Story() {
  const t = usePublicT();
  const reduce = useReducedMotion();
  return (
    <section id="how" aria-labelledby="how-title" className="mx-auto max-w-[1240px] px-5 py-24 sm:py-28">
      <div className="mx-auto max-w-2xl text-center">
        <div className="eyebrow">{t("How it works")}</div>
        <h2 id="how-title" className="title mt-3 text-balance">{t("From “I want to learn” to doing it every week.")}</h2>
      </div>
      <ol className="mt-14 space-y-16 sm:mt-20 sm:space-y-24">
        {STORY.map((x, i) => (
          <motion.li
            key={x.kicker}
            initial={reduce ? false : { opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.5, ease }}
            className="grid items-center gap-8 md:grid-cols-2 md:gap-16"
          >
            <div className={cn(i % 2 === 1 && "md:order-2")}>
              <div className="font-mono text-[13px] text-accent">{x.kicker} / 05</div>
              <h3 className="mt-2 text-[30px] font-semibold leading-[1.05] tracking-[-0.045em] text-ink sm:text-[44px]">{t(x.title)}</h3>
              <p className="mt-4 max-w-md text-[17px] leading-relaxed text-muted sm:text-[18px]">{t(x.body)}</p>
            </div>
            <div aria-hidden className={cn("min-w-0", i % 2 === 1 && "md:order-1")}>
              <StoryVisual kind={x.visual} />
            </div>
          </motion.li>
        ))}
      </ol>
    </section>
  );
}

function StoryVisual({ kind }: { kind: string }) {
  const t = usePublicT();
  const { lang } = usePublicLang();
  const frame = "relative overflow-hidden rounded-[28px] border border-line bg-surface p-6 shadow-[0_30px_80px_-40px_rgb(0_0_0/35%)] min-h-[300px]";
  if (kind === "hobby")
    return (
      <div className={frame}>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {HOBBIES.slice(0, 8).map((h, k) => (
            <motion.div
              key={h.name}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: k * 0.05 }}
              className={cn("flex flex-col items-center gap-2 rounded-2xl border p-3 text-[13px] font-medium", k === 0 ? "border-ink bg-ink text-on-ink" : "border-line text-ink")}
            >
              <HobbyIcon value={h.icon} size="md" className={k === 0 ? "border-on-ink/20 bg-on-ink/10 text-on-ink" : undefined} />
              {t(h.name)}
            </motion.div>
          ))}
        </div>
      </div>
    );
  if (kind === "free")
    return (
      <div className={frame}>
        <div className="grid grid-cols-[auto_repeat(7,1fr)] items-center gap-1.5 text-[11px] text-faint">
          <span />
          {(lang === "ru" ? ["П", "В", "С", "Ч", "П", "С", "В"] : ["M", "T", "W", "T", "F", "S", "S"]).map((d, i) => (
            <span key={i} className="text-center">{d}</span>
          ))}
          {["Morning", "Midday", "Evening"].map((part, r) => (
            <React.Fragment key={part}>
              <span className="pr-2">{t(part)}</span>
              {Array.from({ length: 7 }).map((_, d) => {
                const on = (r === 2 && (d === 0 || d === 2 || d === 4)) || (r === 0 && d === 5);
                return (
                  <motion.span
                    key={d}
                    initial={false}
                    animate={on ? { scale: [0.8, 1.06, 1] } : {}}
                    transition={{ delay: 0.2 + (d + r) * 0.08, duration: 0.35 }}
                    className={cn("h-10 rounded-xl border", on ? "border-accent bg-accent" : "border-line bg-surface-2")}
                  />
                );
              })}
            </React.Fragment>
          ))}
        </div>
        <p className="mt-5 text-[14px] text-muted">{t("4 free blocks a week. Sessions only go there, never on top of each other.")}</p>
      </div>
    );
  if (kind === "calendar")
    return (
      <div className={frame}>
        <div className="grid grid-cols-5 gap-2">
          {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d, k) => (
            <div key={d}>
              <div className="mb-2 text-center text-[12px] text-faint">{t(d)}</div>
              <div className="relative h-56 rounded-2xl bg-surface-2">
                {k % 2 === 0 && (
                  <motion.div initial={{ y: -40, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.2 + k * 0.12 }} className="absolute inset-x-1.5 top-24 rounded-xl border-l-[3px] border-accent bg-accent-wash p-2 text-[11px] font-semibold text-ink">
                    <span className="flex items-center gap-1"><HobbyIcon value="guitar" size="xs" framed={false} className="size-3" /> 19:00</span>
                  </motion.div>
                )}
              </div>
            </div>
          ))}
        </div>
        <motion.div initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 1 }} className="mt-4 flex items-center gap-2 rounded-full bg-green-bg px-3 py-1.5 text-[13px] font-medium text-green">
          <Check className="size-4" /> {t("In your free time · Google Calendar too")}
        </motion.div>
      </div>
    );
  if (kind === "lesson")
    return (
      <div className={cn(frame, "bg-[#0a0a0a] text-white")}>
        <motion.div className="absolute left-1/2 top-1/2 size-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/30 blur-3xl" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 4, repeat: Infinity }} />
        <div className="relative flex flex-col items-center py-4">
          <div className="text-[12px] uppercase tracking-[0.14em] text-white/50">{t("Step 2 of 4")}</div>
          <div className="mt-2 text-[22px] font-bold">{t("One-minute chord changes")}</div>
          <LiveTimer />
          <div className="mt-5 text-[13px] text-white/60">{t("Tip: lift all fingers together, land them together.")}</div>
        </div>
      </div>
    );
  return (
    <div className={frame}>
      <div className="flex items-center gap-4">
        <FlameIcon size={64} />
        <div>
          <div className="text-[56px] font-bold leading-none tracking-[-0.05em] text-ink">18</div>
          <div className="text-[14px] text-muted">{t("days in a row")}</div>
        </div>
      </div>
      <div className="mt-6 grid grid-flow-col grid-rows-7 gap-1">
        {Array.from({ length: 105 }).map((_, k) => (
          <motion.span key={k} initial={{ opacity: 0, scale: 0.3 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: k * 0.006 }} className="size-3.5 rounded-[4px]" style={{ background: (k * 37) % 5 > 1 || k > 86 ? "var(--accent)" : "var(--wash)", opacity: (k * 37) % 5 > 1 || k > 86 ? 0.35 + ((k * 13) % 7) / 10 : 1 }} />
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Features */

const FEATURES = [
  { icon: Sparkles, title: "AI curriculum", body: "Milestones, drills and tutorials for any hobby, written in seconds and streamed live.", span: "md:col-span-2" },
  { icon: Timer, title: "Lesson mode", body: "Timed steps, coaching tips, focus timer, voice notes." },
  { icon: CalendarCheck2, title: "Two-way Google Calendar", body: "Its own calendar. Move or delete in Google, the plan follows." },
  { icon: Mic, title: "Voice everywhere", body: "Dictate goals, notes and questions. Ask by voice, hear the answer." },
  { icon: Bot, title: "An assistant that learns", body: "It acts in the app and improves from every conversation, with a human in the loop.", span: "md:col-span-2" },
  { icon: GraduationCap, title: "Live tutorials", body: "Guided tours on the real screen. Just say “show me”." },
  { icon: LayoutGrid, title: "Skill board", body: "To learn → Practising → Mastered, for every goal." },
  { icon: Flame, title: "Habits and streaks", body: "Tiny daily habits, heatmaps, XP and levels." },
  { icon: TrendingUp, title: "Stats", body: "Minutes per week, completion, per-hobby breakdown." },
  { icon: Terminal, title: "MCP, CLI and API", body: "ChatGPT, Claude, Gemini, Cursor, OpenClaw, your terminal.", id: "ai" },
];

function Features() {
  const t = usePublicT();
  return (
    <section id="features" className="border-t border-line bg-surface-2 px-5 py-28">
      <div className="mx-auto max-w-[1240px]">
        <div className="max-w-2xl">
          <div className="eyebrow">{t("Features")}</div>
          <h2 className="title mt-3 text-balance">{t("Everything a hobby needs. Nothing it does not.")}</h2>
        </div>
        <div className="mt-14 grid gap-4 md:grid-cols-4">
          {FEATURES.map((f, k) => (
            <motion.div
              key={f.title}
              id={f.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ delay: (k % 4) * 0.06, duration: 0.5, ease }}
              whileHover={{ y: -4 }}
              className={cn("card group relative overflow-hidden p-6", f.span)}
            >
              <motion.div className="grid size-11 place-items-center rounded-2xl bg-ink text-on-ink" whileHover={{ rotate: [0, -10, 10, 0] }}>
                <f.icon className="size-5" />
              </motion.div>
              <h3 className="mt-5 text-[18px] font-semibold tracking-[-0.02em]">{t(f.title)}</h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{t(f.body)}</p>
              <div className="pointer-events-none absolute -bottom-16 -right-16 size-40 rounded-full bg-accent/0 blur-2xl transition duration-500 group-hover:bg-accent/25" />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Compare */

const ROWS: [string, boolean | string, boolean | string, boolean | string][] = [
  ["Says what to practise in every session", false, false, true],
  ["Week-by-week milestones to a real goal", false, false, true],
  ["Plans around your free time", "manual", true, true],
  ["Two-way Google Calendar", true, false, true],
  ["Live lesson mode with tutorials", false, false, true],
  ["Voice input", true, true, true],
  ["Assistant that acts in the app", true, false, true],
  ["Assistant that learns from every chat", false, false, true],
  ["Interactive in-app tutorials", false, false, true],
  ["XP, levels, streaks, celebrations", "habits only", false, true],
  ["MCP for ChatGPT, Claude, Gemini", "Premium", false, true],
  ["Core features free", "limited", "limited", true],
];

function Cell({ v }: { v: boolean | string }) {
  const t = usePublicT();
  if (v === true) return <Check className="mx-auto size-5 text-green" role="img" aria-label={t("yes")} />;
  if (v === false) return <Minus className="mx-auto size-5 text-faint" role="img" aria-label={t("no")} />;
  return <span className="text-[12px] text-muted">{t(v)}</span>;
}

function Compare() {
  const t = usePublicT();
  return (
    <section id="compare" className="px-5 py-28">
      <div className="mx-auto max-w-[1000px]">
        <div className="text-center">
          <div className="eyebrow">{t("Compare")}</div>
          <h2 className="title mt-3 text-balance">{t("TickTick organises tasks. Voiset finds time.")}<br />{t("Hobby Lifestyle teaches you the hobby.")}</h2>
        </div>
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, ease }} tabIndex={0} role="region" aria-label={t("Comparison table")} className="card mt-14 overflow-x-auto p-0">
          <table className="w-full min-w-[620px] text-[14px]">
            <thead>
              <tr className="border-b border-line">
                <th className="px-5 py-4 text-left font-medium text-muted" />
                <th className="w-32 px-3 py-4 font-medium text-muted">TickTick</th>
                <th className="w-32 px-3 py-4 font-medium text-muted">Voiset</th>
                <th className="w-40 bg-accent-wash px-3 py-4 font-semibold text-accent-deep">Hobby Lifestyle</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([label, a, b, c], k) => (
                <motion.tr key={label} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: k * 0.03 }} className="border-b border-line last:border-0">
                  <td className="px-5 py-3.5 text-ink">{t(label)}</td>
                  <td className="px-3 py-3.5 text-center"><Cell v={a} /></td>
                  <td className="px-3 py-3.5 text-center"><Cell v={b} /></td>
                  <td className="bg-accent-wash/50 px-3 py-3.5 text-center"><Cell v={c} /></td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- CTA and footer */

function Cta({ signedIn, demo }: { signedIn: boolean; demo: ReturnType<typeof useDemo> }) {
  const t = usePublicT();
  return (
    <section className="px-5 pb-24">
      <div className="relative mx-auto max-w-[1240px] overflow-hidden rounded-[36px] bg-ink px-6 py-20 text-center text-on-ink">
        <div className="grain absolute inset-0" />
        <motion.div className="absolute left-1/2 top-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/40 blur-[100px]" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 6, repeat: Infinity }} />
        <div className="relative">
          <Target className="mx-auto size-10 text-accent" />
          <h2 className="mx-auto mt-6 max-w-2xl text-balance text-[40px] font-bold leading-[1.02] tracking-[-0.04em] text-on-ink sm:text-[56px]">{t("Your hobby deserves a plan.")}</h2>
          <p className="mx-auto mt-4 max-w-md text-[17px] text-on-ink/70">{t("Two minutes to set up. Your first lesson can be tonight.")}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="xl" variant="accent">
              <Link href={signedIn ? "/today" : "/login?mode=signup"}>
                {t("Start free")} <ArrowRight />
              </Link>
            </Button>
            <Button size="xl" className="bg-white/10 text-on-ink hover:bg-white/15" loading={demo.busy} onClick={demo.start}>
              <Play className="fill-current" /> {t("Live demo")}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const t = usePublicT();
  return (
    <footer className="relative overflow-hidden border-t border-line pt-16">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-start justify-between gap-8 px-5">
        <div>
          <div className="flex items-center gap-2.5">
            <Logo size={30} animate={false} />
            <span className="font-semibold text-ink">{BRAND.name}</span>
          </div>
          <p className="mt-3 max-w-xs text-[14px] text-muted">{t(BRAND.tagline)}</p>
          <ChromeCredit className="mt-5" />
          <LangSwitch className="-ml-2.5 mt-3 flex" />
        </div>
        <div className="flex gap-12 text-[14px]">
          <div className="space-y-2">
            <div className="font-medium text-ink">{t("Product")}</div>
            <a href="#how" className="block py-1 text-muted hover:text-ink">{t("How it works")}</a>
            <a href="#features" className="block py-1 text-muted hover:text-ink">{t("Features")}</a>
            <Link href="/login" className="block py-1 text-muted hover:text-ink">{t("Sign in")}</Link>
          </div>
          <div className="space-y-2">
            <div className="font-medium text-ink">{t("Legal")}</div>
            <Link href="/privacy" hrefLang="en" className="block py-1 text-muted hover:text-ink">{t("Privacy")}</Link>
            <Link href="/terms" hrefLang="en" className="block py-1 text-muted hover:text-ink">{t("Terms")}</Link>
          </div>
        </div>
      </div>
      {/* The overflowing chrome signature */}
      <a href={BRAND.author.url} target="_blank" rel="noreferrer" aria-label={t("Developed by daan1k")} className="mt-16 block select-none">
        <div className="chrome-text -mx-[6vw] whitespace-nowrap text-center text-[clamp(150px,36vw,640px)] font-black leading-[0.78] tracking-[-0.075em]" style={{ marginBottom: "-0.14em" }}>
          daan1k
        </div>
      </a>
      <div className="relative border-t border-line py-5 text-center text-[12px] text-faint">© {new Date().getFullYear()} {BRAND.name} · {t("Developed by")} <a href={BRAND.author.url} className="tap inline-block underline underline-offset-2">daan1k.xyz</a></div>
    </footer>
  );
}

/** The lesson timer on the landing page: it really counts down while it is on screen, number centred in the ring. */
function LiveTimer({ from = 8 * 60 }: { from?: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { amount: 0.4 });
  const [left, setLeft] = React.useState(from - 48);
  React.useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => setLeft((l) => (l <= 1 ? from : l - 1)), 1000);
    return () => clearInterval(id);
  }, [visible, from]);
  const R = 74;
  const C = 2 * Math.PI * R;
  return (
    <div ref={ref} className="relative mt-5 grid size-[170px] place-items-center">
      <svg width="170" height="170" className="absolute inset-0 -rotate-90">
        <circle cx="85" cy="85" r={R} stroke="rgb(255 255 255 / 10%)" strokeWidth="9" fill="none" />
        <motion.circle
          cx="85"
          cy="85"
          r={R}
          stroke="#EE6A35"
          strokeWidth="9"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={C}
          animate={{ strokeDashoffset: C * (left / from) }}
          transition={{ duration: 1, ease: "linear" }}
        />
      </svg>
      <span className="relative text-[40px] font-bold leading-none tabular">
        {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
      </span>
    </div>
  );
}
