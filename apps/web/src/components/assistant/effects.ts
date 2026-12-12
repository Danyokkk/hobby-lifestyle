"use client";
import type { CoachEffect } from "@/lib/coach";
import { startTour } from "@/components/tour/bus";
import { queueWizardFill, spotlight, startGuide } from "@/components/guide/bus";
import { setCoach } from "./coach-store";
import { pointAt, startCoachTimer } from "./coach-hands";

type Ctx = { push: (href: string) => void; close: () => void; narrow: boolean };

let spotToken = 0;

/**
 * Carries out one thing the coach asked the browser to do. Returns true when the page data should be
 * refreshed after the answer. On a phone the panel steps aside whenever the screen itself is the answer.
 */
export function runEffect(effect: CoachEffect, ctx: Ctx): boolean {
  switch (effect.kind) {
    case "refresh":
      return true;
    case "navigate":
      ctx.push(effect.href);
      if (ctx.narrow) ctx.close();
      return false;
    case "guide":
      setTimeout(() => {
        ctx.close();
        startGuide(effect.steps);
      }, 700);
      return false;
    case "wizard":
      setTimeout(() => {
        ctx.close();
        queueWizardFill(effect.fill);
        if (window.location.pathname !== "/new") ctx.push("/new");
      }, 700);
      return false;
    case "tour":
      setTimeout(() => {
        ctx.close();
        startTour(effect.name);
      }, 900);
      return false;
    case "highlight": {
      if (ctx.narrow) ctx.close();
      const token = ++spotToken;
      setTimeout(() => spotlight(effect.target, effect.text), ctx.narrow ? 350 : 0);
      setTimeout(() => token === spotToken && spotlight(null), 6500);
      return false;
    }
    case "cursor":
      if (ctx.narrow) ctx.close();
      setTimeout(() => pointAt(effect.target, effect.text), ctx.narrow ? 350 : 0);
      return false;
    case "timer":
      startCoachTimer(effect.minutes, effect.label);
      return false;
    case "propose": {
      setCoach({ proposal: effect.proposal, status: "idle", undo: null });
      const adds = effect.proposal.ops.flatMap((o) => (o.op === "add" ? [o] : []));
      // Several new sessions: show them drawn into the week where they will land.
      if (adds.length >= 2) ctx.push(`/calendar?view=week&date=${adds[0]!.date}`);
      if (ctx.narrow) setTimeout(ctx.close, 500);
      return false;
    }
    case "visual":
    case "choices":
      return false;
  }
}
