# Android assets

At prebuild, `plugins/with-android-assets.js` copies every `.onnx` here into the APK's `assets/models/`, where `@reactvision/react-viro-onnx` resolves `model="<name>"` to `models/<name>.onnx`.

## `yoloe-26n-demo.onnx`: the "!" marker detector (#228, #310, #327)
On-device YOLOE model for `<ViroObjectDetector model="yoloe-26n-demo" mode="prompt-free" />` (`@reactvision/react-viro-onnx` 1.1.0). Its 36 classes are baked into the detection head at export time: `traffic cone` and `potted plant` (each a visual and a text prompt), `church` (a visual and a text prompt) and `heritage building` for Sheffield Cathedral, `river`, and 28 general classes that map to no species. The list is `tools/detector/demo-classes.txt`; there's no `rubber duck`.

- Input `images` `[1, 3, 640, 640]`; outputs `output0` `[1, 300, 38]` (end-to-end, NMS baked in) and `output1` `[1, 32, 160, 160]`; opset 19; 11,122,356 bytes.
- SHA-256: `9990c484e29726a86189261dd77bbc134f49d1acb6a9de966f39e7284ddb72a5`

Re-export (changing the classes means re-exporting) and evaluation: `tools/detector/README.md`.

On Windows, keep the venv in a short path: torch's install fails past the 260-character path limit.
