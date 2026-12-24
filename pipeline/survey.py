"""Small survey primitives extracted from the castle reconstruction.

E, N are grid metres in a common local origin. Z is a common vertical datum,
*not* ground-relative. A different survey requires its own masks and bounds.
"""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter
from scipy.optimize import least_squares


def cloud(values):
    a = np.asarray(values, dtype=float)
    if a.ndim != 2 or a.shape[1] < 3 or not np.isfinite(a[:, :3]).all():
        raise ValueError("Expected a finite N x 3 or wider point table")
    return a[:, :3]


def fit_spire(
    points,
    east,
    north,
    *,
    guess=68,
    radius=2.02,
    lower=63,
    upper=69,
    slope=2,
    tolerance=0.11,
    drift=0.85,
):
    """Fit a cone to earlier roof returns only. Defaults match one gate turret."""
    pts = cloud(points)
    radius_mask = np.hypot(pts[:, 0] - east, pts[:, 1] - north) < radius
    q = pts[radius_mask & (pts[:, 2] > lower) & (pts[:, 2] < upper)]
    if len(q) < 8 or np.linalg.matrix_rank(q[:, :2] - q[0, :2]) < 2:
        raise ValueError("Too few independent returns. Check crop and height datum.")

    def error(b):
        x, y, z, s = b
        return z - np.hypot(q[:, 0] - x, q[:, 1] - y) * s - q[:, 2]

    fit = least_squares(
        error,
        [east, north, guess, slope],
        loss="soft_l1",
        f_scale=tolerance,
        bounds=(
            [east - drift, north - drift, guess - 1.2, slope * 0.65],
            [east + drift, north + drift, guess + 1.9, slope * 1.56],
        ),
    )
    if not fit.success or np.linalg.matrix_rank(fit.jac) < 4:
        raise ValueError("A unique cone was not resolved")
    return dict(
        cone=fit.x.tolist(),
        count=len(q),
        highest=float(q[:, 2].max()),
        medianAbs=float(np.median(abs(fit.fun))),
        boundHit=bool(fit.active_mask.any()),
    )


def check_gable(early, late, *, centre=394.8, north=-184.0, peak=59.41):
    """A small unchanged porch. Fit the later dense sample. Test the earlier one.

    Callers must limit both clouds to the SAME surviving surface first. The
    residual stays signed so a systematic registration error remains visible.
    """
    old, current = cloud(early), cloud(late)
    if len(current) < 8 or not len(old):
        raise ValueError("Both epochs need returns on the unchanged roof")

    def residual(b, p):
        return b[0] - abs(p[:, 0] - b[1]) * b[2] + (p[:, 1] - north) * b[3] - p[:, 2]

    fit = least_squares(
        residual,
        [peak, centre, 2.2, 0.0],
        args=(current,),
        loss="soft_l1",
        f_scale=0.08,
        bounds=(
            [peak - 0.51, centre - 0.44, 1.55, -0.18],
            [peak + 0.43, centre + 0.42, 2.91, 0.18],
        ),
    )
    if not fit.success or np.linalg.matrix_rank(fit.jac) < 4:
        raise ValueError("Insufficient support on both sides of the ridge")
    return dict(
        gable=fit.x.tolist(),
        lateMedianAbs=float(np.median(abs(fit.fun))),
        earlySigned=residual(fit.x, old).tolist(),
        boundHit=bool(fit.active_mask.any()),
    )


def restore_grade(
    base, earlier_ground, east, north, changed, surface_sigma=1.6, edge_sigma=4.7
):
    """Return a repaired DEM and its mixing weights for inspection.

    The grid uses cell centres. Default sigmas are in pixels for a half-metre
    DEM. Supply classified ground (typically LAS class 2), never all returns.
    No transfer of heights outside the convex hull of the control points.
    """
    pts = cloud(earlier_ground)
    base = np.asarray(base, dtype=float)
    if not (
        base.ndim == 2
        and base.shape == np.shape(changed) == np.shape(east) == np.shape(north)
    ):
        raise ValueError("Expected identically aligned two-dimensional grids")
    if not np.isfinite(base).all():
        raise ValueError("Fill no-data cells in the base before restoring the grade")
    raw = LinearNDInterpolator(pts[:, :2], pts[:, 2])(east, north)
    valid = np.isfinite(raw)
    old = gaussian_filter(np.where(valid, raw, base), surface_sigma)
    w = (
        gaussian_filter(np.asarray(changed, dtype=bool).astype(float), edge_sigma)
        * valid
    )
    return old * w + base * (1 - w), w


def main():
    parser = argparse.ArgumentParser(
        description="Fit an earlier turret from a cropped local ENZ table."
    )
    parser.add_argument(
        "points", type=Path, help="Comma-delimited E,N,Z in metres without header"
    )
    parser.add_argument("--centre", type=float, nargs=2, required=True)
    parser.add_argument("--peak", type=float, required=True)
    parser.add_argument("--radius", type=float, default=2.02)
    parser.add_argument("--slope", type=float, default=2.0)
    args = parser.parse_args()
    q = np.loadtxt(args.points, delimiter=",", ndmin=2)
    print(
        json.dumps(
            fit_spire(
                q,
                *args.centre,
                guess=args.peak,
                radius=args.radius,
                lower=args.peak - 5,
                upper=args.peak + 1,
                slope=args.slope,
            ),
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
