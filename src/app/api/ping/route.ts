export const dynamic = "force-dynamic";

/** A route handler as Next calls it, with the request; ping answers the same whatever it asks. */
type Handler = (request: Request) => Promise<Response>;

export const GET: Handler = async () =>
  new Response('{"ok":"pong"}', {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const POST: Handler = async () => new Response(null, { status: 405, headers: { Allow: "GET" } });
