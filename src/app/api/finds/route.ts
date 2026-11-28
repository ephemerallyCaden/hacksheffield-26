import { loadCatalogue } from "@/server/catalogue";
import { serverDb } from "@/server/db";
import { handlePostFind } from "@/server/finds";
import { requirePlayer } from "@/server/player";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  // Reject an unauthenticated write before touching the database.
  const caller = requirePlayer(request, { write: true });
  if (caller instanceof Response) return caller;
  const [db, catalogue] = await Promise.all([serverDb(), loadCatalogue()]);
  return handlePostFind(request, { db, catalogue });
}
