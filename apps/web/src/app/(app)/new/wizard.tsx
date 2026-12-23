"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Questions } from "@/components/start/questions";
import type { Slot } from "@/components/start/free-grid";
import { useT } from "@/lib/i18n-client";
import { useClientValue } from "@/lib/hooks";
import type { GoalCheck } from "@/lib/goal-check";
import { forgetChoices, parseChoices, rawChoices } from "@/lib/start-choices";
import { Building } from "./building";

/** Asks the server whether this is a hobby (and a goal) worth a plan. Never blocks when the check itself fails. */
async function askGoalCheck(hobby: string, target?: string): Promise<GoalCheck | null> {
  try {
    const r = await fetch("/api/goal-check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ hobby, target }), signal: AbortSignal.timeout(15_000) });
    return r.ok ? ((await r.json()) as GoalCheck) : null;
  } catch {
    return null;
  }
}

/** A new hobby. Somebody who answered on /start before signing up goes straight to their plan. */
export function NewHobby({ firstName, firstTime, google = false, defaults }: { firstName: string; firstTime: boolean; google?: boolean; defaults?: { minutes: number; freeSlots: Slot[] } }) {
  const t = useT();
  const router = useRouter();
  // Held from the first look: they are deleted once the plan is saved, and that must not bring the questions back.
  const stored = useClientValue(rawChoices, "");
  const [raw, setRaw] = React.useState("");
  if (stored && !raw) setRaw(stored);
  const kept = React.useMemo(() => parseChoices(raw), [raw]);
  return (
    <Questions
      key={kept ? "kept" : "new"}
      kept={kept}
      hello={firstTime ? (firstName ? t("Welcome, {name}. Three short questions.", { name: firstName }) : t("Welcome. Three short questions.")) : undefined}
      note={
        google ? (
          <span className="inline-flex items-start gap-1.5">
            <Check className="mt-0.5 size-4 shrink-0 text-green" aria-hidden /> {t("Google Calendar is connected: sessions keep clear of your appointments.")}
          </span>
        ) : undefined
      }
      defaults={defaults}
      voice
      check={askGoalCheck}
    >
      {(answers, o) => (
        <Building
          answers={answers}
          first={firstTime}
          kept={Boolean(kept)}
          auto={o.auto}
          onSaved={forgetChoices}
          onEdit={() => {
            forgetChoices();
            o.edit();
          }}
          onOpen={(id) => {
            router.push(firstTime ? "/today" : `/goals/${id}?new=1`);
            router.refresh();
          }}
        />
      )}
    </Questions>
  );
}
