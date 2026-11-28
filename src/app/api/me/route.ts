import { loadCatalogue } from "@/server/catalogue";
import { openDatabase, type Db } from "@/server/db";
import { loadEnv } from "@/server/env";
import { requirePlayer } from "@/server/player";
import { handleGetMe } from "@/server/profile";

export const dynamic = "force-dynamic";

let database: Promise<Db> | undefined;

function serverDb(): Promise<Db> {
  database ??= openDatabase({ env: loadEnv() });
  return database;
}

export async function GET(request: Request): Promise<Response> {
  // Reject an unidentified caller before touching the database.
  const caller = requirePlayer(request);
  if (caller instanceof Response) return caller;
  const [db, catalogue] = await Promise.all([serverDb(), loadCatalogue()]);
  return handleGetMe(request, { db, catalogue });
}
