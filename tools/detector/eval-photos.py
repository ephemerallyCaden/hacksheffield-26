"""#310, #327: does the "!" detector find real cones, Sheffield Cathedral and rivers, not only the demo props?
Recall on public photos.

  python -I tools/detector/eval-photos.py SET.json PHOTOS_DIR --fetch            # download the set's thumbnails
  python -I tools/detector/eval-photos.py SET.json PHOTOS_DIR --grid OUT_PREFIX  # 640px aim crops with a grid, to mark gt
  python -I tools/detector/eval-photos.py SET.json PHOTOS_DIR MODEL.onnx [...] [--floor 0.25] [--band 0.2]
      [--target "church,heritage building"] [--draw OUT_PREFIX] [--run2 tools/detector/run2-gt.json FRAMES_DIR 10,30,...]
      [--brief]

SET.json (tools/detector/{cone,cathedral,river}-set.json): a list of {id, kind: pos|neg, page, thumb, licence, aim:
[cx, cy], gt: [[x1, y1, x2, y2], ...]}, plus, for a photo that is also a visual-prompt reference, `vpe_box` (normalised
in the full photo) and `fold` (A or B, to hold one half out). PHOTOS_DIR/<id>.jpg is the Commons thumbnail. Each photo
becomes the phone's model input the way the player would make it: aim the camera at the object (`aim`, normalised in
the photo), then Viro's centre crop to a square and resize to 640x640 (VRTObjectDetectorView's VROCenterCrop). So the
square side is the photo's short side (times `zoom`, default 1, for a cone at the photo's edge: the player steps
closer), centred on `aim` and clamped to the photo. `gt` is the object boxes in that 640 crop (pos only; a pos with no
gt counts any target "!" as on it, e.g. a cathedral filling the frame); a neg has no target, so any target "!" on it is
false. --target "church,heritage building" scores another species (default "traffic cone"): every class whose
kebab-cased name is one of these counts.

Per frame, as on the phone: native NMS (react-viro-onnx core: greedy IoU 0.45 across ALL classes, top 50, boxes
clamped), then the app's `isCandidate` (floor on the species, box centre x in [band, 1 - band]). Every target class
counts, so two same-named classes (a visual and a text prompt) both do. Decision per photo: "ok" (the top target
candidate has IoU >= 0.3 with a gt box, or 50% of it inside one), "WRONG" (it's off every gt box), "-" (no candidate).
"""
import ast
import json
import os
import re
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageDraw

UA = {"User-Agent": "detector-eval-script/0.1 (research)"}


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
    return ix * iy / max(1e-6, (det[2] - det[0]) * (det[3] - det[1]))


def aim_crop(path, aim, zoom=1.0):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    side = min(w, h) * zoom
    x0 = int(round(min(max(aim[0] * w - side / 2, 0), w - side)))
    y0 = int(round(min(max(aim[1] * h - side / 2, 0), h - side)))
    side = int(round(side))
    return im.crop((x0, y0, x0 + side, y0 + side)).resize((640, 640), Image.BILINEAR)


def native_nms(out):
    out = out[out[:, 4] > 0]
    out = out[np.argsort(-out[:, 4])]
    out[:, :4] = np.clip(out[:, :4], 0, 640)
    kept = []
    for r in out:
        if all(iou(r[:4], k[:4]) <= 0.45 for k in kept):
            kept.append(r)
    return np.array(kept[:50]).reshape(-1, out.shape[1])


def opt(args, name, default, cast=float):
    if name not in args:
        return default
    i = args.index(name)
    v = cast(args[i + 1])
    del args[i:i + 2]
    return v


def sheet(tiles, path, cols=6, t=320):
    s = Image.new("RGB", (t * cols, t * ((len(tiles) + cols - 1) // cols)), "white")
    for i, im in enumerate(tiles):
        s.paste(im.resize((t, t)), ((i % cols) * t, (i // cols) * t))
    s.save(path, quality=85)


def main():
    args = sys.argv[1:]
    floor = opt(args, "--floor", 0.25)
    band = opt(args, "--band", 0.2)
    draw = opt(args, "--draw", None, str)
    target = {species(t) for t in opt(args, "--target", "traffic cone", str).split(",")}
    grid = opt(args, "--grid", None, str)
    fetch = "--fetch" in args
    if fetch:
        args.remove("--fetch")
    brief = "--brief" in args
    if brief:
        args.remove("--brief")
    run2 = None
    if "--run2" in args:
        i = args.index("--run2")
        run2 = args[i + 1:i + 4]
        del args[i:i + 4]
    set_path, photos, *models = args
    items = json.load(open(set_path))
    if fetch:
        os.makedirs(photos, exist_ok=True)
        for it in items:
            p = os.path.join(photos, it["id"] + ".jpg")
            if not os.path.exists(p):
                with urllib.request.urlopen(urllib.request.Request(it["thumb"], headers=UA), timeout=30) as r:
                    open(p, "wb").write(r.read())
        return
    crops = {it["id"]: aim_crop(os.path.join(photos, it["id"] + ".jpg"), it["aim"], it.get("zoom", 1.0)) for it in items}
    if run2:  # the demo phone's own frames (tools/detector/run2-gt.json + probe-frame-N.rgb), the plush cone, held out
        gt_path, frames_dir, hold = run2
        boxes = json.load(open(gt_path))["objects"]["traffic cone"]
        for n in hold.split(","):
            raw = np.fromfile(os.path.join(frames_dir, f"probe-frame-{n}.rgb"), dtype=np.uint8).reshape(640, 640, 3)
            items.append(dict(id=f"r{int(n):03d}", kind="run2", gt=[boxes[n]]))
            crops[f"r{int(n):03d}"] = Image.fromarray(raw)
    if grid:
        tiles = []
        for it in items:
            im = crops[it["id"]].copy()
            d = ImageDraw.Draw(im)
            for v in range(0, 641, 64):
                d.line([(v, 0), (v, 640)], fill=(255, 0, 255), width=1)
                d.line([(0, v), (640, v)], fill=(255, 0, 255), width=1)
                d.text((v + 2, 2), str(v), fill=(255, 255, 0))
                d.text((2, v + 2), str(v), fill=(255, 255, 0))
            for b in it["gt"]:
                d.rectangle(tuple(b), outline=(0, 255, 0), width=3)
            d.text((300, 620), it["id"], fill=(255, 255, 255))
            tiles.append(im)
        for k in range(0, len(tiles), 6):
            sheet(tiles[k:k + 6], f"{grid}-{k // 6}.jpg", cols=3, t=560)
        return

    import onnxruntime as ort
    for model in models:
        s = ort.InferenceSession(model, providers=["CPUExecutionProvider"])
        names = ast.literal_eval(s.get_modelmeta().custom_metadata_map["names"])
        cone_ids = {i for i, n in names.items() if species(n) in target}
        print(f"\n### {os.path.basename(model)}: {len(names)} classes, target classes "
              f"{[names[i] for i in sorted(cone_ids)]}, floor {floor}, band [{band}, {1 - band}]")
        res = {}
        tiles = []
        for it in items:
            hwc = np.asarray(crops[it["id"]], dtype=np.uint8)
            out = s.run(["output0"], {"images": (hwc.astype(np.float32) / 255.0).transpose(2, 0, 1)[None]})[0][0]
            raw_best = max((float(r[4]) for r in out if int(r[5]) in cone_ids), default=0.0)
            per_raw = {}
            for r in out:
                if int(r[5]) in cone_ids:  # keyed name#id: two classes may share a name (a visual and a text prompt)
                    k = f"{names[int(r[5])]}#{int(r[5])}"
                    per_raw[k] = max(per_raw.get(k, 0.0), float(r[4]))
            out = native_nms(out)
            cx = (out[:, 0] + out[:, 2]) / 2 / 640
            out = out[(cx >= band) & (cx <= 1 - band)]
            cones = out[np.isin(out[:, 5].astype(int), list(cone_ids))]
            best = float(cones[:, 4].max()) if len(cones) else 0.0
            passing = cones[cones[:, 4] >= floor]
            if not len(passing):
                dec = "-"
            else:
                top = passing[np.argmax(passing[:, 4])]
                inside = 0.6 if it["kind"] == "run2" else 0.5  # run2: eval-frames.py's rule; photos: rough hand boxes
                on = it["kind"] != "neg" and not it["gt"] or any(iou(top[:4], g) >= 0.3 or ioa(top[:4], g) >= inside for g in it["gt"])
                dec = "ok" if on else "WRONG"
            top_other = out[~np.isin(out[:, 5].astype(int), list(cone_ids))]
            other = f"{names[int(top_other[0, 5])]} {top_other[0, 4]:.2f}" if len(top_other) else "-"
            res[it["id"]] = dict(kind=it["kind"], dec=dec, best=best, raw=raw_best, other=other,
                                 per=" ".join(f"{k}={v:.2f}" for k, v in sorted(per_raw.items())))
            if draw:
                im = crops[it["id"]].copy()
                d = ImageDraw.Draw(im)
                for b in it["gt"]:
                    d.rectangle(tuple(b), outline=(0, 255, 0), width=3)
                for r in out[:4]:
                    if r[4] < 0.1:
                        break
                    col = (255, 0, 0) if int(r[5]) in cone_ids else (0, 160, 255)
                    d.rectangle(tuple(float(v) for v in r[:4]), outline=col, width=4)
                    d.text((float(r[0]) + 6, float(r[1]) + 6), f"{names[int(r[5])]} {r[4]:.2f}", fill=col)
                d.text((8, 8), f"{it['id']} {dec}", fill=(255, 0, 255))
                tiles.append(im)
        for it in items if not brief else []:
            r = res[it["id"]]
            print(f"  {it['id']} {r['kind']}  {r['dec']:5s}  target best {r['best']:.2f} (pre-NMS {r['raw']:.2f}: {r['per']})  "
                  f"top other: {r['other']}")
        pos = [r for r in res.values() if r["kind"] == "pos"]
        neg = [r for r in res.values() if r["kind"] == "neg"]
        r2 = [r for r in res.values() if r["kind"] == "run2"]
        print(f"  RECALL pos ok {sum(r['dec'] == 'ok' for r in pos)}/{len(pos)}, wrong {sum(r['dec'] == 'WRONG' for r in pos)}, "
              f"none {sum(r['dec'] == '-' for r in pos)} | NEG false cones {sum(r['dec'] != '-' for r in neg)}/{len(neg)} | "
              f"pos cone-score median {np.median([r['best'] for r in pos]):.2f}"
              + (f" | RUN2 ok {sum(r['dec'] == 'ok' for r in r2)}/{len(r2)}, wrong {sum(r['dec'] == 'WRONG' for r in r2)}, "
                 f"none {sum(r['dec'] == '-' for r in r2)}" if r2 else ""))
        print("  SCORES " + " ".join(f"{k}:{r['best']:.2f}{'' if r['dec'] == 'ok' else ('!' if r['dec'] == 'WRONG' else '-')}"
                                     for k, r in res.items()))
        if draw:
            sheet(tiles, f"{draw}-{os.path.splitext(os.path.basename(model))[0]}.jpg", cols=8, t=240)


if __name__ == "__main__":
    main()
