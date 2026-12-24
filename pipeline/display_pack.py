"""Pack display curves for sampling in WebGL 2. Check a neutral ramp in the offline transform."""

import hashlib
import json
from pathlib import Path

import cv2
import numpy as np

out = Path(__file__).resolve().parents[1] / "work/display"
if not (out / "agx-neutral.png").is_file():
    raise FileNotFoundError("Run display_blender.py in background mode first")
result = {}
size = 48
for path in sorted(out.glob("agx-*.png")):
    k = path.stem
    x = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)[::-1, :, ::-1].astype("f") / 65535
    x = x.reshape(size, size, size, 3)
    a = np.arange(size)
    axis = (np.exp2(a / (size - 1) * np.log2(2049.0)) - 1) / 64.0
    linear = np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)
    rgba = np.ones((*linear.shape[:3], 4), "<f2")
    rgba[..., :3] = linear
    fn = out / (k + ".bin")
    rgba.tofile(fn)
    su = x[a, a, a].mean(1)
    assert (np.diff(su) >= -0.0005).all() and su[-1] > 0.96
    info = {
        str(v): round(float(np.interp(v, axis, su)), 4)
        for v in [0.009, 0.018, 0.18, 0.5, 1, 2, 8]
    }
    print(k, info)
    result[k] = dict(
        ramp=info,
        size=size,
        encoding="RGBA16F linear RGB out. Inverse domain log2(1+64*linear)/log2(2049)",
        sha256=hashlib.sha256(fn.read_bytes()).hexdigest(),
    )
(out / "view.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
