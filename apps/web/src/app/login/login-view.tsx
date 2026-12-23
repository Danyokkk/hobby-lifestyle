"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startDemo } from "@/lib/demo";
import { AnimatePresence, motion } from "motion/react";
import { Fingerprint, Play } from "lucide-react";
import { toast } from "sonner";
import { BRAND, HOBBIES } from "@hobby/config";
import { authClient, signIn, signUp } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input, Label, Segmented } from "@/components/ui/primitives";
import { Logo } from "@/components/shell/logo";
import { ease } from "@/lib/motion";
import { useClientValue } from "@/lib/hooks";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { PublicLangProvider, usePublicLang, usePublicT } from "@/lib/public-lang";
import { PUBLIC_RU } from "@/lib/i18n-public";
import { LangSwitch } from "@/components/shell/lang-switch";
import type { Lang } from "@/lib/i18n";
import { parseChoices, rawChoices } from "@/lib/start-choices";

type Props = { google: boolean; initialMode: "signin" | "signup"; error: string };

export function LoginView({ lang, ...props }: Props & { lang: Lang }) {
  return (
    <PublicLangProvider lang={lang}>
      <SignIn {...props} />
    </PublicLangProvider>
  );
}

function SignIn({ google, initialMode, error }: Props) {
  const router = useRouter();
  const t = usePublicT();
  const { lang } = usePublicLang();
  // Kept in English and translated when drawn, so a problem on screen follows the language switch.
  const known = (message: string | undefined, otherwise: string) => (message && (lang === "en" || message in PUBLIC_RU) ? message : otherwise);
  const [mode, setMode] = React.useState<"signin" | "signup">(initialMode);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [problem, setProblem] = React.useState(googleProblem(error));
  const [emailOpen, setEmailOpen] = React.useState(false);
  // Opened by an AI app (ChatGPT, Claude…) to connect: show who is asking; signing in continues there.
  const oauth = useClientValue(() => /[?&]client_id=/.test(location.search) && /[?&]sig=/.test(location.search), false);
  const [appName, setAppName] = React.useState("");
  // They built a plan on /start and pressed "Keep this plan": it is made right after they are in.
  const raw = useClientValue(rawChoices, "");
  const kept = React.useMemo(() => parseChoices(raw), [raw]);
  const home = kept ? "/new" : "/today";
  React.useEffect(() => {
    if (!oauth) return;
    const id = new URLSearchParams(location.search).get("client_id") ?? "";
    authClient
      .$fetch<{ client_name?: string }>("/oauth2/public-client-prelogin", { method: "POST", body: { client_id: id } })
      .then((r) => setAppName(r.data?.client_name ?? ""))
      .catch(() => {});
  }, [oauth]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem("");
    // The name greets them and shows on the leaderboard: never make one out of their address.
    if (mode === "signup" && !name.trim()) {
      setProblem("Tell us your name first.");
      return;
    }
    setBusy("email");
    const r =
      mode === "signup"
        ? await signUp.email({ name: name.trim(), email: email.trim(), password })
        : await signIn.email({ email: email.trim(), password });
    setBusy(null);
    if (r.error) {
      setProblem(
        r.error.status === 401 || r.error.code === "INVALID_EMAIL_OR_PASSWORD"
          ? "That email and password do not match."
          : r.error.code === "USER_ALREADY_EXISTS" || r.error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
            ? "There is already an account with this email. Sign in instead."
            : known(r.error.message, mode === "signup" ? "Could not create the account. Try again." : "Could not sign in."),
      );
      return;
    }
    if (oauth) return; // the sign-in continues the AI app's connect flow (the auth client redirects)
    router.push(mode === "signup" ? "/new" : home);
    router.refresh();
  };

  const demo = async () => {
    setBusy("demo");
    const r = await startDemo();
    if (!r.ok) {
      setBusy(null);
      if (r.limited) setMode("signup");
      toast.error(t(r.message));
      return;
    }
    router.push("/today");
    router.refresh();
  };

  const createWithPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem("");
    if (!name.trim()) {
      setProblem("Tell us your name first.");
      return;
    }
    setBusy("create-passkey");
    const r = await authClient.passkey.addPasskey({
      name: t(deviceLabel()),
      context: JSON.stringify({ name: name.trim() }),
      createSession: true,
    });
    setBusy(null);
    if (r?.error) {
      setProblem(/cancel|not allowed|timed out|abort/i.test(r.error.message ?? "") ? "The passkey was not created. Try again, or use email below." : known(r.error.message, "Could not create the passkey."));
      return;
    }
    if (oauth) return;
    router.push("/new");
    router.refresh();
  };

  const emailForm = (
    <form onSubmit={submit} className="grid gap-3">
      <div>
        <Label htmlFor="email">{t("Email")}</Label>
        <Input id="email" type="email" autoComplete={mode === "signup" ? "email" : "username"} required value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="password">{t("Password")}</Label>
        <Input
          id="password"
          type="password"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button type="submit" size="lg" variant={mode === "signup" ? "outline" : "primary"} loading={busy === "email"}>
        {mode === "signup" ? t("Create account with email") : t("Sign in")}
      </Button>
    </form>
  );

  return (
    <div lang={lang} className="grid h-dvh overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex h-dvh min-h-0 flex-col px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5 sm:px-12 sm:pt-7">
        <div className="flex shrink-0 items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo size={32} />
            <span className="text-[16px] font-semibold text-ink">{BRAND.name}</span>
          </Link>
          <LangSwitch className="-mr-2.5" />
        </div>
        {/* Auto margins centre it, and on short phones it scrolls from the top instead of being clipped. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto py-5">
          <div className="m-auto w-full max-w-[400px]">
            <h1 className="title">{mode === "signup" ? (kept ? t("Keep your plan") : t("Create your account")) : t("Welcome back")}</h1>
            <p className="mt-3 text-[16px] leading-relaxed text-muted">{mode === "signup" ? (kept ? t("One last step: an account, so your plan is here tomorrow too.") : t("Free. A plan that fits your free time.")) : t("Your sessions are waiting.")}</p>
            {kept && !oauth && (
              <div className="mt-6 flex items-center gap-3.5 rounded-[20px] border border-line bg-surface-2 p-4" data-ai-id="kept-plan">
                <HobbyIcon name={kept.hobby} size="md" />
                <span className="min-w-0">
                  <span className="block break-words text-[15px] font-medium text-ink">{kept.target}</span>
                  <span className="block text-[14px] text-muted">
                    {t(kept.hobby)}, {kept.perWeek} × {kept.minutes} {t("min a week")}
                  </span>
                </span>
              </div>
            )}
            {oauth && (
              <p className="mt-4 rounded-2xl bg-accent-wash px-4 py-3 text-[14px] text-accent-deep">
                {t("Sign in to connect")} <b>{appName || t("your AI app")}</b> {t("to Hobby Lifestyle. You will be asked to allow it next.")}
              </p>
            )}
            <Segmented
              fill
              className="mt-6"
              value={mode}
              onChange={(v) => {
                setMode(v);
                setProblem("");
                setEmailOpen(false);
              }}
              options={[
                { value: "signin", label: t("Sign in") },
                { value: "signup", label: t("Create account") },
              ]}
              layoutId="auth-mode"
            />

            <div className="mt-5 grid gap-2.5">
              {google && (
                <Button
                  variant="outline"
                  size="lg"
                  loading={busy === "google"}
                  onClick={async () => {
                    setBusy("google");
                    await signIn.social({ provider: "google", callbackURL: home, newUserCallbackURL: "/new", errorCallbackURL: "/login?error=google" });
                  }}
                >
                  <GoogleMark /> {t("Continue with Google")}
                </Button>
              )}
              {mode === "signin" && (
                <Button
                  variant="outline"
                  size="lg"
                  loading={busy === "passkey"}
                  onClick={async () => {
                    setBusy("passkey");
                    setProblem("");
                    const r = await authClient.signIn.passkey();
                    setBusy(null);
                    if (r?.error) setProblem("No passkey found for this device. Sign in another way, or create an account with a passkey.");
                    else if (!oauth) {
                      router.push(home);
                      router.refresh();
                    }
                  }}
                >
                  <Fingerprint /> {t("Sign in with a passkey")}
                </Button>
              )}
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {mode === "signup" ? (
                <motion.div key="signup" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease }}>
                  <form onSubmit={createWithPasskey} className="mt-2.5 grid gap-2.5">
                    <Input aria-label={t("Your name")} placeholder={t("Your name")} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="h-12 text-center text-[15px]" />
                    <Button type="submit" size="lg" loading={busy === "create-passkey"}>
                      <Fingerprint /> {t("Create passkey")}
                    </Button>
                    <p className="text-center text-[13px] text-muted">{t("No password to remember: Face ID, Touch ID or your phone.")}</p>
                  </form>
                  <div className="mt-4">
                    {emailOpen ? (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="overflow-hidden">
                        <div className="mb-3 flex items-center gap-3 text-[13px] text-muted">
                          <span className="h-px flex-1 bg-line" /> {t("or with email")} <span className="h-px flex-1 bg-line" />
                        </div>
                        {emailForm}
                      </motion.div>
                    ) : (
                      <button type="button" onClick={() => setEmailOpen(true)} className="w-full py-2.5 text-center text-[14px] text-muted transition hover:text-ink">
                        {t("Use email and password instead")}
                      </button>
                    )}
                  </div>
                </motion.div>
              ) : (
                <motion.div key="signin" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease }}>
                  <div className="my-5 flex items-center gap-3 text-[13px] text-muted">
                    <span className="h-px flex-1 bg-line" /> {t("or with email")} <span className="h-px flex-1 bg-line" />
                  </div>
                  {emailForm}
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {problem && (
                <motion.p role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl bg-red-bg px-4 py-2.5 text-[14px] text-red">
                  {t(problem)}
                </motion.p>
              )}
            </AnimatePresence>

            <button onClick={demo} disabled={busy !== null} hidden={oauth || Boolean(kept)} className="group mx-auto mt-5 flex items-center justify-center gap-2 text-[14px] font-medium text-accent-deep">
              <span className="grid size-7 place-items-center rounded-full bg-accent-wash transition group-hover:bg-accent group-hover:text-on-accent">
                {busy === "demo" ? <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Play className="size-3 fill-current" />}
              </span>
              {t("Just look around: open a demo account")}
            </button>
          </div>
        </div>
        <p className="shrink-0 text-center text-[13px] text-muted">
          {t("By continuing you agree to the")} <Link href="/terms" hrefLang="en" className="underline">{t("terms")}</Link> {t("and")} <Link href="/privacy" hrefLang="en" className="underline">{t("privacy policy")}</Link>.
        </p>
      </div>
      <AuthArt />
    </div>
  );
}

/** What to do next, not just that it failed: an account made with a password is never opened by Google alone. */
function googleProblem(error: string): string {
  if (!error) return "";
  if (/not_linked|unable_to_link/.test(error)) return "This email already has an account with a password. Sign in with the password; then you can connect Google in Connected apps.";
  if (/access_denied/.test(error)) return "You closed the Google window before allowing it. Try again, or sign in another way.";
  return "Google sign-in did not finish. Try again.";
}

/** A label for the passkey in the person's password manager. */
function deviceLabel(): string {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Mac/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "This device";
}

function AuthArt() {
  const t = usePublicT();
  return (
    <div className="relative hidden overflow-hidden bg-ink lg:block">
      <div className="grain absolute inset-0" />
      <motion.div
        className="absolute left-1/2 top-1/2 size-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/25 blur-3xl"
        animate={{ scale: [1, 1.12, 1], opacity: [0.5, 0.8, 0.5] }}
        transition={{ duration: 7, repeat: Infinity }}
      />
      <div className="absolute inset-0 grid place-items-center">
        <div className="relative size-[460px]">
          {[180, 130].map((r, ring) => (
            <motion.div
              key={r}
              className="absolute left-1/2 top-1/2"
              animate={{ rotate: ring ? -360 : 360 }}
              transition={{ duration: ring ? 40 : 60, repeat: Infinity, ease: "linear" }}
            >
              <div className="absolute rounded-full border border-white/10" style={{ width: r * 2, height: r * 2, left: -r, top: -r }} />
              {HOBBIES.slice(ring * 5, ring * 5 + 5).map((h, i) => {
                const a = (i / 5) * Math.PI * 2;
                return (
                  <motion.div
                    key={h.name}
                    className="absolute grid size-14 place-items-center rounded-2xl border border-white/10 bg-white/5 text-white/85 backdrop-blur"
                    style={{ left: Math.round(Math.cos(a) * r - 28), top: Math.round(Math.sin(a) * r - 28) }}
                    animate={{ rotate: ring ? 360 : -360 }}
                    transition={{ duration: ring ? 40 : 60, repeat: Infinity, ease: "linear" }}
                  >
                    <HobbyIcon value={h.icon} size="md" framed={false} className="size-6" />
                  </motion.div>
                );
              })}
            </motion.div>
          ))}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <motion.div className="orb size-28 rounded-full" animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 3, repeat: Infinity }} />
          </div>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 p-12">
        <p className="max-w-md text-balance text-[32px] font-semibold leading-[1.08] tracking-[-0.04em] text-white">{t("Open it, press start, practise. The planning is already done.")}</p>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1C3.4 21.4 7.4 24 12 24Z" />
      <path fill="#FBBC05" d="M5.4 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.6.4-2.4V6.5h-4A12 12 0 0 0 0 12c0 1.9.5 3.8 1.3 5.4l4.1-3Z" />
      <path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4.1 3.1C6.3 6.9 8.9 4.8 12 4.8Z" />
    </svg>
  );
}
