import { serverDb } from "@/server/db";
import { requirePlayer } from "@/server/player";
import { handlePostPurchase, loadShops } from "@/server/shop";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  // Reject an unauthenticated write before touching the database.
  const caller = requirePlayer(request, { write: true });
  if (caller instanceof Response) return caller;
  const [db, shops] = await Promise.all([serverDb(), loadShops()]);
  return handlePostPurchase(request, { db, shops });
}
