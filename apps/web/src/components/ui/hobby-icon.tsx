import * as React from "react";
import {
  Amphora,
  Bike,
  BookOpen,
  Brush,
  Camera,
  ChefHat,
  ChessKnight,
  CircleCheck,
  Clapperboard,
  Code,
  Coffee,
  Droplet,
  Drum,
  Dumbbell,
  Feather,
  Fish,
  Gamepad2,
  Guitar,
  Hammer,
  Languages,
  MicVocal,
  Mountain,
  Music,
  Music2,
  NotebookPen,
  Palette,
  Pencil,
  Piano,
  Plane,
  Puzzle,
  Scissors,
  Sparkle,
  Sprout,
  Telescope,
  Volleyball,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { iconKey, type IconKey } from "@/lib/icons";

export { HABIT_ICONS, iconKey, type IconKey } from "@/lib/icons";

/**
 * The one place hobbies and habits map to icons. Every icon is a monochrome line icon
 * (Lucide, plus two hand-drawn ones in the same style), drawn in currentColor at stroke 1.5.
 */

type SvgProps = React.SVGProps<SVGSVGElement> & { size?: number | string };

function custom(name: string, children: React.ReactNode) {
  const Icon = React.forwardRef<SVGSVGElement, SvgProps>(function Icon({ size = 24, className, ...rest }, ref) {
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn("lucide", className)}
        {...rest}
      >
        {children}
      </svg>
    );
  });
  Icon.displayName = name;
  return Icon as unknown as LucideIcon;
}

/** A runner mid-stride (Lucide has none). */
export const Runner = custom(
  "Runner",
  <>
    <circle cx="15" cy="4.5" r="1.75" />
    <path d="M13.5 8 11 13.5" />
    <path d="M11 13.5 7.5 15.5 5 15" />
    <path d="M11 13.5l2.5 3-.5 4" />
    <path d="M8 10.5l2.5-2L13.5 8l2.5 2.5 2.5.5" />
  </>,
);

/** A lotus, for yoga and meditation (Lucide has none). */
export const Lotus = custom(
  "Lotus",
  <>
    <path d="M12 19.5c-2.4-1.9-3.5-4.4-3.5-7.2 0-2.6 1.3-4.8 3.5-6.8 2.2 2 3.5 4.2 3.5 6.8 0 2.8-1.1 5.3-3.5 7.2Z" />
    <path d="M12 19.5c-3.9.3-7-1.2-8.8-4.1 1.6-1.1 3.6-1.6 5.6-1.4" />
    <path d="M12 19.5c3.9.3 7-1.2 8.8-4.1-1.6-1.1-3.6-1.6-5.6-1.4" />
  </>,
);

export const ICONS = {
  guitar: Guitar,
  running: Runner,
  drawing: Pencil,
  cooking: ChefHat,
  piano: Piano,
  photography: Camera,
  yoga: Lotus,
  languages: Languages,
  chess: ChessKnight,
  pottery: Amphora,
  singing: MicVocal,
  drums: Drum,
  music: Music,
  dance: Music2,
  painting: Palette,
  calligraphy: Brush,
  writing: Feather,
  reading: BookOpen,
  swimming: Waves,
  cycling: Bike,
  climbing: Mountain,
  fitness: Dumbbell,
  coding: Code,
  gardening: Sprout,
  gaming: Gamepad2,
  sewing: Scissors,
  woodwork: Hammer,
  film: Clapperboard,
  fishing: Fish,
  ball: Volleyball,
  astronomy: Telescope,
  puzzles: Puzzle,
  coffee: Coffee,
  travel: Plane,
  journal: NotebookPen,
  water: Droplet,
  check: CircleCheck,
  sparkle: Sparkle,
} satisfies Record<IconKey, LucideIcon>;

const SIZES = {
  xs: { box: "size-6 rounded-lg", icon: "size-3.5" },
  sm: { box: "size-8 rounded-[10px]", icon: "size-4" },
  md: { box: "size-10 rounded-xl", icon: "size-5" },
  lg: { box: "size-12 rounded-2xl", icon: "size-6" },
  xl: { box: "size-16 rounded-[20px]", icon: "size-8" },
} as const;

/**
 * A hobby or habit icon in its refined container: hairline border, soft surface, rounded-xl.
 * Decorative by default (aria-hidden); pass `label` when the icon is the only content.
 */
export function HobbyIcon({
  name,
  value,
  size = "md",
  framed = true,
  label,
  className,
}: {
  name?: string | null;
  value?: string | null;
  size?: keyof typeof SIZES;
  framed?: boolean;
  label?: string;
  className?: string;
}) {
  const Icon = ICONS[iconKey(value, name)];
  const s = SIZES[size];
  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true as const };
  if (!framed) return <Icon className={cn(s.icon, "shrink-0", className)} strokeWidth={1.5} {...a11y} />;
  return (
    <span {...a11y} className={cn("icon-frame inline-grid shrink-0 place-items-center", s.box, className)}>
      <Icon className={s.icon} strokeWidth={1.5} aria-hidden />
    </span>
  );
}
