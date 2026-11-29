import { handleGetMap } from "@/server/map";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return handleGetMap(request);
}
