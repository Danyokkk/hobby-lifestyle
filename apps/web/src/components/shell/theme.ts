"use client";
import * as React from "react";
import { useDark } from "@/lib/hooks";

export function useTheme() {
  const dark = useDark();
  const toggle = React.useCallback(() => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  }, []);
  return { dark, toggle };
}
