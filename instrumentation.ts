// Runs once when the server starts, before it takes requests (not during
// `next build`). See lib/startup.ts for what is checked and why.
export async function register() {
  // Next compiles this file for the Edge runtime too, where lib/startup can't
  // run; this form of the test is what lets it drop the import there.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { runStartupChecks } = await import("./lib/startup");
    runStartupChecks();
  }
}
