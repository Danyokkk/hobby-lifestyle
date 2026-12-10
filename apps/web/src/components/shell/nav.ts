import {
  BarChart3,
  CalendarDays,
  Flame,
  Home,
  Plug,
  Sparkles,
  Target,
  Trophy,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** How the icon moves on hover (see AnimatedIcon). */
  motion: "bounce" | "wiggle" | "spin" | "pulse" | "rise" | "tilt";
  mobile?: boolean;
  tour?: string;
};

export const NAV: NavItem[] = [
  { href: "/today", label: "Today", icon: Home, motion: "bounce", mobile: true, tour: "nav-today" },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, motion: "tilt", mobile: true, tour: "nav-calendar" },
  { href: "/goals", label: "Goals", icon: Target, motion: "pulse", mobile: true, tour: "nav-goals" },
  { href: "/habits", label: "Habits", icon: Flame, motion: "wiggle", mobile: true, tour: "nav-habits" },
  { href: "/stats", label: "Stats", icon: BarChart3, motion: "rise", tour: "nav-stats" },
  { href: "/community", label: "Community", icon: Trophy, motion: "bounce" },
  { href: "/connections", label: "Connections", icon: Plug, motion: "wiggle", tour: "nav-connections" },
];

export const NEW_GOAL = { href: "/new", label: "New goal", icon: Sparkles };
