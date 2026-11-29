import { loadCatalogue } from "@/server/catalogue";
import { serverDb } from "@/server/db";
import { requirePlayer } from "@/server/player";
import { handleGetMe } from "@/server/profile";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  // Reject an unidentified caller before touching the database.
  const caller = requirePlayer(request);
  if (caller instanceof Response) return caller;
  const [db, catalogue] = await Promise.all([serverDb(), loadCatalogue()]);
  return handleGetMe(request, { db, catalogue });
}
