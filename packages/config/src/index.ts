/** Brand and product constants shared by the web app, the database package and the CLI. */
export const BRAND = {
  name: "Hobby Lifestyle",
  short: "Hobby",
  tagline: "Learn any hobby with an AI coach that plans, teaches and keeps you going.",
  url: "https://hobby.daan1k.xyz",
  author: { name: "daan1k", url: "https://daan1k.xyz" },
  accent: "#EE6A35",
  accentDeep: "#D9541E",
} as const;

/** Built-in hobbies with their icon key (see the web app's HobbyIcon) and colour; anyone can also name their own. */
export const HOBBIES = [
  { name: "Guitar", icon: "guitar", color: "#EE6A35" },
  { name: "Running", icon: "running", color: "#16A34A" },
  { name: "Drawing", icon: "drawing", color: "#7C3AED" },
  { name: "Cooking", icon: "cooking", color: "#EAB308" },
  { name: "Piano", icon: "piano", color: "#2563EB" },
  { name: "Photography", icon: "photography", color: "#0EA5E9" },
  { name: "Yoga", icon: "yoga", color: "#DB2777" },
  { name: "Languages", icon: "languages", color: "#14B8A6" },
  { name: "Chess", icon: "chess", color: "#525252" },
  { name: "Pottery", icon: "pottery", color: "#B45309" },
] as const;

export const LEVELS = ["Beginner", "Some experience", "Intermediate", "Advanced"] as const;
export type Level = (typeof LEVELS)[number];

/** XP rules: every finished session, habit tick and streak day adds points; levels grow by 250 XP each. */
export const XP = { session: 40, perMinute: 1, habit: 10, streakDay: 5, goalDone: 300, level: 250 } as const;

export function levelFor(xp: number) {
  const level = Math.floor(xp / XP.level) + 1;
  const into = xp % XP.level;
  return { level, into, next: XP.level, progress: into / XP.level };
}

export function hobbyStyle(name: string) {
  const known = HOBBIES.find((h) => h.name.toLowerCase() === name.trim().toLowerCase());
  if (known) return known;
  const palette = ["#EE6A35", "#16A34A", "#7C3AED", "#2563EB", "#DB2777", "#0EA5E9", "#B45309", "#14B8A6"];
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return { name, icon: "sparkle", color: palette[hash % palette.length] ?? "#EE6A35" };
}
