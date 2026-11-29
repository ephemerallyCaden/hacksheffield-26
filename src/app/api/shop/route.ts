import { serverDb } from "@/server/db";
import { requirePlayer } from "@/server/player";
import { handleGetShop, loadShops } from "@/server/shop";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  // Reject an unidentified caller before touching the database.
  const caller = requirePlayer(request);
  if (caller instanceof Response) return caller;
  const [db, shops] = await Promise.all([serverDb(), loadShops()]);
  return handleGetShop(request, { db, shops });
}
