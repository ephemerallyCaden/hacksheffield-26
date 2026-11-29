import path from "node:path";
import metroConfig from "expo/metro-config";

const projectRoot = import.meta.dirname;
const repositoryRoot = path.resolve(projectRoot, "..");
const config = metroConfig.getDefaultConfig(projectRoot);

config.watchFolders = [...new Set([...config.watchFolders, repositoryRoot])];
config.resolver.nodeModulesPaths = [
  ...new Set([...config.resolver.nodeModulesPaths, path.join(projectRoot, "node_modules")]),
];
config.resolver.assetExts = [...new Set([...config.resolver.assetExts, "glb", "ogg"])];

export default config;
