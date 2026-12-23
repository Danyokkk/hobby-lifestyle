"use client";
import * as React from "react";
import { toast } from "sonner";
import { useT } from "./i18n-client";

/**
 * Runs a save that is already visible on screen. When it does not get through (no connection, or the page is left
 * at once), `undo` puts the screen back and the person is told, instead of being shown something that is not saved.
 */
export function useSave() {
  const t = useT();
  return React.useCallback(
    async (work: () => Promise<unknown>, undo?: () => void) => {
      try {
        await work();
        return true;
      } catch {
        undo?.();
        toast.error(t("Could not save. Try again."));
        return false;
      }
    },
    [t],
  );
}
