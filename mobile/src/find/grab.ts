import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { screenshotUri, snapshotSize } from "./snapshot";

/** A resized snapshot, ready to upload and to show in the develop print. */
export type Snapshot = { uri: string; width: number; height: number; bytes: number };

/** The part of `arSceneNavigator` a grab needs. */
type Grabber = { takeScreenshot(fileName: string, saveToCameraRoll: boolean): Promise<unknown> };

/** The server refuses a snapshot over 1 MB with a 413 (`src/server/finds.ts`). */
const MAX_BYTES = 1024 * 1024;

/** JPEG 0.85 first (SPEC.md → AR); a lower quality only if a grab ever comes out over 1 MB. */
const QUALITIES = [0.85, 0.6];

/**
 * Grabs the running AR view in place with Viro's `takeScreenshot` (P2: never the camera app), then resizes it to
 * 1024 px on its longest side as a JPEG under 1 MB. The full-size grab is deleted. Resolves `null` if any step fails.
 */
export async function grabSnapshot(grabber: Grabber, name: string): Promise<Snapshot | null> {
  let grabbed: string | null = null;
  try {
    const result = await grabber.takeScreenshot(name, false);
    grabbed = screenshotUri(result);
    if (!grabbed) {
      console.warn(`AR-FIND takeScreenshot failed: ${JSON.stringify(result)}`);
      return null;
    }
    const source = await ImageManipulator.manipulate(grabbed).renderAsync();
    const size = snapshotSize(source);
    const image = await ImageManipulator.manipulate(source).resize(size).renderAsync();
    for (const compress of QUALITIES) {
      const saved = await image.saveAsync({ compress, format: SaveFormat.JPEG });
      const bytes = new File(saved.uri).size;
      console.log(`AR-FIND snapshot ${source.width}x${source.height} -> ${saved.width}x${saved.height} JPEG ${compress}: ${bytes} bytes`);
      if (bytes <= MAX_BYTES) return { uri: saved.uri, width: saved.width, height: saved.height, bytes };
    }
    console.warn("AR-FIND snapshot is still over 1 MB at the lowest quality");
    return null;
  } catch (error) {
    console.warn(`AR-FIND snapshot failed: ${String(error)}`);
    return null;
  } finally {
    if (grabbed) {
      try {
        new File(grabbed).delete();
      } catch (error) {
        console.warn(`AR-FIND could not delete the full-size grab: ${String(error)}`);
      }
    }
  }
}
