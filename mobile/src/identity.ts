/** A persistent key-value store, such as `expo-sqlite/kv-store`. */
export type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

/** Returns `n` cryptographically random bytes. */
export type RandomBytes = (n: number) => Uint8Array;

/** The phone's stable device id: a v4 UUID created on first use and kept in `store`. */
export async function getDeviceId(store: KeyValueStore, randomBytes?: RandomBytes): Promise<string> {
  void store;
  void randomBytes;
  throw new Error("not implemented");
}

/** The shared app secret from `EXPO_PUBLIC_APP_SECRET`, or `undefined` when unset. */
export function appSecret(): string | undefined {
  throw new Error("not implemented");
}

/** The identity headers every request carries: `X-Device-Id`, and `X-App-Secret` when the secret is set. */
export async function identityHeaders(store: KeyValueStore, randomBytes?: RandomBytes): Promise<Record<string, string>> {
  void store;
  void randomBytes;
  throw new Error("not implemented");
}
