"""#228: score detector candidates on REAL device frames against hand-marked boxes, per class.

  python -I tools/detector/eval-frames.py GT.json FRAMES_DIR MODEL.onnx [MODEL.onnx ...] [--holdout 10,50,...]
  python -I tools/detector/eval-frames.py GT.json FRAMES_DIR --draw OUT.jpg MODEL.onnx

GT.json (e.g. tools/detector/run2-gt.json): {"objects": {class name: {frame number: [x1, y1, x2, y2]}}}, model-input
px; a class absent from "objects" is absent from every frame (its every row is a false positive). FRAMES_DIR holds
the probe build's dumps (probe-frame-N.rgb, 640x640 RGB = exactly the model input).
Per object class (every model class with the same kebab-cased name, as the app's `speciesIdForClass` maps it, so the
cone's visual and text prompts both count): "on" = its best row with IoU >= 0.3 to the object, per frame; "anchor" =
whether the class's TOP row in the frame has its bottom-centre (the app's hit-test point) inside the object box; "off" =
its best row lying mostly off the object (intersection / row area < 0.5), e.g. an orange chair scored as a cone.
Then every other class's best score anywhere (false positives: nothing else is marked in GT).
--holdout: only these frames count (e.g. the frames NOT used as visual-prompt references).
--native-nms: first do what react-viro-onnx's core does on the phone before the app sees anything: greedy NMS at
IoU 0.45 across ALL classes, top 50 (its README and core/include/viro_onnx.h). YOLO26's end2end head emits the same
anchor once per class (e.g. "traffic cone" and "rubber duck" on the cone), and the native NMS keeps only the top one.
--band B: drop rows whose box centre x lies outside [B, 1 - B] of the frame width (the player aims at the object;
the frame's outer ~9% each side is off screen anyway). --floor F: per frame, where the object class's best row at or
above F would put its marker: "ok" (IoU >= 0.3 with the object, or 60% of the row inside it), "WRONG" (off it), or "-".
"""
import ast
import json
import os
import re
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw


def species(name):
    return re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", name.strip().lower()))


def iou(a, b):
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def ioa(det, gt):
    ix = max(0.0, min(det[2], gt[2]) - max(det[0], gt[0]))
    iy = max(0.0, min(det[3], gt[3]) - max(det[1], gt[1]))
    area = max(1e-6, (det[2] - det[0]) * (det[3] - det[1]))
    return ix * iy / area


def inside(p, b):
    return b[0] <= p[0] <= b[2] and b[1] <= p[1] <= b[3]


def main():
    args = sys.argv[1:]
    holdout = None
    if "--holdout" in args:
        i = args.index("--holdout")
        holdout = {int(v) for v in args[i + 1].split(",")}
        args = args[:i] + args[i + 2:]

    def num_opt(name, default):
        if name not in args:
            return default
        i = args.index(name)
        value = float(args[i + 1])
        del args[i:i + 2]
        return value

    band = num_opt("--band", 0.0)
    floor = num_opt("--floor", None)
    agnostic = "--native-nms" in args
    if agnostic:
        args.remove("--native-nms")
    draw = None
    if "--draw" in args:
        i = args.index("--draw")
        draw = args[i + 1]
        args = args[:i] + args[i + 2:]
    gt_path, root, *models = args
    objects = {name: {int(k): v for k, v in boxes.items()} for name, boxes in json.load(open(gt_path))["objects"].items()}
    frames = sorted({n for boxes in objects.values() for n in boxes})
    if holdout:
        frames = [n for n in frames if n in holdout]
    for model in models:
        s = ort.InferenceSession(model, providers=["CPUExecutionProvider"])
        names = ast.literal_eval(s.get_modelmeta().custom_metadata_map["names"])
        ids_by_species = {}
        for i, n in names.items():
            ids_by_species.setdefault(species(n), set()).add(i)
        target_ids = {i for name in objects for i in ids_by_species.get(species(name), ())}
        print(f"\n### {os.path.basename(model)} ({len(names)} classes), {len(frames)} frames {frames if holdout else ''}"
              f"{' [native NMS]' if agnostic else ''}{f' [band {band}]' if band else ''}")
        fp = {}
        stats = {name: {"on": [], "anchor": [], "off": [], "decision": []} for name in objects}
        tiles = []
        for n in frames:
            hwc = np.fromfile(os.path.join(root, f"probe-frame-{n}.rgb"), dtype=np.uint8).reshape(640, 640, 3)
            out = s.run(["output0"], {"images": (hwc.astype(np.float32) / 255.0).transpose(2, 0, 1)[None]})[0][0]
            out = out[out[:, 4] > 0]
            if agnostic:  # boxes clamped to the frame first; this reproduces the phone's detections on all 15 run-2 dumps
                out = out[np.argsort(-out[:, 4])]
                out[:, :4] = np.clip(out[:, :4], 0, 640)
                kept = []
                for r in out:
                    if all(iou(r[:4], k[:4]) <= 0.45 for k in kept):
                        kept.append(r)
                out = np.array(kept[:50]).reshape(-1, out.shape[1])
            if band:
                cx = (out[:, 0] + out[:, 2]) / 2 / 640
                out = out[(cx >= band) & (cx <= 1 - band)]
            for name, boxes in objects.items():
                cids = list(ids_by_species.get(species(name), ()))
                gt = boxes.get(n)
                rows = out[np.isin(out[:, 5].astype(int), cids)]
                on = [float(r[4]) for r in rows if gt and iou(r[:4], gt) >= 0.3]
                off = [float(r[4]) for r in rows if not gt or ioa(r[:4], gt) < 0.5]
                stats[name]["on"].append(max(on, default=0.0))
                stats[name]["off"].append(max(off, default=0.0))
                if len(rows) and gt:
                    top = rows[np.argmax(rows[:, 4])]
                    stats[name]["anchor"].append(inside(((top[0] + top[2]) / 2, top[3] - 2), gt))
                if floor is not None:
                    passing = rows[rows[:, 4] >= floor] if len(rows) else rows
                    if not len(passing):
                        stats[name]["decision"].append("-")
                    else:
                        top = passing[np.argmax(passing[:, 4])]
                        ok = gt and (iou(top[:4], gt) >= 0.3 or ioa(top[:4], gt) >= 0.6)
                        stats[name]["decision"].append(f"{'ok' if ok else 'WRONG'}:{top[4]:.2f}")
            for r in out:
                n_ = names[int(r[5])]
                if int(r[5]) not in target_ids:
                    fp[n_] = max(fp.get(n_, 0.0), float(r[4]))
            if draw:
                im = Image.fromarray(hwc)
                d = ImageDraw.Draw(im)
                for boxes in objects.values():
                    if n in boxes:
                        d.rectangle(tuple(boxes[n]), outline=(0, 255, 0), width=3)
                for r in out[np.argsort(-out[:, 4])][:4]:
                    if r[4] < 0.1:
                        break
                    d.rectangle(tuple(float(v) for v in r[:4]), outline=(255, 0, 0), width=4)
                    d.text((float(r[0]) + 6, float(r[1]) + 6), f"{names[int(r[5])]} {r[4]:.2f}", fill=(255, 0, 0))
                d.text((8, 8), str(n), fill=(255, 0, 255))
                tiles.append(im.resize((320, 320)))
        for name, st in stats.items():
            on, off = st["on"], st["off"]
            print(f"  {name}: on-object median {np.median(on):.3f} min {min(on):.3f}  >=0.25 {sum(v >= 0.25 for v in on)}/{len(on)} "
                  f">=0.35 {sum(v >= 0.35 for v in on)}/{len(on)} >=0.5 {sum(v >= 0.5 for v in on)}/{len(on)} | "
                  f"top row anchors on it {sum(st['anchor'])}/{len(st['anchor'])} | off-object max {max(off):.3f}")
            print(f"     per frame on  {[round(v, 2) for v in on]}")
            print(f"     per frame off {[round(v, 2) for v in off]}")
            if floor is not None:
                d = st["decision"]
                print(f"     marker at floor {floor}: ok {sum(x.startswith('ok') for x in d)}, WRONG {sum(x.startswith('WRONG') for x in d)}, "
                      f"none {d.count('-')}  {d}")
        print("  other classes, best score anywhere (all false positives here): "
              + ", ".join(f"{k} {v:.2f}" for k, v in sorted(fp.items(), key=lambda kv: -kv[1]) if v >= 0.05))
        if draw:
            cols = 5
            sheet = Image.new("RGB", (320 * cols, 320 * ((len(tiles) + cols - 1) // cols)))
            for i, t in enumerate(tiles):
                sheet.paste(t, ((i % cols) * 320, (i // cols) * 320))
            sheet.save(draw, quality=85)


if __name__ == "__main__":
    main()
