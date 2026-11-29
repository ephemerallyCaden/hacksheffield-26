# Android assets

At prebuild, `plugins/with-android-assets.js` copies every `.onnx` here into the APK's `assets/models/`, where `@reactvision/react-viro-onnx` resolves `model="<name>"` to `models/<name>.onnx`.

## `yoloe-26n-text.onnx`: the "!" marker detector (#8)
On-device YOLOE model for `<ViroObjectDetector model="yoloe-26n-text" mode="prompt-free" />` (`@reactvision/react-viro-onnx` 1.1.0). It detects only these classes, baked into the detection head at export time:

| id | class |
|---|---|
| 0 | traffic cone |
| 1 | rubber duck |
| 2 | potted plant |

- Input `images` `[1, 3, 640, 640]`; outputs `output0` `[1, 300, 38]` (end-to-end, NMS baked in) and `output1` `[1, 32, 160, 160]`; opset 19; 10.6 MB.
- SHA-256: `2c53ab231cf353074bb236eedf1807a708febbdc3332e0a7df12a6c76982e6d4`

### Re-export (changing the classes means re-exporting)
1. `npm pack @reactvision/react-viro-onnx@1.1.0` and take `package/scripts/export_text_model.py`.
2. Set `CLASSES` in it to the species names, in the order above.
3. In a Python 3.12 venv: `pip install ultralytics` (tested with ultralytics 8.4.220, torch 2.15.0+cpu), then `python export_text_model.py`. It downloads the `yoloe-26n-seg.pt` weights and the MobileCLIP text encoder on first run.
4. Rename the output `yoloe-26n-seg.onnx` to `yoloe-26n-text.onnx` and replace this file.

On Windows, keep the venv in a short path: torch's install fails past the 260-character path limit.
