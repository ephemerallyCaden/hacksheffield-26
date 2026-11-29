import { defineConfig, globalIgnores } from "eslint/config";
import expoConfig from "eslint-config-expo/flat.js";

// AGENTS.md P2: a find grabs the AR view in place. Same list as CAMERA_PACKAGES in src/no-camera.ts.
const CAMERA_PACKAGES = ["expo-camera", "expo-image-picker", "react-native-vision-camera"];
const CAMERA_MESSAGE =
  "AGENTS.md P2 (Interact, never the camera app): don't add a camera library; grab the AR view with Viro's takeScreenshot.";

export default defineConfig([
  expoConfig,
  globalIgnores(["dist/**", ".expo/**", "android/**"]),
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: CAMERA_PACKAGES.map((name) => ({ name, message: CAMERA_MESSAGE })),
          patterns: [{ group: CAMERA_PACKAGES.map((name) => `${name}/*`), message: CAMERA_MESSAGE }],
        },
      ],
    },
  },
]);
