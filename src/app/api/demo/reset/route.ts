import { serverDb } from "@/server/db";
import { demoResetCaller, handlePostDemoReset } from "@/server/demo-reset";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  // Off unless DEMO_RESET_ENABLED=1, and an unauthenticated or unlisted caller is refused before touching the database.
  const caller = demoResetCaller(request);
  if (caller instanceof Response) return caller;
  return handlePostDemoReset(request, { db: await serverDb() });
}
