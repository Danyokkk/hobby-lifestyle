"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Timer } from "lucide-react";
import { quickSessionAction } from "@/app/actions";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useT } from "@/lib/i18n-client";

/**
 * "I only have 10 minutes": today's session squeezed into ten minutes, or, with nothing planned today, a fresh
 * ten-minute practice for the goal (added to the plan and opened straight away).
 */
export function TenMinutes({ sessionId, goalId, label, ...props }: { sessionId?: string; goalId?: string; label?: string } & Omit<ButtonProps, "onClick" | "asChild">) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const text = label ?? t("Only have 10 minutes");
  if (sessionId)
    return (
      <Button asChild {...props}>
        <Link href={`/lesson/${sessionId}?quick=10`} data-ai-id="ten-minutes">
          <Timer /> {text}
        </Link>
      </Button>
    );
  return (
    <Button
      {...props}
      data-ai-id="ten-minutes"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await quickSessionAction(goalId);
          if (!r) {
            toast(t("Set a goal first, then ten minutes is one tap away."));
            router.push("/new");
            return;
          }
          router.push(`/lesson/${r.id}`);
        } catch {
          toast.error(t("That did not work. Try again."));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Timer /> {text}
    </Button>
  );
}
