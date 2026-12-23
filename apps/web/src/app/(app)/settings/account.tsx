"use client";
import * as React from "react";
import { Download, KeyRound, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { forgetDevice } from "@/lib/device-data";
import { useT } from "@/lib/i18n-client";
import { Button } from "@/components/ui/button";
import { Input, Label, Sheet } from "@/components/ui/primitives";
import { deleteAccountAction } from "./actions";

/** Settings → Sign-in: a new password (only for accounts that have one) and signing out everywhere else. */
export function SignInSafety({ hasPassword }: { hasPassword: boolean }) {
  const t = useT();
  const [open, setOpen] = React.useState(false);
  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [busy, setBusy] = React.useState<"password" | "others" | null>(null);
  const [problem, setProblem] = React.useState("");

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem("");
    setBusy("password");
    const r = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
    setBusy(null);
    if (r.error) {
      setProblem(
        r.error.code === "INVALID_PASSWORD" ? t("The current password is not right.") : r.error.status === 429 ? t("Too many tries. Wait a minute and try again.") : t("Could not change the password. Try again."),
      );
      return;
    }
    setOpen(false);
    setCurrent("");
    setNext("");
    toast(t("Password changed"), { description: t("Your other devices are signed out.") });
  };

  const signOutOthers = async () => {
    setBusy("others");
    const r = await authClient.revokeOtherSessions();
    setBusy(null);
    if (r.error) toast.error(t("Could not save. Try again."));
    else toast(t("Your other devices are signed out."), { description: t("They can stay open for up to 5 minutes.") });
  };

  return (
    <>
      <div className="mt-2 flex flex-wrap gap-2">
        {hasPassword && (
          <Button variant="outline" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <KeyRound /> {t("Change password")}
          </Button>
        )}
        <Button variant="outline" loading={busy === "others"} onClick={signOutOthers}>
          <LogOut /> {t("Sign out other devices")}
        </Button>
      </div>
      {hasPassword && open && (
        <form onSubmit={change} className="mt-4 grid max-w-md gap-3 rounded-2xl border border-line p-4">
          <div>
            <Label htmlFor="current-password">{t("Current password")}</Label>
            <Input id="current-password" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="new-password">{t("New password (8 characters or more)")}</Label>
            <Input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
          </div>
          {problem && <p role="alert" className="text-[14px] text-red">{problem}</p>}
          <Button type="submit" className="justify-self-start" loading={busy === "password"}>
            {t("Save the new password")}
          </Button>
        </form>
      )}
    </>
  );
}

/** Settings → Delete account: says what goes, offers a copy first, and asks for proof that it is really them. */
export function DeleteAccount({ hasPassword, hasGoogle }: { hasPassword: boolean; hasGoogle: boolean }) {
  const t = useT();
  const word = t("delete");
  const [open, setOpen] = React.useState(false);
  const [proof, setProof] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState("");
  const ready = hasPassword ? proof.length > 0 : proof.trim().toLowerCase() === word.toLowerCase();

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setProblem("");
    setBusy(true);
    const r = await deleteAccountAction(hasPassword ? { password: proof } : {}).catch(() => ({ ok: false as const, reason: "failed" as const }));
    if (r.ok) {
      forgetDevice();
      window.location.replace("/");
      return;
    }
    setBusy(false);
    setProblem(
      r.reason === "password"
        ? t("That password is not right.")
        : r.reason === "sign-in-again"
          ? t("For your safety, sign out, sign in again and then delete the account.")
          : r.reason === "too-many"
            ? t("Too many tries. Wait 10 minutes and try again.")
            : t("The account was not deleted. Try again."),
    );
  };

  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        <Trash2 /> {t("Delete my account")}
      </Button>
      <Sheet
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          setProof("");
          setProblem("");
        }}
        side="center"
        title={t("Delete your account?")}
        description={t("This cannot be undone.")}
      >
        <form onSubmit={remove} className="grid gap-4 text-[15px] text-body">
          <p>{t("Your goals, sessions, habits, notes, XP, chats, notifications and sign-ins are deleted straight away.")}</p>
          {hasGoogle && <p>{t("The app also gives back its access to your Google account. A calendar it made stays in Google Calendar: you can delete it there.")}</p>}
          <Button variant="outline" className="justify-self-start" asChild>
            <a href="/api/export" download>
              <Download /> {t("Download my data")}
            </a>
          </Button>
          <div>
            <Label htmlFor="delete-proof">{hasPassword ? t("Your password") : t("Type “{word}” to confirm", { word })}</Label>
            <Input id="delete-proof" type={hasPassword ? "password" : "text"} autoComplete={hasPassword ? "current-password" : "off"} value={proof} onChange={(e) => setProof(e.target.value)} />
          </div>
          {problem && <p role="alert" className="text-[14px] text-red">{problem}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)} type="button">
              {t("Keep my account")}
            </Button>
            <Button variant="danger" type="submit" disabled={!ready} loading={busy}>
              {t("Delete for good")}
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
