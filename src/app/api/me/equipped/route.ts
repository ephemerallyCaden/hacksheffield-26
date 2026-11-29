import { serverDb } from "@/server/db";
import { requirePlayer } from "@/server/player";
import { handlePutEquipped, loadShops } from "@/server/shop";

export const dynamic = "force-dynamic";

export async function PUT(request: Request): Promise<Response> {
  // Reject an unauthenticated write before touching the database.
  const caller = requirePlayer(request, { write: true });
  if (caller instanceof Response) return caller;
  const [db, shops] = await Promise.all([serverDb(), loadShops()]);
  return handlePutEquipped(request, { db, shops });
}
