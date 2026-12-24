"""GLB writer and metre-scale construction primitives. Input EN + NAVD88. Mesh coordinates are local at export."""

import collections
import json
import struct

import mapbox_earcut as ear
import numpy as np
from shapely.geometry.polygon import orient

oz = 50.0


def polys(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield geometry
    elif geometry.geom_type in ("MultiPolygon", "GeometryCollection"):
        for g in geometry.geoms:
            yield from polys(g)


def vec(a, b):
    return np.array([a, b], float)


def unit(v):
    return v / max(1e-9, np.linalg.norm(v))


def cross2(v):
    return np.array([-v[1], v[0]])


def lift(xy, z):
    return [xy[0], xy[1], z]


def corners(p):
    return np.asarray(p.exterior.coords)[:-1, :2]


def paint(mat, col=None):
    return mat if col is None else mat + "@" + str(col).replace("#", "")


def triang(poly):
    parts = [np.array(x.coords)[:-1, :2] for x in [poly.exterior, *poly.interiors]]
    v = np.vstack(parts).astype("f8")
    ix = ear.triangulate_float64(
        v, np.cumsum([len(x) for x in parts], dtype="u4")
    ).reshape(-1, 3)
    return v, ix


class Batch:
    def __init__(self):
        self.v = []
        self.n = []
        self.uv = []
        self.lm = []
        self.ix = []

    def face(self, v, uv, n=None, ix=None):
        if n is None:
            a, b, c = v[:3]
            ba = np.subtract(b, a)
            ca = np.subtract(c, a)
            normal = np.array(
                [
                    ba[1] * ca[2] - ba[2] * ca[1],
                    ba[2] * ca[0] - ba[0] * ca[2],
                    ba[0] * ca[1] - ba[1] * ca[0],
                ]
            )
            size = np.linalg.norm(normal)
            if size < 1e-8:
                return
            n = [normal / size] * len(v)
        start = len(self.v)
        self.v.extend(v)
        self.n.extend(n)
        self.uv.extend(uv)
        if ix is None:
            self.ix.append([start, start + 1, start + 2])
            if len(v) == 4:
                self.ix.append([start, start + 2, start + 3])
        else:
            self.ix.extend(np.asarray(ix) + start)

    def arrays(self):
        p = np.asarray(self.v, dtype="f").copy()
        n = np.asarray(self.n, dtype="f").copy()
        f = np.asarray(self.ix, dtype="u4")
        uv = np.asarray(self.uv, dtype="f").copy()
        lm = np.asarray(self.lm, dtype="f") if len(self.lm) > 0 else None
        return p, n, uv, lm, f


class Mesh:
    def __init__(self, key, meta=None):
        self.key = key
        self.meta = meta or {}
        self.groups = collections.defaultdict(Batch)

    def face(self, mat, xyz, uv=None, n=None, ix=None):
        if uv is None:
            uv = [
                (0, 0),
                (np.linalg.norm(np.subtract(xyz[1], xyz[0])), 0),
                (
                    np.linalg.norm(np.subtract(xyz[1], xyz[0])),
                    np.linalg.norm(np.subtract(xyz[-1], xyz[0])),
                ),
                (0, np.linalg.norm(np.subtract(xyz[-1], xyz[0]))),
            ]
        self.groups[mat].face(xyz, uv[: len(xyz)], n, ix)

    def wall(self, mat, a, b, lo, hi, u=0, normals=None):
        # normals point to the right of a -> b
        v = u + np.linalg.norm(np.subtract(b, a))
        l, k = (
            lo
            if isinstance(lo, (list, tuple, np.ndarray)) and np.ndim(lo) > 0
            else [lo] * 2
        )
        h, g = (
            hi
            if isinstance(hi, (list, tuple, np.ndarray)) and np.ndim(hi) > 0
            else [hi] * 2
        )
        start = (
            getattr(self, "courseOffset", 0)
            if mat.split("@")[0] in ("buff", "redstone")
            else 0.0
        )
        self.face(
            mat,
            [lift(a, l), lift(b, k), lift(b, g), lift(a, h)],
            [
                (start + u, l - 50),
                (start + v, k - 50),
                (start + v, g - 50),
                (start + u, h - 50),
            ],
            normals,
        )
        return v

    def slab(self, mat, g, lo, hi, smooth=False, roof=None):
        for part in polys(g):
            p = orient(part, 1)
            for o in [p.exterior, *p.interiors]:
                xy = np.array(o.coords)[:, :2]
                u = 0
                for i, (v, w) in enumerate(zip(xy, xy[1:])):
                    ns = None
                    if smooth:
                        n1 = lift(-cross2(unit(w - xy[(i - 1) % (len(xy) - 1)])), 0)
                        n2 = lift(-cross2(unit(xy[(i + 2) % (len(xy) - 1)] - v)), 0)
                        ns = [n1, n2, n2, n1]
                    u = self.wall(mat, v, w, lo, hi, u, ns)
            self.cap(roof or mat, p, hi)
            self.cap(mat, p, lo, True)

    def cap(self, mat, g, z, down=False):
        for p in polys(g):
            v, f = triang(p)
            if not len(f):
                continue
            if down:
                f = f[:, ::-1]
            self.face(
                mat, [lift(x, z) for x in v], v, [[0, 0, -1 if down else 1]] * len(v), f
            )

    def strip(self, mat, a, b, w, lo, hi, top=True, under=False):
        axis = unit(np.subtract(b, a))
        v = cross2(axis) * w * 0.5
        p = [a - v, b - v, b + v, a + v]
        if (hi - lo) < 0.00001:
            return
        for i in range(4):
            self.wall(mat, p[i], p[(i + 1) % 4], lo, hi)
        if top:
            self.face(mat, [lift(z, hi) for z in p], p, n=[[0, 0, 1]] * 4)
        if under:
            self.face(
                mat, [lift(z, lo) for z in reversed(p)], p[::-1], n=[[0, 0, -1]] * 4
            )

    def block(self, mat, center, e, w, d, lo, hi, **opts):
        half = np.asarray(e) * w * 0.5
        self.strip(mat, center - half, center + half, d, lo, hi, **opts)

    def tube(self, mat, a, b, r, R=None, steps=8, close=False):
        if R is None:
            R = r
        a, b = np.array(a, float), np.array(b, float)
        z = unit(b - a)
        x = unit(np.cross(z, [0, 0, 1] if abs(z[2]) < 0.8 else [0, 1, 0]))
        y = np.cross(z, x)
        theta = np.linspace(0, 2 * np.pi, steps + 1)
        normals = x[None, :] * np.cos(theta[:, None]) + y[None, :] * np.sin(
            theta[:, None]
        )
        v = a[None, :] + normals * r
        w = b[None, :] + normals * R
        d = np.linalg.norm(a - b)
        for i in range(steps):
            j = i + 1
            self.face(
                mat,
                [v[i], v[j], w[j], w[i]],
                [
                    (theta[i] * r, 0),
                    (theta[j] * r, 0),
                    (theta[j] * R, d),
                    (theta[i] * R, d),
                ],
                [normals[i], normals[j], normals[j], normals[i]],
            )
            if close:
                self.face(mat, [b, w[i], w[j]], [[0, 0], [r, 0], [0, r]], [z] * 3)

    def arrays(self):
        return {k: b.arrays() for k, b in self.groups.items() if len(b.ix)}


materials = {
    "valders": "d6d0c4",
    "buff": "c6b69e",
    "sandbrick": "d5c5ac",
    "bank": "968570",
    "fieldstone": "867665",
    "limestone": "cec6b6",
    "walk": "999283",
    "leaves": "bd6626",
    "bark": "534638",
    "bitumen": "554f49",
    "brick": "944f38",
    "tan": "bd9375",
    "roof": "454343",
    "frame": "432d23",
    "trim": "9d9c92",
    "glass": "48535b",
    "shadow": "252327",
    "wood": "905833",
    "terrain": "83904a",
    "pond": "35474a",
    "bronze": "493f36",
    "sill": "948c7a",
    "copper": "426d60",
    "concrete": "a89d8c",
    "white": "dfd9ce",
    "soil": "655544",
    "paper": "c2af98",
}


def rgb(mat):
    return mat.split("@")[1] if "@" in mat else materials.get(mat, "898788")


def export(path, parts, vertical_origin=oz):
    binary = bytearray()
    doc = {
        "asset": {"version": "2.0", "generator": "October at Brandeis / survey mesh"},
        "scenes": [{"nodes": []}],
        "scene": 0,
        "nodes": [],
        "meshes": [],
        "materials": [],
        "bufferViews": [],
        "accessors": [],
    }

    def array(v, idx=False):
        a = np.ascontiguousarray(v)
        start = len(binary)
        binary.extend(a.tobytes())
        while len(binary) % 4:
            binary.append(0)
        i = len(doc["accessors"])
        doc["bufferViews"].append(
            dict(
                buffer=0,
                byteOffset=start,
                byteLength=a.nbytes,
                target=34963 if idx else 34962,
            )
        )
        d = dict(
            bufferView=i,
            componentType=(5123 if a.itemsize == 2 else 5125) if idx else 5126,
            count=len(a),
            type="SCALAR" if idx else "VEC" + str(a.shape[1]),
        )
        if not idx and a.shape[1] == 3:
            d.update(min=a.min(axis=0).tolist(), max=a.max(axis=0).tolist())
        doc["accessors"].append(d)
        return i

    mt = {}
    for key, meta, groups in parts:
        if not groups:
            continue
        i = len(doc["nodes"])
        doc["nodes"].append(dict(name=key, mesh=i, extras=meta))
        doc["scenes"][0]["nodes"].append(i)
        mesh = dict(name=key, primitives=[])
        for mat, buffers in groups.items():
            p, n, uv, light, f, *extra = buffers
            if not len(f):
                continue
            if not np.isfinite(p).all() or f.max() >= len(p):
                raise ValueError((key, mat))
            if mat not in mt:
                mt[mat] = len(mt)
                c = [(a / 255) ** 2.2 for a in bytes.fromhex(rgb(mat))]
                glass = mat.split("@")[0] in ("glass", "pane", "igu", "autoscreen")
                entry = dict(
                    name=mat,
                    pbrMetallicRoughness=dict(
                        baseColorFactor=c + [0.45 if glass else 1],
                        roughnessFactor=0.13 if glass else 0.78,
                        metallicFactor=0.02,
                    ),
                )
                if glass:
                    entry.update(alphaMode="BLEND", doubleSided=True)
                doc["materials"].append(entry)
            attr = {
                "POSITION": array(
                    np.column_stack(
                        (p[:, 0], p[:, 2] - vertical_origin, -p[:, 1])
                    ).astype("f")
                ),
                "NORMAL": array(
                    np.column_stack((n[:, 0], n[:, 2], -n[:, 1])).astype("f")
                ),
                "TEXCOORD_0": array(
                    np.column_stack((uv[:, 0], 1 - uv[:, 1])).astype("f")
                ),
            }
            if extra:
                for key2, values in extra[0].items():
                    assert key2.startswith("_") and len(values) == len(p)
                    attr[key2] = array(np.asarray(values, dtype="f"))
            if light is not None:
                if meta.get("probed"):
                    attr["_SUPPORT"] = array(light.astype("f"))
                else:
                    attr["TEXCOORD_1"] = array(
                        np.column_stack((light[:, 0], 1 - light[:, 1])).astype("f")
                    )
            mesh["primitives"].append(
                dict(
                    attributes=attr,
                    indices=array(
                        f.ravel().astype("u2" if len(p) < 65536 else "u4"), True
                    ),
                    material=mt[mat],
                )
            )
        doc["meshes"].append(mesh)
    doc["buffers"] = [dict(byteLength=len(binary))]
    js = bytearray(
        json.dumps(
            doc, ensure_ascii=False, separators=(",", ":"), default=lambda x: x.item()
        ).encode("utf8")
    )
    while len(js) % 4:
        js.extend(b" ")
    path.parent.mkdir(exist_ok=True, parents=True)
    with path.open("wb") as file:
        file.write(
            struct.pack(
                "<4sIIII", b"glTF", 2, len(js) + len(binary) + 28, len(js), 0x4E4F534A
            )
        )
        file.write(js)
        file.write(struct.pack("<II", len(binary), 0x004E4942))
        file.write(binary)
    return len(binary)
