import "server-only";
import { z } from "zod";
import { isDeviceId } from "../../contracts/device-id";

const optional = z.string().trim().min(1).optional();

const EnvSchema = z.object({
  DEMO_MODE: z.enum(["fixtures"]).optional(),
  DEMO_FORCE_TIER: optional,
  DEMO_DEVICE_ID: z.string().trim().refine(isDeviceId, "must be a UUID").optional(),
  DEMO_RESET_ENABLED: optional,
  DEMO_RESET_DEVICES: z
    .string()
    .transform((list) => list.split(",").map((entry) => entry.trim().toLowerCase()).filter((entry) => entry !== ""))
    .optional(),
  AUTH0_DOMAIN: optional,
  AUTH0_CLIENT_ID: optional,
  AUTH0_CLIENT_SECRET: optional,
  AUTH0_SECRET: optional,
  APP_BASE_URL: optional,
  DATABASE_URL: optional,
  APP_SHARED_SECRET: optional,
  SNAPSHOT_DIR: optional,
});

export type Env = z.infer<typeof EnvSchema>;

/** Where env values come from: `process.env` in the app, a plain object in tests. */
export type EnvSource = Readonly<Record<string, string | undefined>>;

/**
 * The host the running Next.js server is bound to, or null when unknown (no server, e.g. a test or a build).
 * Next.js sets `__NEXT_PRIVATE_ORIGIN` from the socket it is listening on before it loads any app code:
 * https://github.com/vercel/next.js/blob/canary/packages/next/src/server/lib/start-server.ts
 * It is `localhost` for an all-interfaces bind (`-H 0.0.0.0` or no `-H`).
 */
function boundHost(source: EnvSource): string | null {
  const origin = source.__NEXT_PRIVATE_ORIGIN;
  if (!origin) return null;
  try {
    return new URL(origin).hostname;
  } catch {
    return null;
  }
}

/**
 * Reads and validates the server environment. Empty strings count as unset.
 * Throws when a value is malformed, when `DEMO_MODE` is set in a production build (`NODE_ENV=production`), or when
 * `DEMO_MODE` is set and the server isn't bound to 127.0.0.1:
 * the fixture login must never be reachable from another machine (SPEC "Demo login", AGENTS.md C6).
 */
export function loadEnv(source: EnvSource = process.env): Env {
  const present = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ""));
  const parsed = EnvSchema.safeParse(present);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid environment: ${names}. See .env.example.`);
  }
  if (parsed.data.DEMO_MODE) {
    if (source.NODE_ENV === "production") {
      throw new Error(
        "Refusing to start: DEMO_MODE is not allowed in production. Unset DEMO_MODE on the deployed server.",
      );
    }
    const host = boundHost(source);
    if (host !== "127.0.0.1") {
      throw new Error(
        `Refusing to start: DEMO_MODE=${parsed.data.DEMO_MODE} needs the server bound to 127.0.0.1, ` +
          `but it is bound to ${host ?? "an unknown host"}. Use \`npm run dev\`, or unset DEMO_MODE.`,
      );
    }
  }
  return parsed.data;
}

export function isDemoMode(source: EnvSource = process.env): boolean {
  return loadEnv(source).DEMO_MODE === "fixtures";
}
