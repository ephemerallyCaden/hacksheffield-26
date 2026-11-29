import { handleGetPublicProfile, socialDeps } from "@/server/leaderboard";
import { requirePlayer } from "@/server/player";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ playerId: string }> }): Promise<Response> {
  // Reject an unauthenticated caller before touching the database.
  const caller = requirePlayer(request, { write: true });
  if (caller instanceof Response) return caller;
  const { playerId } = await params;
  return handleGetPublicProfile(request, playerId, await socialDeps());
}
