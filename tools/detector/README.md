# The "!" detector model (#228)

How `mobile/android-assets/yoloe-26n-demo.onnx` is made and checked. It's one YOLOE-26n head with 33 classes (`demo-classes.txt`):

- `traffic cone`: a **visual** prompt, the average of the real plush cone in 4 frames from the demo phone. The text prompt scored the plush cone 0.00–0.10, so it was never detected.
- `potted plant` and 31 general classes (building, door, bench, …): **text** prompts. The general classes map to no species, so they never make a "!" (`speciesIdForClass`).
- No `rubber duck`: it scored the plush cone itself at 0.52–0.60.

Shipped model: 11,119,386 bytes, SHA-256 `26d47b48a3eee1bb8a5399829eae4b6fbf4e66a3257993bbf98ac71ff9cd1d14`.

## Export
Pinned: Python 3.12, ultralytics 8.4.220 (tested with torch 2.15.0 and onnx 1.23.2), ONNX opset 19, imgsz 640, `nms=False` (end2end). In a venv with `pip install ultralytics==8.4.220`, run from the directory that holds the cone prompt frames:

```sh
python -I <repo>/tools/detector/export-hybrid.py yoloe-26n-seg.pt yoloe-26n-demo.onnx <repo>/tools/detector/demo-classes.txt
```

It downloads the `yoloe-26n-seg.pt` weights and the MobileCLIP text encoder on first run. The cone's prompt frames (`f20.png`, `f60.png`, `f100.png`, `f140.png`: 640×640 model-input dumps from the run-2 probe build; the cone's box in each is on the first line of `demo-classes.txt`) are kept out of git: they're photos of a private room. Don't commit frames or `.pt` weights.

## Check
`eval-frames.py` scores models on the probe build's frame dumps (`probe-frame-N.rgb`) against hand-marked cone boxes (`run2-gt.json`), as the phone does (`--native-nms`). It doesn't read the app's floors and centre band (`MARKER_CANDIDATES` in `mobile/src/ar/markers.ts`), so pass the same values by hand: one `--floor` for every class, and `--band B` for [B, 1 − B]:

```sh
python -I tools/detector/eval-frames.py tools/detector/run2-gt.json FRAMES_DIR yoloe-26n-demo.onnx --native-nms --floor 0.25 --band 0.2 --holdout <frames not used as prompts>
```

It needs `onnxruntime`, `numpy` and `pillow`. In #228, on 10 held-out frames, the shipped model with the 0.25 floor and the 0.2–0.8 band put the "!" on the cone in 9, wrong in 0, nothing in 1. Without the band, 3 were wrong (orange office chairs score as "traffic cone").
