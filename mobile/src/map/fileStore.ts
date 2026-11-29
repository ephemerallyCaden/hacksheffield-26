import { File, Paths } from "expo-file-system";
import type { KeyValueStore } from "./reveal";

const fileFor = (key: string) => new File(Paths.document, `${key}.json`);

/** A key-value store with a file per key in the app's documents, which outlive a restart and stay on the phone. */
export const fileStore: KeyValueStore = {
  async getItem(key) {
    const file = fileFor(key);
    return file.exists ? file.text() : null;
  },
  async setItem(key, value) {
    const file = fileFor(key);
    if (!file.exists) file.create();
    await file.write(value);
  },
};
