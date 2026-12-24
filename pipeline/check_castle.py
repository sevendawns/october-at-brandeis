"""Repeat the castle checks with user-supplied ENZ arrays in the project frame."""

import argparse
import json
from pathlib import Path

import numpy as np
from survey import check_gable, fit_spire


def porch(points):
    e, n, z = points[:, :3].T
    keep = (
        (e >= 393.78)
        & (n >= -185.08)
        & (e <= 395.74)
        & (n <= -183.56)
        & (z > 56.6)
        & (z < 60.1)
    )
    return points[keep, :3]


def measure(earlier, later):
    controls = {
        "north": (360.4, -120.85),
        "gate": (359.6, -128.8),
        "south": (367.2, -164.5),
    }
    spires = {name: fit_spire(earlier, *en) for name, en in controls.items()}
    old, new = porch(earlier), porch(later)
    return dict(
        spires=spires, gable=check_gable(old, new), porchCounts=[len(old), len(new)]
    )


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "earlier", type=Path, help="2013 roof returns, N x 3 or wider .npy array"
    )
    ap.add_argument("later", type=Path, help="2021 check on the surviving gable only")
    args = ap.parse_args()
    print(
        json.dumps(
            measure(
                np.load(args.earlier, allow_pickle=False),
                np.load(args.later, allow_pickle=False),
            ),
            indent=2,
        )
    )
