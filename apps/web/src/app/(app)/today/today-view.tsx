"use client";
import type { dashboard, SessionWithGoal } from "@/server/data";
import { Dawn } from "@/components/app/page";
import { SessionSheet } from "@/components/app/session-sheet";
import { useOpenRow } from "@/lib/hooks";
import { FirstSteps } from "./first-steps";
import { SmallHabits } from "./habits";
import { CoachLine, MovedNotice } from "./notices";
import { Now } from "./now";
import { Week } from "./week";

type Data = Awaited<ReturnType<typeof dashboard>>;

/** "What do I do now?" and nothing else: the session, the week around it, and today's small habits. */
export function TodayView({ data, firstName }: { data: Data; firstName: string }) {
  const [open, setOpen] = useOpenRow<SessionWithGoal>(data.weekRows, data.today, [data.next], data.moved);
  const session = data.today.filter((r) => r.s.status === "planned").sort((a, b) => a.s.start.localeCompare(b.s.start))[0] ?? null;
  const doneToday = data.today.some((r) => r.s.status === "done");
  const done = data.goals.reduce((n, g) => n + g.done, 0);
  const first = data.goals[0]?.goal;
  const beginning = Boolean(first) && done < 3;
  // Only notes with something to do; today's session and the streak are already the headline.
  const note = beginning ? undefined : data.notes.find((n) => n.action && n.kind !== "missed" && !(n.kind === "streak" && (session || doneToday)));

  return (
    <>
      <Dawn />
      <Now session={session} next={data.next} doneToday={doneToday} hasHobby={data.goals.length > 0} away={data.away} firstName={firstName} onOpen={setOpen} />
      <MovedNotice rows={data.moved} onOpen={setOpen} />
      {data.goals.length > 0 && <Week rows={data.weekRows} coming={data.upNext.filter((r) => r.s.id !== session?.s.id).slice(0, 3)} onOpen={setOpen} />}
      <div className="mt-9 grid gap-x-8 gap-y-9 empty:hidden md:grid-cols-2">
        {beginning && first && <FirstSteps practised={done > 0} calendar={data.calendar} habit={data.habits[0] ? { title: data.habits[0].title, done: data.habits.some((h) => h.days.length > 0) } : null} goalId={first.id} sessionId={(session ?? data.next)?.s.id} />}
        {data.habits.length > 0 && <SmallHabits habits={data.habits} />}
        {note && <CoachLine note={note} />}
      </div>
      <SessionSheet row={open} open={!!open} onOpenChange={(v) => !v && setOpen(null)} others={[...data.weekRows, ...data.upNext]} />
    </>
  );
}
