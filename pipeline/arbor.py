"""Fork-aware deciduous and conifer growth. LODs share every large fork and crown centre.
The atlas is an alpha-tested, full-parallax terminal shoot. No view-facing billboards.
"""

import argparse
import math
import random
from math import cos, pi, sin
from pathlib import Path

import numpy as np
from botany import sample as at
from botany import spline
from mesh import Mesh, export, oz, unit

up = np.array([0.0, 0.0, 1.0])


def direction(t, h=0):
    return np.array([cos(t), sin(t), h])


def cross(a, b):
    return np.array(
        [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0],
        ]
    )


def orth(d):
    return unit(cross(d, up if abs(d[2]) < 0.94 else np.array([0, 1, 0])))


def lerp(a, b, t):
    return a + t * (b - a)


class Architect:
    def __init__(self, k):
        self.k = k
        self.fir = k == 4
        self.r = random.Random(94431 + k * 221)
        self.U = self.r.uniform
        self.parts = []
        self.shoots = []
        self.joints = []
        self.top = []
        self.leaf = [0, 1, 2, 0, 3, 1, 0, 1, 2, 2, 2, 1][k]

    def arc(self, base, end, steps, amount, bend):
        d = unit(end - base)
        s = orth(d)
        a = unit(cross(s, d))
        self.U(-0.22, 0.22)  # Keep the original seeded random sequence.
        v = np.linspace(0, 1, steps + 1)[:, None]
        result = base + (end - base) * v + bend * 4 * v * (1.0 - v)
        path = []
        for i, q in enumerate(result):
            o = math.sin(pi * i / steps) ** 0.52 * amount
            path.append(q + (self.U(-1, 1) * s + self.U(-1, 1) * a) * o)
        return np.array(path)

    def add(self, pts, r, r2, level):
        self.parts.append((np.array(pts), np.linspace(r, r2, len(pts)), level))

    def branch(self):
        if self.k >= 6:
            from botany import spec

            return spec(self)
        U = self.U
        lean = direction(U(0, 6.28)) * U(0.15, 1.35)
        root = U(2.35, 5.15)
        if self.fir:
            root = 1.75
            lean *= 0.38
        trunk = []
        for z in [
            -0.75,
            -0.24,
            0.0,
            0.13,
            0.36,
            0.82,
            1.53,
            2.4,
            *np.linspace(3.35, 16.7, 14),
        ]:
            q = (
                lean * (max(0, z) / 17) ** 0.89
                + direction(0.72 * z + self.k) * (0.016 + z * 0.012) * sin(z * 0.69)
                + up * z
            )
            trunk.append(q)
        radius = U(0.273, 0.363) if not self.fir else U(0.208, 0.295)
        rs = np.array(
            [
                radius
                * (1 - 0.94 * max(0, z[2] / 17))
                * (1 + 0.57 * math.exp(-max(0, z[2]) * 3.7))
                for z in trunk
            ]
        )
        self.parts.append((np.array(trunk), rs, 0))
        for k in range(8):
            v = direction(k * 2.4 + U(-0.4, 0.4))
            L = U(0.57, 1.57)
            p = np.array(
                [
                    v * 0.14 + up * 0.47,
                    v * 0.30 + up * 0.177,
                    v * 0.52 + up * 0.011,
                    v * 0.77 + up * U(-0.092, 0.031),
                    v * L - up * 0.135,
                    v * (L + 0.18) - up * 0.28,
                ]
            )
            self.add(p, U(0.084, 0.16), 0.017, 4)
        count = 46 if self.fir else [20, 24, 19, 23, 44, 21][self.k]
        phase = U(0, 6.28)
        for k in range(count):
            t = (k + U(0.02, 0.95)) / count
            origin = root + (16.52 - root) * t
            base = at(
                trunk,
                float(
                    np.interp(
                        origin, [p[2] for p in trunk], np.linspace(0, 1, len(trunk))
                    )
                ),
            )
            theta = phase + k * 2.39996 + U(-0.32, 0.32)
            d = direction(theta)
            side = direction(theta + pi / 2)
            if self.fir:
                radius = (1 - t) ** 0.70 * 5.37 * U(0.67, 1)
                high = U(-1.28, 0.05) * (1 - t)
            else:
                radius = (
                    (4.2 + 2.33 * math.sin(0.4 + t * 3.32))
                    * (1.0 - 0.43 * t * t)
                    * U(0.61, 1.07)
                )
                high = U(0.37, 3.75) * (1 - t) ** 0.25
                if k < 4:
                    high += U(0, 2.03)
                if k % 5 == 0:
                    high += U(0.9, 2.83)
                    radius *= 0.72
            end = base + radius * d + high * up
            bend = side * U(-0.71, 0.71) + up * U(-0.82, 0.36)
            if self.fir:
                bend = side * U(-0.32, 0.32) + up * U(-0.69, -0.12)
            path = self.arc(base, end, 7, 0.16 if not self.fir else 0.095, bend)
            rad = (
                (0.084 + 0.062 * (1 - t)) * U(0.74, 1.12)
                if not self.fir
                else (0.028 + 0.024 * (1 - t))
            )
            self.add(path, rad, 0.011, 1)
            fullbranches = 8 if not self.fir else 7
            # twigs at the end continue the parent direction rather than forming spherical masses
            self.top.append((end, unit(end - base), 1.0))
            for j in range(fullbranches + 1):
                u = 0.21 + 0.76 * (j + U(0.1, 0.87)) / (fullbranches + 1)
                v = at(path, u)
                sign = (-1) ** j
                a = theta + sign * U(0.58, 1.55)
                d2 = direction(a)
                span = U(1.35, 2.58) * (1.0 - u * 0.39)
                if self.fir:
                    span = U(0.36, 1.38) * (1 - t * 0.73)
                z = U(0.22, 2.74) if not self.fir else U(-0.45, 0.57)
                if t > 0.82:
                    z *= 0.57
                if j == fullbranches:
                    a = theta
                    v = end
                    d2 = d
                    z *= 0.7
                q = v + d2 * span + up * z
                p2 = self.arc(
                    v,
                    q,
                    4,
                    0.134 if not self.fir else 0.056,
                    d * U(-0.39, 0.38) + up * U(-0.464, 0.04),
                )
                self.add(p2, rad * 0.46 * (1.0 - 0.43 * u), 0.0065, 2)
                self.joints.append((q, unit(q - v), span))
                self.shoots.append((q, unit(q - p2[-2]), U(0.64, 1.11)))
                N = 4 if self.fir else 5
                if not self.fir and U(0, 1) < 0.16:
                    N = 2
                for m in range(N):
                    z0 = (m + U(0.18, 0.84)) / N
                    start = at(p2, z0 * 0.89 + 0.105)
                    ang = a + (-1) ** m * U(0.67, 1.8)
                    nd = unit(
                        direction(
                            ang, U(-0.53, 1.29) if not self.fir else U(-0.64, 0.48)
                        )
                    )
                    l = U(0.52, 1.24) if not self.fir else U(0.23, 0.57)
                    tip = start + nd * l
                    p3 = self.arc(start, tip, 2, 0.06, up * U(-0.09, 0.02))
                    self.add(
                        p3, 0.013 * (1 - 0.2 * z0) if not self.fir else 0.007, 0.0032, 3
                    )
                    if U(0, 1) < 0.115 and self.k != 4:
                        continue
                    self.shoots.append(
                        (tip, unit(nd + up * U(-0.22, 0.41)), U(0.61, 1.04))
                    )
                    for b in range(2 if U(0, 1) > 0.26 else 1):
                        axis = unit(
                            direction(ang + (-1) ** b * U(0.52, 1.32), U(-0.51, 1.11))
                        )
                        self.shoots.append((at(p3, U(0.21, 0.79)), axis, U(0.57, 1.07)))

    def grow(self, lod):
        U = random.Random(5962 + self.k + 127 * lod).uniform
        m = Mesh("tree" + str(self.k) + "_" + str(lod))
        bark = m.groups["bark"]
        for idx, (paths, radii, level) in enumerate(self.parts):
            sides = [
                [19, 8, 5, 3, 8],
                [10, 5, 3, 0, 5],
                [6, 3, 0, 0, 0],
                [5, 0, 0, 0, 0],
            ][lod][level]
            if not sides:
                continue
            # The portable generator sweeps the shared trunk as well. The site-specific
            # measured root socket and its scan-derived bark relief are separate passes.
            step = 1 if lod == 0 or level == 0 else (3 if lod == 2 else 2)
            points = paths[::step]
            rs = radii[::step]
            if len(points) < 2:
                continue
            if lod == 0 and len(points) > 2:
                points = spline(points)
                rs = np.interp(
                    np.linspace(0, len(rs) - 1, len(points)), np.arange(len(rs)), rs
                )
            if np.linalg.norm(points[-1] - paths[-1]) > 0.01:
                points = np.vstack([points, paths[-1]])
                rs = np.append(rs, radii[-1])
            d = unit(points[1] - points[0])
            x = orth(d)
            y = unit(cross(d, x))
            angles = np.linspace(0, 2 * pi, sides + 1)
            twist = U(-0.18, 0.18)
            last = None
            accum = 0
            for j, (o, r) in enumerate(zip(points, rs)):
                d = unit(points[min(j + 1, len(points) - 1)] - points[max(j - 1, 0)])
                x = unit(x - d * d.dot(x))
                y = unit(cross(d, x))
                th = angles + twist * 0.137 * j
                normals = x * np.cos(th)[:, None] + y * np.sin(th)[:, None]
                if level == 0:
                    r = r * (
                        1.0
                        + 0.081 * np.sin(5.04 * angles + o[2] * 0.33)
                        + 0.032 * np.sin(9.0 * angles - o[2] * 0.44)
                    )
                coords = o + normals * np.reshape(r, (-1, 1))
                if j > 0:
                    accum += np.linalg.norm(o - points[j - 1])
                uv = np.column_stack(
                    [angles * max(0.085, rs[0] * 0.76), np.full(sides + 1, accum)]
                )
                start = len(bark.v)
                bark.v.extend(coords)
                bark.n.extend(normals)
                bark.uv.extend(uv)
                bark.lm.extend(
                    [[min(1.0, max(0.33, 0.63 + o[2] * 0.39)), 0.0]] * (sides + 1)
                )
                if last is not None:
                    for v in range(sides):
                        x0 = last + v
                        x1 = start + v
                        bark.ix.extend(([x0, x0 + 1, x1 + 1], [x0, x1 + 1, x1]))
                last = start
        leaves = m.groups["leaves"]

        def shoot(v, d, l, mode):
            if self.fir and lod < 2:
                l *= 0.83
            if self.k == 9 and lod > 0:
                l *= 1.94
            s = orth(d)
            b = unit(cross(s, d))
            rot = U(-1.33, 1.33)
            tangent = unit(cos(rot) * s + sin(rot) * b)
            normal = unit(cross(tangent, d))
            if normal[2] < 0:
                normal *= -1.0
            # Bend of the shoot and crown-normal wrap avoid flat illumination.
            sn = unit((v - [0.0, 0.0, 10.8]) * [1.0, 1.0, 0.75])
            norm = unit(normal * 0.46 + sn * 0.68 + up * 0.28)
            width = l * U(0.68, 1.09)
            if self.k == 10:
                width *= 0.593 if lod < 2 else 0.717
            u = tangent * width * 0.5
            v1 = v + d * l * (0.97 if mode == 0 else 0.602)
            v0 = v - d * l * (0.04 if mode == 0 else 0.398)
            if lod == 0:
                corners = [v0 - u, v0 + u, v1 + u, v1 - u]
            else:
                # A small saddle on the distant twig bundles keeps them volumetric under grazing views.
                fold = normal * l * (0.153 if lod == 1 else 0.178)
                corners = [v0 - u + fold, v0 + u - fold, v1 + u + fold, v1 - u - fold]
            tile = int(U(0, 3.999))
            s0 = tile * 0.25
            t0 = 1.0 - self.leaf * 0.25
            uv = [
                (s0 + 0.002, t0 - 0.248),
                (s0 + 0.248, t0 - 0.248),
                (s0 + 0.248, t0 - 0.002),
                (s0 + 0.002, t0 - 0.002),
            ]
            hue = U(0.63, 1.231)
            shade = min(
                1.0, 0.41 + 0.077 * np.linalg.norm((v - [0, 0, 10.8]) * [1, 1, 1.03])
            )
            leaves.face(corners, uv, [unit(norm + (p - v) * 0.25) for p in corners])
            leaves.lm.extend([[hue, shade]] * 4)

        if lod == 0:
            for s in self.shoots:
                shoot(*s, 0)
        elif lod == 1:
            for j, (v, d, l) in enumerate(self.joints):
                for i in range(3):
                    a = U(0, 2 * pi)
                    dr = direction(a, U(-1, 1))
                    if self.k == 10:
                        dr = dr * 0.314
                    shoot(v - dr * U(0.02, 0.68), unit(d + dr), U(1.18, 2.34), 1)
        elif lod == 2:
            for v, d, l in self.joints:
                if self.fir and U(0, 1) < 0.42:
                    continue
                shoot(
                    v,
                    unit(
                        d
                        + direction(U(0, 2 * pi), U(-0.45, 0.58))
                        * (0.248 if self.k == 10 else 1.0)
                    ),
                    U(2.4, 3.8),
                    2,
                )
        else:
            for v, d, l in self.top:
                if self.fir and U(0, 1) < 0.59:
                    continue
                for i in range(2):
                    shoot(
                        v - d * U(0.1, 1.6),
                        unit(d + direction(U(0, 2 * pi), U(-0.57, 0.83))),
                        U(3.69, 6.08),
                        2,
                    )
        groups = m.arrays()
        for p, n, uv, lm, f in groups.values():
            p[:, 2] += oz
        return m.key, dict(type=self.k, lod=lod), groups


def grow_tree(kind, levels):
    tree = Architect(kind)
    tree.branch()
    return [tree.grow(lod) for lod in levels]


if __name__ == "__main__":
    ap = argparse.ArgumentParser(
        description="Export matching structural LODs of a campus tree."
    )
    ap.add_argument("output", type=Path)
    ap.add_argument("--kind", type=int, choices=range(10), default=6)
    ap.add_argument("--lod", type=int, choices=range(4), nargs="+", default=[1, 2, 3])
    args = ap.parse_args()
    parts = grow_tree(args.kind, sorted(set(args.lod)))
    for name, meta, groups in parts:
        print(name, {k: len(v[4]) for k, v in groups.items()})
    export(args.output, parts)
