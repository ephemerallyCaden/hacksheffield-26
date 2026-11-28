export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return new Response('{"ok":"pong"}', {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function POST(): Promise<Response> {
  return new Response(null, { status: 405, headers: { Allow: "GET" } });
}
