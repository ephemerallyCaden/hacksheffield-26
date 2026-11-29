import type { z } from "zod";
import { identityHeaders } from "../identity";
import type { ApiClient } from "./client";

/** The ways a call to the API can fail, as `fetchProfile` reports them. */
export type ApiError =
  | { kind: "unauthorized" }
  | { kind: "server"; status: number }
  | { kind: "timeout" }
  | { kind: "network" }
  | { kind: "invalid" };

/** What a request came back with: the validated answer, the one `expected` status (unread), or how it failed. */
export type ApiAnswer<T> = { kind: "ok"; data: T } | { kind: "expected" } | ApiError;

/** Each call's timeout, as `fetchProfile`'s. */
const REQUEST_TIMEOUT_MS = 10_000;

/**
 * One request with the device's identity headers, a JSON body when given, and a 10 s timeout, its failures mapped
 * like `fetchProfile`'s and logged under `what`. The `expected` status comes back as itself; any other answer must be
 * 2xx JSON that passes `schema`. Never throws.
 */
export async function request<T>(
  client: ApiClient,
  what: string,
  path: string,
  init: { method: string; body?: unknown; expected?: number },
  schema: z.ZodType<T>,
): Promise<ApiAnswer<T>> {
  const headers = await identityHeaders(client.store);
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  let status: number;
  let body: string;
  try {
    const res = await client.fetch(`${client.baseUrl}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
    status = res.status;
    body = await res.text();
  } catch (error) {
    if (timedOut) {
      console.warn(`${what} got no answer within ${REQUEST_TIMEOUT_MS / 1000} s`);
      return { kind: "timeout" };
    }
    console.warn(`${what} failed (${error instanceof Error ? error.message : String(error)})`);
    return { kind: "network" };
  } finally {
    clearTimeout(timer);
  }

  if (status === init.expected) return { kind: "expected" };
  if (status === 401) {
    console.error(`${what} rejected (401): check X-Device-Id and APP_SHARED_SECRET`);
    return { kind: "unauthorized" };
  }
  if (status < 200 || status >= 300) {
    console.warn(`${what} got ${status}`);
    return { kind: "server", status };
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    console.warn(`${what} answer was not JSON`);
    return { kind: "invalid" };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    console.warn(`${what} answer failed validation (${parsed.error.message})`);
    return { kind: "invalid" };
  }
  return { kind: "ok", data: parsed.data };
}
