/** Runs once when the server starts: background jobs and the Google Calendar sync worker. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.DISABLE_JOBS === "1") return;
  const { registerCalendarRunner } = await import("./server/google/queue");
  const { syncUser } = await import("./server/google/sync");
  registerCalendarRunner(async (userId) => {
    await syncUser(userId);
  });
  const { startJobs } = await import("./server/jobs");
  startJobs();
}
