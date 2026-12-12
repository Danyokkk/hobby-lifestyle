import type { IconKey } from "./icons";

/**
 * Tiny habits per hobby: so small there is no excuse to skip them (two minutes, one page, one sketch).
 * They keep a hobby alive between sessions; the Habits page offers the ones for your own hobbies first.
 */
const BY_HOBBY: Record<string, [string, IconKey][]> = {
  guitar: [["2 minutes of chord changes", "guitar"], ["Play one song you know", "guitar"], ["Tune the guitar", "guitar"]],
  piano: [["2 minutes of scales", "piano"], ["Play one piece you know", "piano"], ["Sight-read 4 bars", "piano"]],
  running: [["Lay out running clothes", "running"], ["5-minute walk or jog", "running"], ["2 minutes of stretching", "yoga"]],
  drawing: [["One 2-minute sketch", "drawing"], ["Draw one object near you", "drawing"], ["Look at one artwork closely", "drawing"]],
  cooking: [["Read one recipe", "cooking"], ["Practise knife cuts for 3 minutes", "cooking"], ["Taste and season one dish", "cooking"]],
  photography: [["Take one photo with intent", "photography"], ["Look at your best photo of the week", "photography"], ["Try one new angle", "photography"]],
  yoga: [["One sun salutation", "yoga"], ["2 minutes of breathing", "yoga"], ["Hold one pose for a minute", "yoga"]],
  languages: [["5 flashcards", "languages"], ["Say one sentence out loud", "languages"], ["Listen for 3 minutes", "languages"]],
  chess: [["Solve one puzzle", "chess"], ["Review one game move", "chess"], ["Learn one opening move", "chess"]],
  pottery: [["Wedge clay for 3 minutes", "pottery"], ["Sketch one pot idea", "pottery"], ["Look at one maker's work", "pottery"]],
};
const ANY: [string, IconKey][] = [["Read one page", "reading"], ["2 minutes of practice", "check"], ["Write one line about today's practice", "check"]];

export function tinyHabits(hobbies: string[], existing: string[], max = 4): { title: string; icon: IconKey }[] {
  const have = new Set(existing.map((x) => x.trim().toLowerCase()));
  const out: { title: string; icon: IconKey }[] = [];
  for (const [title, icon] of [...hobbies.flatMap((h) => BY_HOBBY[h.trim().toLowerCase()] ?? []), ...ANY]) {
    if (out.length >= max) break;
    if (!have.has(title.toLowerCase()) && !out.some((o) => o.title === title)) out.push({ title, icon });
  }
  return out;
}
