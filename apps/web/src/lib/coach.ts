/**
 * Shared between the coach's server and its hands in the browser: the changes it can propose and the
 * effects it can show. Nothing here runs anything; data changes go through a server action after Confirm.
 */

export type CoachOp =
  | { op: "add"; goalId: string; date: string; start: string; minutes: number; title: string; hobby?: string; icon?: string }
  | { op: "move"; id: string; date: string; start: string; title: string; fromDate: string; fromStart: string }
  | { op: "skip"; id: string; title: string }
  | { op: "done"; id: string; title: string }
  | { op: "habit"; title: string; icon: string; perWeek: number }
  // Only as undo of the above.
  | { op: "delete"; id: string; title: string }
  | { op: "reopen"; id: string; title: string }
  | { op: "unhabit"; id: string; title: string };

export type Proposal = {
  id: string;
  /** "Add 3 sessions to Guitar" */
  title: string;
  /** One line per change, ready to show. */
  lines: string[];
  ops: CoachOp[];
};

export type GuideStepFx = { path?: string; target: string; text: string };
export type WizardFillFx = { hobby: string; target: string; level: string; weeks: number; minutes: number; perWeek: number; build: boolean };

export type Visual =
  | { kind: "metronome"; title: string; bpm: number; beats: number }
  | { kind: "breathing"; title: string; inhale: number; hold: number; exhale: number; rounds: number }
  | { kind: "timer"; title: string; work: number; rest: number; rounds: number }
  | { kind: "checklist"; title: string; items: string[] }
  | { kind: "video"; title: string; url: string };

export type CoachEffect =
  | { kind: "visual"; visual: Visual }
  | { kind: "navigate"; href: string }
  | { kind: "tour"; name: string }
  | { kind: "refresh" }
  | { kind: "guide"; steps: GuideStepFx[] }
  | { kind: "wizard"; fill: WizardFillFx }
  | { kind: "highlight"; target: string; text?: string }
  | { kind: "cursor"; target: string; text?: string }
  | { kind: "timer"; minutes: number; label: string }
  | { kind: "propose"; proposal: Proposal }
  /** A question from the coach with tappable answers; tapping one sends it as the person's reply. */
  | { kind: "choices"; options: string[] };

/** Session lengths the New goal form offers (the coach snaps to the nearest). */
export const WIZARD_MINUTES = [15, 20, 25, 30, 45, 60] as const;
export const nearestMinutes = (want: number) => WIZARD_MINUTES.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));

/** Links the coach may show as links: video sites and this app. Anything else is shown as plain text. */
const LINK_HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "hobby.daan1k.xyz"];
export function isShownLink(url: string, extra: string[] = []): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.replace(/^www\.|^m\./, "");
    return [...LINK_HOSTS, ...extra].some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}
