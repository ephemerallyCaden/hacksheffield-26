import type { KeyValueStore } from "../identity";

/** Where and how the app reaches the Next.js API; shared by every API call (`POST /api/finds`, `GET /api/me`). */
export type ApiClient = {
  /** The API origin, e.g. `http://127.0.0.1:3000` over `adb reverse` in phase 1. */
  baseUrl: string;
  fetch: typeof fetch;
  /** The app's persistent key-value store: the device id sent as `X-Device-Id`, and cached answers. */
  store: KeyValueStore;
};
