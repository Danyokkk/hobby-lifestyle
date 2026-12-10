"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Fingerprint, Play } from "lucide-react";
import { toast } from "sonner";
import { BRAND, HOBBIES } from "@hobby/config";
import { authClient, signIn, signUp } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input, Label, Segmented } from "@/components/ui/primitives";
import { Logo } from "@/components/shell/logo";
import { ease } from "@/lib/motion";

export function LoginView({ google, initialMode, error }: { google: boolean; initialMode: "signin" | "signup"; error: string }) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"signin" | "signup">(initialMode);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [problem, setProblem] = React.useState(error ? "Google sign-in did not finish. Try again." : "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem("");
    setBusy("email");
    const r =
      mode === "signup"
        ? await signUp.email({ name: name.trim() || email.split("@")[0]!, email: email.trim(), password })
        : await signIn.email({ email: email.trim(), password });
    setBusy(null);
    if (r.error) {
      setProblem(
        r.error.status === 401 || r.error.code === "INVALID_EMAIL_OR_PASSWORD"
          ? "That email and password do not match."
          : r.error.code === "USER_ALREADY_EXISTS" || r.error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
            ? "There is already an account with this email. Sign in instead."
            : (r.error.message ?? "Could not sign in."),
      );
      return;
    }
    router.push(mode === "signup" ? "/new" : "/today");
    router.refresh();
  };

  const demo = async () => {
    setBusy("demo");
    const res = await fetch("/api/demo", { method: "POST" });
    if (!res.ok) {
      setBusy(null);
      toast.error("The demo could not start. Try again.");
      return;
    }
    router.push("/today");
    router.refresh();
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo size={32} />
          <span className="text-[16px] font-semibold text-ink">{BRAND.name}</span>
        </Link>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-12">
          <motion.h1 className="title" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }}>
            {mode === "signup" ? "Start your hobby" : "Welcome back"}
          </motion.h1>
          <p className="mt-2 text-muted">{mode === "signup" ? "Free. Your coach plans every session." : "Your sessions are waiting."}</p>

          <Segmented
            className="mt-7"
            value={mode}
            onChange={(v) => {
              setMode(v);
              setProblem("");
            }}
            options={[
              { value: "signin", label: "Sign in" },
              { value: "signup", label: "Create account" },
            ]}
            layoutId="auth-mode"
          />

          <div className="mt-6 grid gap-2.5">
            {google && (
              <Button
                variant="outline"
                size="lg"
                loading={busy === "google"}
                onClick={async () => {
                  setBusy("google");
                  await signIn.social({ provider: "google", callbackURL: "/today", newUserCallbackURL: "/new", errorCallbackURL: "/login?error=google" });
                }}
              >
                <GoogleMark /> Continue with Google
              </Button>
            )}
            {mode === "signin" && (
              <Button
                variant="outline"
                size="lg"
                loading={busy === "passkey"}
                onClick={async () => {
                  setBusy("passkey");
                  const r = await authClient.signIn.passkey();
                  setBusy(null);
                  if (r?.error) setProblem("No passkey found for this device. Sign in another way, then add one in Settings.");
                  else {
                    router.push("/today");
                    router.refresh();
                  }
                }}
              >
                <Fingerprint /> Sign in with a passkey
              </Button>
            )}
          </div>

          <div className="my-6 flex items-center gap-3 text-[12px] text-faint">
            <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={submit} className="grid gap-4">
            <AnimatePresence initial={false}>
              {mode === "signup" && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                </motion.div>
              )}
            </AnimatePresence>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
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
            <AnimatePresence>
              {problem && (
                <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl bg-red-bg px-4 py-2.5 text-[14px] text-red">
                  {problem}
                </motion.p>
              )}
            </AnimatePresence>
            <Button type="submit" size="lg" loading={busy === "email"}>
              {mode === "signup" ? "Create account" : "Sign in"}
            </Button>
          </form>

          <button onClick={demo} disabled={busy !== null} className="group mt-6 flex items-center justify-center gap-2 text-[14px] font-medium text-accent-deep">
            <span className="grid size-7 place-items-center rounded-full bg-accent-wash transition group-hover:bg-accent group-hover:text-white">
              {busy === "demo" ? <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Play className="size-3 fill-current" />}
            </span>
            Just look around: open a demo account
          </button>
        </div>
        <p className="text-center text-[12px] text-faint">
          By continuing you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.
        </p>
      </div>

      <AuthArt />
    </div>
  );
}

function AuthArt() {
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
                    className="absolute grid size-14 place-items-center rounded-2xl border border-white/10 bg-white/5 text-[26px] backdrop-blur"
                    style={{ left: Math.round(Math.cos(a) * r - 28), top: Math.round(Math.sin(a) * r - 28) }}
                    animate={{ rotate: ring ? 360 : -360 }}
                    transition={{ duration: ring ? 40 : 60, repeat: Infinity, ease: "linear" }}
                  >
                    {h.emoji}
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
        <p className="max-w-md text-[26px] font-semibold leading-tight tracking-[-0.03em] text-white">
          “It tells me exactly what to practise tonight, and it is already in my calendar.”
        </p>
        <p className="mt-3 text-[14px] text-white/60">How Hobby Lifestyle should feel, every evening.</p>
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
