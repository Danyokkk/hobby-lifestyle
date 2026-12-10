/** Motion tokens shared with the CSS variables in globals.css. */
export const ease = [0.22, 0.7, 0.2, 1] as const;
export const move = [0.4, 0, 0.2, 1] as const;
export const dur = { fast: 0.12, base: 0.2, slow: 0.28 } as const;
export const spring = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 } as const;
export const softSpring = { type: "spring", stiffness: 220, damping: 26 } as const;

export const fadeUp = {
  hidden: { opacity: 0, y: 12, filter: "blur(4px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.42, ease } },
};

export const stagger = (delay = 0.05) => ({
  hidden: {},
  show: { transition: { staggerChildren: delay } },
});
