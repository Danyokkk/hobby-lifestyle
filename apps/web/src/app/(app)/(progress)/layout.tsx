import { ProgressTabs } from "./tabs";

/** "Is it working?": the numbers, the small habits and the board are three sides of one question. */
export default function ProgressLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ProgressTabs />
      {children}
    </>
  );
}
