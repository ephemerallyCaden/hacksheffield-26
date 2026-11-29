# The "!" detector model (#228, #310, #327)

How `mobile/android-assets/yoloe-26n-demo.onnx` is made and checked. It's one YOLOE-26n head with 36 classes (`demo-classes.txt`). Some names appear twice, a visual and a text prompt for the same object. The phone reports each row by its class's name, so both count as one species (`speciesIdForClass` in `mobile/src/ar/markers.ts`).

- `traffic cone` ×2: a **visual** prompt averaged from the plush cone in 4 frames from the demo phone, and a **text** prompt (`traffic cone|road cone|safety cone|…`). On its own, the visual prompt scored real road cones at a median of 0.04. With the text class, 33 of the 37 cone photos in `cone-set.json` get a "!" on the cone (7 before).
- `potted plant` ×2: a text prompt, and a visual prompt from 6 frames of the demo orchid taken with the phone. The text class scored the orchid 0.00–0.14, so the plush cone's visual prompt won the plant's box. With the visual prompt, 38 of 44 frames get a "!" on the plant.
- `church` ×2 and `heritage building`: text prompts, plus a `church` visual prompt from the 17 Sheffield Cathedral photos in `cathedral-set.json` that have a `vpe_box`. `heritage building` outscores `church` on every Cathedral photo, so both map to the church family (Gargle, `church-chapel`).
- `river`: a text prompt (`river|canal|pond`), mapped to the `grindylow` species. On `river-set.json` it places a "!" on 9 of 13 river photos and on none of the roads and pavements.
- 28 more general classes (building, door, bench, …): text prompts that map to nothing, so they never make a "!".
- No `rubber duck`: it scored the plush cone itself at 0.52–0.60.

Which detections count, and the floors (traffic-cone 0.25, potted-plant 0.35, church-chapel 0.25, grindylow 0.3, box centre in the middle 0.2–0.8 of the frame), are `MARKER_CANDIDATES` in `mobile/src/ar/markers.ts`.

Shipped model: 11,122,356 bytes, SHA-256 `9990c484e29726a86189261dd77bbc134f49d1acb6a9de966f39e7284ddb72a5`.

## Photo sets
`cone-set.json` (37 cones, 22 hard negatives: orange chairs, bollards, orange bins), `cathedral-set.json` (Sheffield Cathedral, and other buildings as negatives) and `river-set.json` (rivers and canals, and roads and pavements as negatives) list CC-licensed or public-domain Wikimedia Commons photos: each one's page, thumbnail URL, licence, where the player would aim, and the object's boxes. The photos themselves aren't committed. `eval-photos.py --fetch` downloads the thumbnails.

## Export
Pinned: Python 3.12, ultralytics 8.4.220 (tested with torch 2.15.0 and onnx 1.23.2), ONNX opset 19, imgsz 640, `nms=False` (end2end). In a venv with `pip install ultralytics==8.4.220`, run from the directory that holds the visual prompts' images:

```sh
python -I <repo>/tools/detector/export-hybrid.py yoloe-26n-seg.pt yoloe-26n-demo.onnx <repo>/tools/detector/demo-classes.txt
```

It downloads the `yoloe-26n-seg.pt` weights and the MobileCLIP text encoder on first run. Each visual prompt's images and boxes are listed on its line of `demo-classes.txt`:

- `f20.png`, `f60.png`, `f100.png`, `f140.png`: the plush cone, as 640×640 model-input dumps from the run-2 probe build.
- `plant-f*.jpg`: the demo orchid, as frames from the phone.
- `cathedral-NNN.jpg`: the Commons thumbnail of `cathedral-set.json` entry `cNNN`.

The cone and plant frames are kept out of git, because they're photos of a private room. Don't commit frames, photos or `.pt` weights.

## Check
Both scripts need `onnxruntime`, `numpy` and `pillow`. Neither reads the app's floors and centre band, so pass the same values by hand.

`eval-frames.py` scores models on the probe build's frame dumps (`probe-frame-N.rgb`) against hand-marked cone boxes (`run2-gt.json`), as the phone does (`--native-nms`). Use one `--floor` for every class, and `--band B` for [B, 1 − B]:

```sh
python -I tools/detector/eval-frames.py tools/detector/run2-gt.json FRAMES_DIR yoloe-26n-demo.onnx --native-nms --floor 0.25 --band 0.2 --holdout 10,30,40,50,70,80,90,110,120,130,150
```

On the 11 frames that aren't prompts, the shipped model puts the "!" on the plush cone in 10, wrong in 0, nothing in 1 (as in #228). Without the band, orange office chairs score as "traffic cone".

`eval-photos.py` does the same on a photo set. It crops each photo the way the phone would see it when aimed at the object, then reports recall on the positives and false "!"s on the negatives. `--target` names the classes to score:

```sh
python -I tools/detector/eval-photos.py tools/detector/cone-set.json PHOTOS_DIR --fetch
python -I tools/detector/eval-photos.py tools/detector/cone-set.json PHOTOS_DIR yoloe-26n-demo.onnx --floor 0.25 --band 0.2 --brief
python -I tools/detector/eval-photos.py tools/detector/cathedral-set.json PHOTOS_DIR yoloe-26n-demo.onnx --target "church,heritage building" --floor 0.25 --band 0.2 --brief
```

Cones: 33 of 37 photos get a "!" on the cone and 0 get it elsewhere. On the hard negatives, 7 of 22 still get a cone "!". Six of those come from the plush cone's visual prompt, which also gave 6 in the #228 model. The seventh comes from the text class, on a row of painted bollards.
