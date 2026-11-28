/** Runs once when the Next.js server starts: a bad environment stops it before it serves a request. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { loadEnv } = await import("@/server/env");
  const env = loadEnv();
  if (env.DEMO_MODE) console.info(`[demo] DEMO_MODE=${env.DEMO_MODE}: serving recorded fixtures`);
}
