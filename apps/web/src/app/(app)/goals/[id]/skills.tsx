"use client";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { goalDetail } from "@/server/data";
import { moveSkillAction } from "@/app/actions";
import { bigCelebration } from "@/lib/celebrate";
import { useSynced } from "@/lib/hooks";
import { useT } from "@/lib/i18n-client";
import { cn } from "@/lib/utils";

type Skill = NonNullable<Awaited<ReturnType<typeof goalDetail>>>["skills"][number];
const STAGES = [
  { key: "todo", label: "Not yet" },
  { key: "practicing", label: "Practising" },
  { key: "mastered", label: "I can do it" },
] as const;

/** What the plan teaches, and where you stand with each part: your own word, one tap. */
export function Skills({ initial }: { initial: Skill[] }) {
  const t = useT();
  const router = useRouter();
  const [skills, setSkills] = useSynced(initial);
  const can = skills.filter((s) => s.stage === "mastered").length;
  const move = async (s: Skill, stage: (typeof STAGES)[number]["key"]) => {
    if (s.stage === stage) return;
    setSkills((list) => list.map((k) => (k.id === s.id ? { ...k, stage } : k)));
    try {
      await moveSkillAction(s.id, stage);
      if (stage === "mastered") {
        bigCelebration();
        toast(t("You can do it: {skill}", { skill: s.title }), { description: "+25 XP" });
      }
      router.refresh();
    } catch {
      setSkills((list) => list.map((k) => (k.id === s.id ? { ...k, stage: s.stage } : k)));
      toast.error(t("That did not work. Try again."));
    }
  };
  if (!skills.length) return <p className="panel px-6 py-12 text-center text-[16px] text-muted">{t("This plan has no skill list.")}</p>;
  return (
    <div className="panel px-4 sm:px-7">
      <p className="border-b border-line py-4 text-[15px] text-muted sm:py-5">{t("You can do {n} of {total}. Mark each one the way it feels today.", { n: can, total: skills.length })}</p>
      <ul className="divide-y divide-line">
        {skills.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 py-3.5">
            <span className="min-w-0 flex-1 basis-56 break-words text-[16px] font-medium text-ink">{s.title}</span>
            <span role="radiogroup" aria-label={s.title} className="inline-flex rounded-full bg-wash p-1 max-sm:w-full">
              {STAGES.map((st) => {
                const on = s.stage === st.key;
                return (
                  <button key={st.key} role="radio" aria-checked={on} onClick={() => void move(s, st.key)} className={cn("h-9 rounded-full px-3.5 text-[13px] font-medium transition max-sm:flex-1 max-sm:px-1", on ? (st.key === "mastered" ? "bg-green text-white dark:text-black" : "bg-surface text-ink shadow-sm") : "text-muted hover:text-ink")}>
                    {t(st.label)}
                  </button>
                );
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
