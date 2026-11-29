/** Camera libraries AGENTS.md P2 bans from `mobile/`: a find grabs the AR view with Viro's `takeScreenshot`. */
export const CAMERA_PACKAGES = ["expo-camera", "expo-image-picker", "react-native-vision-camera"] as const;

/** The banned camera packages a `package.json` lists in any of its dependency fields. */
export function findCameraPackages(_manifest: Record<string, unknown>): string[] {
  throw new Error("not implemented");
}
