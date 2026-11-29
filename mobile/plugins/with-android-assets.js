const fs = require("node:fs");
const path = require("node:path");
const { withDangerousMod } = require("expo/config-plugins");

/**
 * Copies the ONNX models in `android-assets/` into the APK's `assets/models/` at prebuild,
 * where `@reactvision/react-viro-onnx` resolves `<ViroObjectDetector model="<name>">` to `models/<name>.onnx`.
 */
const withAndroidAssets = (config) =>
  withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const { projectRoot, platformProjectRoot } = modConfig.modRequest;
      const source = path.join(projectRoot, "android-assets");
      const target = path.join(platformProjectRoot, "app", "src", "main", "assets", "models");
      const models = fs.readdirSync(source).filter((name) => name.endsWith(".onnx"));
      if (models.length === 0) throw new Error(`No .onnx model in ${source}`);

      fs.mkdirSync(target, { recursive: true });
      for (const name of models) fs.copyFileSync(path.join(source, name), path.join(target, name));
      return modConfig;
    },
  ]);

module.exports = withAndroidAssets;
