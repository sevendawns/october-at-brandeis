"""Crop a *local*, LAZ-backed Entwine Point Tile subset to common campus coordinates.

Missing hierarchy branches or tiles abort the run. Treat the date of survey
separately from file names and catalog release dates. The preflight prints
only counts and the relative tile manifest. This script never downloads.
"""

import argparse
import json
import re
from pathlib import Path

import numpy as np
from coordinates import globalxy, local


def tiles(source, rect, depth, z_bounds, crs):
    m = json.loads((source / "ept.json").read_bytes())
    if m["dataType"] != "laszip" or int(m["srs"]["horizontal"]) != crs:
        raise ValueError("Check the EPT horizontal CRS and laszip encoding")
    bounds = np.array(m["bounds"])
    if len(bounds) != 6:
        raise ValueError("Invalid bounds")
    ext = bounds[3:] - bounds[:3]
    x0, y0, x1, y1 = rect
    if x1 <= x0 or y1 <= y0 or z_bounds[0] >= z_bounds[1]:
        raise ValueError("Empty extent")
    east, north = np.meshgrid(np.linspace(x0, x1, 9), np.linspace(y0, y1, 9))
    x, y = globalxy(east.ravel(), north.ravel(), crs)
    lo = np.array([min(x), min(y), z_bounds[0]])
    hi = np.array([max(x), max(y), z_bounds[1]])

    def overlaps(key):
        if not re.fullmatch(r"\d{1,2}-\d{1,12}-\d{1,12}-\d{1,12}", key):
            raise ValueError("Unexpected EPT node")
        d, i, j, k = map(int, key.split("-"))
        if d > depth:
            return False
        step = ext / (1 << d)
        p = bounds[:3] + step * [i, j, k]
        return (p <= hi).all() and (p + step >= lo).all()

    seen = set()
    todo = ["0-0-0-0"]
    nodes = {}
    while todo:
        root = todo.pop()
        if root in seen:
            raise ValueError("Repeated hierarchy node")
        seen.add(root)
        sub = json.loads((source / "ept-hierarchy" / (root + ".json")).read_bytes())
        for key, count in sub.items():
            if not overlaps(key):
                continue
            if count == -1:
                todo.append(key)
            elif count > 0:
                nodes[key] = count
    return nodes


def crop(source, rect, nodes, crs):
    import laspy

    x0, y0, x1, y1 = rect
    for key, count in nodes.items():
        points = laspy.read(
            source / "ept-data" / (key + ".laz"), laz_backend=laspy.LazBackend.Lazrs
        )
        if len(points.points) != count:
            raise ValueError("Node count mismatch at " + key)
        x, y = local(np.asarray(points.x), np.asarray(points.y), crs)
        ok = (x >= x0) & (x <= x1) & (y >= y0) & (y <= y1)
        if not np.any(ok):
            continue
        values = [
            x,
            y,
            points.z,
            points.classification,
            points.intensity,
            points.return_number,
            points.number_of_returns,
        ]
        yield np.column_stack([np.asarray(v)[ok] for v in values]).astype("<f4")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "source",
        type=Path,
        help="Local folder containing ept.json and the hierarchy/data subdirectories",
    )
    ap.add_argument(
        "output",
        type=Path,
        help="New .npy path for local EN, survey Z, class, intensity, return, return count",
    )
    ap.add_argument(
        "--rect",
        type=float,
        nargs=4,
        metavar=("WEST", "SOUTH", "EAST", "NORTH"),
        required=True,
    )
    ap.add_argument("--crs", type=int, default=3857)
    ap.add_argument("--depth", type=int, choices=range(0, 26), required=True)
    ap.add_argument(
        "--z-nodes",
        type=float,
        nargs=2,
        default=(5, 145),
        help="Coarse vertical node bounds in the source datum",
    )
    ap.add_argument(
        "--plan",
        action="store_true",
        help="List required node keys without loading LAZ files",
    )
    ap.add_argument(
        "--navd88-metres",
        action="store_true",
        help="Confirm source elevations are already in metres on NAVD88",
    )
    args = ap.parse_args()
    nodes = tiles(args.source, args.rect, args.depth, args.z_nodes, args.crs)
    if not nodes:
        ap.error("No intersecting nodes")
    if args.plan:
        print(json.dumps(nodes, indent=2))
        return
    if not args.navd88_metres:
        ap.error("Verify vertical units and datum before using --navd88-metres")
    if args.output.suffix != ".npy":
        ap.error("Use a new .npy file")
    rows = list(crop(args.source, args.rect, nodes, args.crs))
    if not rows:
        ap.error("No points survived the crop")
    values = np.vstack(rows)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    with args.output.open("xb") as f:
        np.save(f, values, allow_pickle=False)
    print(len(nodes), "nodes,", len(values), "points")


if __name__ == "__main__":
    main()
