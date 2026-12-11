"use client";
import * as React from "react";
import { isoDate } from "./utils";

/**
 * The person's own date, decided once on the server from their time zone. Client components read it instead
 * of the device clock while rendering, so the server and the browser always agree on which day it is.
 */
const TodayContext = React.createContext<string | null>(null);

export function TodayProvider({ today, children }: { today: string; children: React.ReactNode }) {
  return <TodayContext.Provider value={today}>{children}</TodayContext.Provider>;
}

export function useToday(): string {
  return React.useContext(TodayContext) ?? isoDate();
}
