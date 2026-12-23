"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, ArchiveRestore, CalendarDays, CalendarPlus, Trash2 } from "lucide-react";
import type { goalDetail, SessionWithGoal } from "@/server/data";
import { archiveGoalAction, deleteGoalAction, restoreGoalAction } from "@/app/actions";
import { PageHeader } from "@/components/app/page";
import { SessionSheet } from "@/components/app/session-sheet";
import { Button } from "@/components/ui/button";
import { HobbyIcon } from "@/components/ui/hobby-icon";
import { Menu, MenuItem, MenuLine } from "@/components/ui/menu";
import { Segmented, Sheet } from "@/components/ui/primitives";
import { useOpenRow } from "@/lib/hooks";
import { useT } from "@/lib/i18n-client";
import { useToday } from "@/lib/today-client";
import { daysBetween } from "@/lib/utils";
import { AddToCalendar } from "./add-to-calendar";
import { Library } from "./library";
import { NextUp } from "./next-up";
import { Path } from "./path";
import { Skills } from "./skills";

type Detail = NonNullable<Awaited<ReturnType<typeof goalDetail>>>;

/** One hobby: what is next, the whole path, what you can do already, and where to learn more. */
export function GoalView({ detail, fresh, google, openCalendar }: { detail: Detail; fresh: boolean; google: boolean; openCalendar: boolean }) {
  const t = useT();
  const router = useRouter();
  const today = useToday();
  const { goal, milestones, sessions, skills } = detail;
  const [tab, setTab] = React.useState<"path" | "skills" | "learn">("path");
  const rows = React.useMemo<SessionWithGoal[]>(() => {
    const g = { hobby: goal.hobby, emoji: goal.emoji, color: goal.color, status: goal.status };
    return sessions.map((s) => ({ s, g }));
  }, [sessions, goal.hobby, goal.emoji, goal.color, goal.status]);
  const [open, setOpen] = useOpenRow(rows);
  const [deleting, setDeleting] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch {
      toast.error(t("That did not work. Try again."));
    } finally {
      setBusy(false);
    }
  };
  // Right after the plan is built (or back from connecting Google): offer to put it in a calendar.
  const [calendarOpen, setCalendarOpen] = React.useState(fresh || openCalendar);
  React.useEffect(() => {
    if (fresh || openCalendar) router.replace(`/goals/${goal.id}`, { scroll: false });
  }, [fresh, openCalendar, goal.id, router]);

  const archived = goal.status !== "active";
  const week = Math.max(1, Math.min(goal.weeks, Math.floor(daysBetween(goal.startDate, today) / 7) + 1));
  const next = rows.find((r) => r.s.status === "planned" && r.s.date >= today) ?? null;
  const done = sessions.filter((s) => s.status === "done").length;
  const missed = sessions.filter((s) => s.status === "planned" && s.date < today).length;

  return (
    <div>
      <PageHeader
        back={{ href: "/goals", label: t("Hobbies") }}
        title={
          <span className="flex items-start gap-4">
            <HobbyIcon name={goal.hobby} value={goal.emoji} size="lg" className="mt-1 max-sm:hidden" />
            <span className="min-w-0 break-words">{goal.target}</span>
          </span>
        }
        subtitle={goal.summary}
        actions={
          archived ? (
            <Button variant="accent" disabled={busy} onClick={() => run(async () => { await restoreGoalAction(goal.id); toast(t("It is back in your plan.")); router.refresh(); })}>
              <ArchiveRestore /> {t("Bring it back")}
            </Button>
          ) : (
            <>
              <Button variant="outline" data-guide="goal-add-calendar" onClick={() => setCalendarOpen(true)}>
                <CalendarPlus /> {t("Add to calendar")}
              </Button>
              <Menu label={t("More")} guide="goal-more">
                <MenuItem icon={CalendarDays} href={`/calendar?view=month&date=${today}`}>
                  {t("See it in the plan")}
                </MenuItem>
                <MenuItem
                  icon={Archive}
                  id="goal-archive"
                  onSelect={() =>
                    void run(async () => {
                      await archiveGoalAction(goal.id);
                      toast(t("Archived. Its sessions left your plan."), { action: { label: t("Undo"), onClick: () => void restoreGoalAction(goal.id).then(() => router.refresh(), () => toast.error(t("Could not undo. Try again."))) } });
                      router.push("/goals");
                    })
                  }
                >
                  {t("Archive")}
                </MenuItem>
                <MenuLine />
                <MenuItem icon={Trash2} id="goal-delete" danger onSelect={() => setDeleting(true)}>
                  {t("Delete")}
                </MenuItem>
              </Menu>
            </>
          )
        }
      />

      {!archived && <NextUp next={next} done={done} total={sessions.length} missed={missed} daysLeft={Math.max(0, daysBetween(today, goal.deadline))} color={goal.color} goalId={goal.id} hobby={goal.hobby} onOpen={setOpen} />}

      <Segmented
        className="mb-5 mt-9 max-sm:flex max-sm:w-full max-sm:[&>button]:flex-auto max-sm:[&>button]:px-2"
        value={tab}
        onChange={setTab}
        layoutId="goal-tab"
        options={[
          { value: "path", label: t("The path") },
          { value: "skills", label: t("Skills") },
          { value: "learn", label: t("Videos and courses") },
        ]}
      />
      {tab === "path" && <Path weeks={milestones} rows={rows} current={week} color={goal.color} onOpen={setOpen} />}
      {tab === "skills" && <Skills initial={skills} />}
      {tab === "learn" && <Library goalId={goal.id} initial={goal.library} ready={Boolean(goal.libraryAt)} week={week} />}

      <SessionSheet row={open} open={!!open} onOpenChange={(v) => !v && setOpen(null)} others={rows} />
      <AddToCalendar open={calendarOpen} onOpenChange={setCalendarOpen} goalId={goal.id} lessons={sessions.filter((s) => s.status === "planned").length} google={google} />
      <Sheet open={deleting} onOpenChange={setDeleting} side="center" title={t("Delete this hobby?")}>
        <p className="text-[15px] leading-relaxed text-body">{t("Its plan, {n} sessions and your notes are gone for good. Archiving keeps everything and only takes it out of your plan.", { n: sessions.length })}</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleting(false)}>
            {t("Keep it")}
          </Button>
          <Button variant="danger" loading={busy} onClick={() => run(async () => { await deleteGoalAction(goal.id); toast(t("Deleted")); router.push("/goals"); })}>
            {t("Delete for good")}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
