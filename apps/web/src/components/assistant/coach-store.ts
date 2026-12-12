"use client";
import * as React from "react";
import type { CoachOp, Proposal } from "@/lib/coach";

/** The coach's pending change, shared by the Confirm bar and the planner (which draws it as ghost blocks). */
type State = { proposal: Proposal | null; status: "idle" | "applying" | "applied"; undo: CoachOp[] | null };
const EMPTY: State = { proposal: null, status: "idle", undo: null };
let state: State = EMPTY;
const subs = new Set<() => void>();

export function setCoach(patch: Partial<State>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}
export function clearCoach() {
  setCoach(EMPTY);
}
export function useCoach(): State {
  return React.useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
    () => EMPTY,
  );
}
