"use client";
import { HOBBIES } from "@hobby/config";
import { formatDay } from "@/components/app/session-sheet";
import { useLocale, useT } from "@/lib/i18n-client";
import { useToday } from "@/lib/today-client";
import { addDays, minutesToTime, timeToMinutes } from "@/lib/utils";

/** Our own hobby names are ordinary words inside a sentence; a name somebody typed stays as they wrote it. */
export function useHobbyWord() {
  const t = useT();
  return (hobby: string) => (HOBBIES.some((h) => h.name === hobby) ? t(hobby).toLowerCase() : hobby);
}

export function timeRange(s: { start: string; minutes: number }) {
  return `${s.start}–${minutesToTime(timeToMinutes(s.start) + s.minutes)}`;
}

/** "today", "tomorrow" or "Sunday 27 December". */
export function useDayName() {
  const t = useT();
  const locale = useLocale();
  const today = useToday();
  return (d: string) => (d === today ? t("today") : d === addDays(today, 1) ? t("tomorrow") : formatDay(d, locale));
}
