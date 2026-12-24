"""Pair two gallery runs by exact camera and season. Requires Pillow and NumPy."""

import argparse
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image


def collect(a, b):
    def manifest(p):
        j = json.loads((p / "gallery.json").read_text("utf-8"))
        if j["errors"] or j["blocked"] or not j["high"]:
            raise ValueError("Inspect the browser log before measuring colours")
        return j["shots"]

    before, after = manifest(a), manifest(b)
    if before.keys() != after.keys():
        raise ValueError("Different shot lists")
    rows = []
    for name, view in before.items():
        if not re.fullmatch("[A-Za-z0-9_-]+", name):
            raise ValueError("Unexpected view name")
        if view != after[name] or view["gl"] or view["lost"]:
            raise ValueError("Unmatched camera or lost context at " + name)

        def pixels(p):
            with Image.open(p / (name + ".png")) as im:
                return np.asarray(im.convert("RGB"), dtype=np.int16)

        x, y = pixels(a), pixels(b)
        if x.shape != y.shape:
            raise ValueError("Different image sizes")
        d = np.abs(x - y)
        rows.append(
            dict(
                name=name,
                night=view["night"],
                width=x.shape[1],
                height=x.shape[0],
                mean=round(d.mean().item(), 4),
                p95=int(np.percentile(d, 95)),
                percentOver16=round((d.max(axis=2) > 16).mean().item() * 100, 3),
            )
        )
    return rows


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("reference", type=Path)
    ap.add_argument("candidate", type=Path)
    args = ap.parse_args()
    print(json.dumps(collect(args.reference, args.candidate), indent=2))
