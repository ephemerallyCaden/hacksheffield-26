import { registerRootComponent } from "expo";
import { ViroONNX } from "@reactvision/react-viro-onnx";
import { App } from "./App";

// Constructs the lazily created native module, which registers ViroObjectDetector's ONNX provider (#173).
ViroONNX.getVersion();

registerRootComponent(App);
