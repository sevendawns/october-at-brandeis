"""Build a teaching cutaway from synthetic returns. No imagery or field files.

Counts and proportions reflect a real sampling problem at Usen Castle. The
tower, gateway, trees and observations here are intentionally illustrative.
"""

import argparse
import json
import math
from pathlib import Path

import numpy as np
from arbor import grow_tree
from mesh import Mesh, export, lift
from shapely.geometry import Point
from survey import check_gable, fit_spire, restore_grade

GROUND = 54.0
LEFT, RIGHT = -3.85, 3.85
SAMPLES = Path(__file__).resolve().parents[1] / "web" / "sample"


def surveys():
    # Deliberately leave a small hole over the cap. One return grazes a branch.
    rng = np.random.default_rng(20161024)
    r = np.sqrt(rng.uniform(0.44**2, 1.86**2, 26))
    r[0] = 0.265
    theta = np.arange(26) * 2.39996 + rng.normal(0, 0.2, 26)
    z = 68.392 - 2.455 * r + rng.normal(0, 0.068, 26)
    z[-1] -= 0.8
    early = np.column_stack((LEFT + np.cos(theta) * r, np.sin(theta) * r, z)).round(4)
    fit = fit_spire(early, LEFT - 0.2, 0.03)

    def porch(n):
        x, y = rng.uniform(-0.94, 0.94, (2, n))
        return np.column_stack(
            (x, y, 59.48 - abs(x) * 2.33 + y * 0.093 + rng.normal(0, 0.049, n))
        )

    cross = check_gable(porch(3), porch(64), centre=0, north=0)
    x, y = np.meshgrid(np.linspace(-10, 10, 41), np.linspace(-7, 7, 29))
    current = GROUND + 0.035 * y + 0.82 * np.exp(-0.10 * ((x + 1) ** 2 + y**2))
    old = np.column_stack([x.ravel(), y.ravel(), (GROUND + 0.035 * y).ravel()])
    restored, weights = restore_grade(
        current,
        old,
        x,
        y,
        (abs(x + 1) < 6) & (abs(y) < 5),
        surface_sigma=1.6,
        edge_sigma=3.2,
    )
    return {
        "kind": "Synthetic teaching returns, metres",
        "base": GROUND,
        "early": early.tolist(),
        "fit": fit,
        "crossCheck": cross,
        "grid": (restored - GROUND).round(4).tolist(),
        "maxBlend": float(weights.max()),
    }


def block(m, mat, x, n, w, d, lo, hi):
    m.block(mat, np.array([x, n]), [1, 0], w, d, GROUND + lo, GROUND + hi)


def turret(m, x, n, r, top):
    def round_course(mat, rad, lo, hi):
        m.slab(mat, Point(x, n).buffer(rad, quad_segs=9), GROUND + lo, GROUND + hi)

    round_course("stone@b7a389", r, -0.32, top)
    round_course("sand@ccba9c", r + 0.13, -0.28, 0.69)
    for h in [0.69, 4.52, top - 0.5, top - 0.27]:
        round_course("sill@e5cfaa", r + (0.085 if h < 6 else 0.14), h, h + 0.14)
    for j in range(8):
        a = math.pi * j * 0.25
        axis = np.array([math.cos(a), math.sin(a)])
        outward = np.array([axis[1], -axis[0]])
        p = [x, n] + outward * r
        for h in [1.67, 5.71]:
            for mat, width, off, depth, lo, hi in [
                ("frame@594641", 0.8, 0.0, 0.14, 0, 1.81),
                ("night@263e49", 0.61, 0.061, 0.06, 0.1, 1.69),
                ("trim@eed6ae", 0.059, 0.106, 0.04, 0.1, 1.69),
                ("trim@eed6ae", 0.68, 0.106, 0.04, 0.99, 1.055),
                ("light@e0cba9", 0.99, 0.03, 0.27, -0.14, 0.04),
                ("light@e0cba9", 0.96, 0.033, 0.26, 1.79, 1.91),
            ]:
                m.block(
                    mat,
                    p + outward * off,
                    axis,
                    width,
                    depth,
                    GROUND + h + lo,
                    GROUND + h + hi,
                )
        for k in [-1, 1]:
            m.block(
                "buff",
                p + axis * k * 0.30,
                axis,
                0.17,
                0.32,
                GROUND + top - 0.77,
                GROUND + top - 0.42,
            )


def roof(m, x, n, top, slope):
    r = (top - (GROUND + 9.68)) / slope
    ring = [
        [x + r * math.cos(a), n + r * math.sin(a), GROUND + 9.68]
        for a in np.linspace(0, math.tau, 37)
    ]
    for i, (a, b) in enumerate(zip(ring, ring[1:])):
        m.face(
            ["tile@ad4937", "tile@ae4636", "tile@a73c30"][i % 3],
            [a, b, [x, n, top]],
            [(0, 0), (1, 0), (0.5, 1)],
        )
    m.tube(
        "finial@725338",
        [x, n, top - 0.06],
        [x, n, top + 0.46],
        0.049,
        0.013,
        close=True,
    )


def portal(m):
    # A rounded arch built as a pierced wall. No opaque slab behind the opening.
    left, right = -3.9, 3.9

    def bridge(mat, n, d, lo, hi):
        for a, b in [(left, -1.93), (1.93, right)]:
            block(m, mat, (a + b) / 2, n, b - a, d, lo, hi)

    bridge("stone@b7a389", 0, 1.95, -0.35, 6.96)
    bridge("sill@e4c59e", 0, 2.17, 2.99, 3.18)
    for j in range(24):
        a, b = np.pi * np.array([j, j + 1]) / 24
        for side in (-1, 1):
            e, f = (a, b) if side == 1 else (b, a)

            def point(theta, r, plane):
                return [math.cos(theta) * r, plane, GROUND + 3.18 + math.sin(theta) * r]

            l, r = point(e, 1.93, side * 0.974), point(f, 1.93, side * 0.974)
            m.face(
                "stone@b7a389", [l, r, lift(r, GROUND + 6.96), lift(l, GROUND + 6.96)]
            )
            if side == 1:
                m.face(
                    "intrados@917960",
                    [l, point(e, 1.93, -0.974), point(f, 1.93, -0.974), r],
                )
            m.face(
                ["trim@c58d6d", "trim@cfa385"][j % 2],
                [
                    point(e, 1.93, side * 1.04),
                    point(f, 1.93, side * 1.04),
                    point(f, 2.28, side * 1.04),
                    point(e, 2.28, side * 1.04),
                ],
            )
    block(m, "sill@e4c59e", 0, 0, 7.8, 2.2, 6.48, 6.71)
    block(m, "stone@b7a389", 0, 0, 7.8, 1.96, 6.7, 7.0)
    for i in range(-3, 4):
        block(m, "sand@ccba9c", i * 0.7, 0, 0.36, 1.96, 7.0, 7.45)
    for i in [-1, 1]:
        for j in range(8):
            block(
                m,
                "trim@c58d6d" if j % 2 else "trim@cfa385",
                i * 2.068,
                0,
                0.29,
                2.08,
                j * 0.39,
                j * 0.39 + 0.38,
            )


def build(out):
    data = surveys()
    x, n, top, slope = data["fit"]["cone"]
    wall = Mesh("Gate")
    portal(wall)
    turret(wall, x, n, 1.72, 9.68)
    turret(wall, RIGHT, 0.14, 1.72, 9.68)
    roof(wall, RIGHT, 0.14, 68.14, 2.303)
    peak = Mesh("Fitted cone")
    roof(peak, x, n, top, slope)
    # Both meshes and both epochs share the same ground offset.
    out.mkdir(parents=True, exist_ok=True)
    export(
        out / "gate.glb",
        [(m.key, m.meta, m.arrays()) for m in (wall, peak)],
        vertical_origin=GROUND,
    )
    export(out / "maple.glb", grow_tree(6, [1, 2]))
    (out / "study.json").write_text(
        json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    return data


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=SAMPLES)
    print(json.dumps(build(ap.parse_args().out)["fit"], indent=2))
