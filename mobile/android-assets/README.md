# Android assets

At prebuild, `plugins/with-android-assets.js` copies every `.onnx` here into the APK's `assets/models/`, where `@reactvision/react-viro-onnx` resolves `model="<name>"` to `models/<name>.onnx`.

## `yoloe-26n-demo.onnx`: the "!" marker detector (#228)
On-device YOLOE model for `<ViroObjectDetector model="yoloe-26n-demo" mode="prompt-free" />` (`@reactvision/react-viro-onnx` 1.1.0). Its 33 classes are baked into the detection head at export time: `traffic cone` (a visual prompt of the real cone), `potted plant`, and 31 general classes that map to no species. The list is `tools/detector/demo-classes.txt`; there's no `rubber duck`.

- Input `images` `[1, 3, 640, 640]`; outputs `output0` `[1, 300, 38]` (end-to-end, NMS baked in) and `output1` `[1, 32, 160, 160]`; opset 19; 11,119,386 bytes.
- SHA-256: `26d47b48a3eee1bb8a5399829eae4b6fbf4e66a3257993bbf98ac71ff9cd1d14`

Re-export (changing the classes means re-exporting) and evaluation: `tools/detector/README.md`.

On Windows, keep the venv in a short path: torch's install fails past the 260-character path limit.
