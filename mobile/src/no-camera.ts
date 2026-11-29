/**
 * Camera libraries AGENTS.md P2 bans from `mobile/`: a find grabs the AR view with Viro's `takeScreenshot`.
 * `mobile/eslint.config.mjs` keeps the same list for its `no-restricted-imports` rule.
 */
export const CAMERA_PACKAGES = ["expo-camera", "expo-image-picker", "react-native-vision-camera"] as const;

const DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];

/** The banned camera packages a `package.json` lists in any of its dependency fields. */
export function findCameraPackages(manifest: Record<string, unknown>): string[] {
  const listed = new Set<string>();
  for (const field of DEPENDENCY_FIELDS) {
    const deps = manifest[field];
    if (deps && typeof deps === "object") for (const name of Object.keys(deps)) listed.add(name);
  }
  return CAMERA_PACKAGES.filter((pkg) => listed.has(pkg));
}
