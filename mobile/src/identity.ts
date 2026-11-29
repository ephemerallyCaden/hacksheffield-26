import { isDeviceId } from "../../contracts/device-id";

/** A persistent key-value store, such as `expo-sqlite/kv-store`. */
export type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

/** Returns `n` cryptographically random bytes. */
export type RandomBytes = (n: number) => Uint8Array;

const DEVICE_ID_KEY = "locals.deviceId";


let warnedMissingSecret = false;

function uuidV4(bytes: Uint8Array): string {
  const b = Array.from(bytes.slice(0, 16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = b.map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function defaultRandomBytes(): Promise<RandomBytes> {
  const { getRandomBytes } = await import("expo-crypto");
  return getRandomBytes;
}

/** The phone's stable device id: a v4 UUID created on first use and kept in `store`. */
export async function getDeviceId(store: KeyValueStore, randomBytes?: RandomBytes): Promise<string> {
  const saved = await readDeviceId(store);
  if (saved) return saved;
  const random = randomBytes ?? (await defaultRandomBytes());
  const id = uuidV4(random(16));
  await store.setItem(DEVICE_ID_KEY, id);
  return id;
}

/** The stored device id the identity headers send, or `null` before the first request makes one; it never makes one. */
export async function readDeviceId(store: KeyValueStore): Promise<string | null> {
  const saved = await store.getItem(DEVICE_ID_KEY);
  return saved && isDeviceId(saved) ? saved : null;
}

/** The Debug panel's "Device id" value (#455): the full id, or "not set yet". */
export function describeDeviceId(id: string | null): string {
  return id ?? "not set yet";
}

/** The shared app secret from `EXPO_PUBLIC_APP_SECRET`, or `undefined` when unset. */
export function appSecret(): string | undefined {
  const secret = process.env.EXPO_PUBLIC_APP_SECRET;
  if (secret) return secret;
  if (!warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn("EXPO_PUBLIC_APP_SECRET is not set; requests will be sent without X-App-Secret");
  }
  return undefined;
}

/** The identity headers every request carries: `X-Device-Id`, and `X-App-Secret` when the secret is set. */
export async function identityHeaders(store: KeyValueStore, randomBytes?: RandomBytes): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "X-Device-Id": await getDeviceId(store, randomBytes) };
  const secret = appSecret();
  if (secret) headers["X-App-Secret"] = secret;
  return headers;
}
