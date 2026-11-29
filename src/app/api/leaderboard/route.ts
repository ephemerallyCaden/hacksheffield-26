import { handleGetLeaderboard, socialDeps } from "@/server/leaderboard";
import { requirePlayer } from "@/server/player";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  // Reject an unauthenticated caller before touching the database.
  const caller = requirePlayer(request, { write: true });
  if (caller instanceof Response) return caller;
  return handleGetLeaderboard(request, await socialDeps());
}
