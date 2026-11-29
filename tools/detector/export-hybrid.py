"""#228: the demo detector, one YOLOE head mixing TEXT prompts (general families) and VISUAL prompts (the demo props).

  python -I tools/detector/export-hybrid.py WEIGHTS.pt OUT.onnx CLASSES.txt

CLASSES.txt: one class per line, `name=prompt|prompt` for text (embeddings averaged), or
`name=@ref.png@x1,y1,x2,y2|@ref2.jpg@x1,y1,x2,y2` for visual prompts (each a reference image and the
prop's box in its pixels; several are averaged). Names stay canonical. Exported end2end (nms=False).
"""
import shutil
import sys

import numpy as np
import torch
from ultralytics import YOLOE
from ultralytics.models.yolo.yoloe import YOLOEVPSegPredictor

weights, out, spec_path = sys.argv[1:]
model = YOLOE(weights)
norm = torch.nn.functional.normalize


def visual(ref, box):
    pred = YOLOEVPSegPredictor(overrides=dict(task="segment", mode="predict", save=False, batch=1, verbose=False))
    pred.set_prompts({"bboxes": np.array([[float(v) for v in box.split(",")]], dtype=np.float32), "cls": np.array([0])})
    pred.setup_model(model=model.model, verbose=False)
    return pred.get_vpe(ref)  # (1, 1, D)


names, rows = [], []
for line in open(spec_path).read().splitlines():
    if not line.strip():
        continue
    name, prompts = line.split("=", 1)
    parts = [p.strip() for p in prompts.split("|")]
    if parts[0].startswith("@"):
        each = [visual(*p[1:].split("@")) for p in parts]
        kind = "visual"
    else:
        each = [model.get_text_pe([p]) for p in parts]
        kind = "text"
    rows.append(norm(torch.stack(each).mean(dim=0), dim=-1) if len(each) > 1 else each[0])
    names.append(name.strip())
    print(f"[class] {name.strip()}: {kind} x{len(each)}")
model.set_classes(names, torch.cat(rows, dim=1))
path = model.export(format="onnx", imgsz=640, nms=False, opset=19, simplify=False)
shutil.move(path, out)
print(f"[export] {weights} -> {out} ({len(names)} classes)")
