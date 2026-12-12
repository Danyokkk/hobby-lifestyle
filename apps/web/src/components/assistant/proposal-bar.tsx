"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Loader2, Sparkles, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { applyCoachOpsAction } from "@/app/actions";
import { useT } from "@/lib/i18n-client";
import { ease } from "@/lib/motion";
import { clearCoach, setCoach, useCoach } from "./coach-store";

/**
 * Every change the coach wants to make waits here for the person: Confirm applies it, Cancel drops it,
 * and for a few seconds afterwards Undo puts everything back.
 */
export function ProposalBar() {
  const t = useT();
  const router = useRouter();
  const reduce = useReducedMotion();
  const { proposal, status, undo } = useCoach();
  const confirmRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (proposal && status === "idle") setTimeout(() => confirmRef.current?.focus({ preventScroll: true }), 120);
  }, [proposal, status]);

  // The Undo offer stays for 10 seconds.
  React.useEffect(() => {
    if (status !== "applied") return;
    const id = setTimeout(clearCoach, 10_000);
    return () => clearTimeout(id);
  }, [status]);

  const confirm = async () => {
    if (!proposal) return;
    setCoach({ status: "applying" });
    try {
      const r = await applyCoachOpsAction(proposal.ops);
      setCoach({ status: "applied", undo: r.undo });
      router.refresh();
    } catch {
      setCoach({ status: "idle" });
      toast.error(t("That did not work. Try again."));
    }
  };

  const revert = async () => {
    if (!undo?.length) return clearCoach();
    setCoach({ status: "applying" });
    try {
      await applyCoachOpsAction(undo);
      clearCoach();
      router.refresh();
      toast(t("Undone. Everything is back as it was."));
    } catch {
      setCoach({ status: "applied" });
      toast.error(t("That did not work. Try again."));
    }
  };

  const open = Boolean(proposal);
  return (
    <AnimatePresence>
      {open && proposal && (
        <motion.div
          key={proposal.id}
          role="region"
          aria-label={t("Coach proposal")}
          aria-live="polite"
          data-ai-id="coach-proposal"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
          transition={{ duration: 0.28, ease }}
          className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-[60] mx-auto max-w-[460px] rounded-[22px] border border-line-strong bg-surface p-4 shadow-[var(--shadow-float)] lg:inset-x-auto lg:bottom-6 lg:left-[272px] lg:w-[440px]"
        >
          {status === "applied" ? (
            <div className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-green/15 text-green">
                <Check className="size-4" />
              </span>
              <p className="min-w-0 flex-1 text-[14px] text-ink">{t("Done: {title}", { title: proposal.title })}</p>
              <button onClick={revert} data-ai-id="coach-undo" className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-[13px] font-medium text-ink hover:bg-wash">
                <Undo2 className="size-3.5" /> {t("Undo")}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <span className="orb grid size-8 shrink-0 place-items-center rounded-full">
                  <Sparkles className="size-4 text-white" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-muted">{t("Your coach suggests")}</p>
                  <p className="text-[15px] font-semibold text-ink">{proposal.title}</p>
                  <ul className="mt-1.5 space-y-0.5 text-[13px] text-body">
                    {proposal.lines.slice(0, 5).map((l, i) => (
                      <li key={i} className="wrap-anywhere">{l}</li>
                    ))}
                    {proposal.lines.length > 5 && <li className="text-muted">{t("and {n} more", { n: proposal.lines.length - 5 })}</li>}
                  </ul>
                </div>
                <button onClick={clearCoach} className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink" aria-label={t("Cancel")}>
                  <X className="size-4" />
                </button>
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button onClick={clearCoach} className="rounded-full px-4 py-2 text-[14px] font-medium text-body hover:bg-wash">
                  {t("Cancel")}
                </button>
                <button
                  ref={confirmRef}
                  onClick={confirm}
                  disabled={status === "applying"}
                  data-ai-id="coach-confirm"
                  className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[14px] font-semibold text-on-ink transition disabled:opacity-60"
                >
                  {status === "applying" ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                  {t("Confirm")}
                </button>
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
