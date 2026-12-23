import { ChartNoAxesColumn, CalendarDays, Plug, Settings, Sun, Shapes, type LucideIcon } from "lucide-react";

export type Place = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** The coach and its guides point at a place by this name. */
  id: string;
  /** Pages that belong to this place: it stays marked while one of them is open. */
  also?: string[];
};

/** The four places, each answering one question: what now, when, where to, is it working (docs/product-strategy.md). */
export const PLACES: Place[] = [
  { href: "/today", label: "Today", icon: Sun, id: "nav-today" },
  { href: "/calendar", label: "Plan", icon: CalendarDays, id: "nav-calendar" },
  { href: "/goals", label: "Hobbies", icon: Shapes, id: "nav-goals", also: ["/new"] },
  { href: "/stats", label: "Progress", icon: ChartNoAxesColumn, id: "nav-stats", also: ["/habits", "/community"] },
];

/** Behind the person's picture: set once, rarely needed. */
export const MENU: Omit<Place, "also">[] = [
  { href: "/settings", label: "Settings", icon: Settings, id: "nav-settings" },
  { href: "/connections", label: "Connected apps", icon: Plug, id: "nav-connections" },
];

export const isPlace = (p: Place, pathname: string) => [p.href, ...(p.also ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
