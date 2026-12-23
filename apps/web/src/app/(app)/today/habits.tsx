"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { HabitWithDays } from "@/server/data";
import { toggleHabitAction } from "@/app/actions";
import { CheckBurst } from "@/components/ui/animated-icon";
import { burst, originOf, rewardToast } from "@/lib/celebrate";
import { useSynced } from "@/lib/hooks";
import { useT } from "@/lib/i18n-client";
import { useToday } from "@/lib/today-client";
import { cn } from "@/lib/utils";
import { useSave } from "@/lib/use-save";

/** Two to five minutes between sessions: tick them here, change them in Progress. */
export function SmallHabits({ habits }: { habits: HabitWithDays[] }) {
  const t = useT();
  const router = useRouter();
  const today = useToday();
  const save = useSave();
  const fromServer = React.useMemo(() => Object.fromEntries(habits.map((h) => [h.id, h.days.includes(today)])), [habits, today]);
  const [state, setState] = useSynced(fromServer);
  return (
    <section data-tour="habits" aria-labelledby="habits-title">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 id="habits-title" className="text-[20px] font-semibold tracking-[-0.03em]">
          {t("Small habits")}
        </h2>
        <Link href="/habits" className="tap text-[14px] text-muted transition hover:text-ink">
          {t("Change")}
        </Link>
      </div>
      <div className="card divide-y divide-line px-2">
        {habits.map((h) => {
          const done = state[h.id] ?? false;
          return (
            <button
              key={h.id}
              aria-pressed={done}
              className="flex min-h-14 w-full items-center gap-3.5 px-3 py-3 text-left"
              onClick={async (e) => {
                const el = e.currentTarget.querySelector("span");
                setState((s) => ({ ...s, [h.id]: !done }));
                if (!done) burst(originOf(el), 0.4);
                await save(
                  async () => {
                    const r = await toggleHabitAction(h.id);
                    if (r?.reward) rewardToast(t, r.reward, h.title);
                    router.refresh();
                  },
                  () => setState((s) => ({ ...s, [h.id]: done })),
                );
              }}
            >
              <CheckBurst checked={done} color={h.color} size={26} />
              <span className={cn("min-w-0 flex-1 break-words text-[15px] transition-colors", done ? "text-faint line-through" : "text-ink")}>{h.title}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
