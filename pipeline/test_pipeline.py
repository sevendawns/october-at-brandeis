"""Run with python -m unittest discover -s pipeline."""

import json
import struct
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from coordinates import globalxy, local, utcparams
from study import build, surveys
from survey import fit_spire, restore_grade


class SurveyCase(unittest.TestCase):
    def test_conventions(self):
        for crs in (4326, 2249, 3857, 26986, 32619):
            p = local(*globalxy(205, 220, crs), crs)
            self.assertLess(np.linalg.norm(np.asarray(p) - [205, 220]), 0.002)
        v = utcparams()
        e, n, u = v["sunENU"]
        self.assertEqual(v["sunWeb"], [e, u, -n])
        self.assertAlmostEqual(np.linalg.norm([e, n, u]), 1)

    def test_missing_apex(self):
        s = surveys()
        self.assertFalse(s["fit"]["boundHit"])
        self.assertLess(abs(s["fit"]["cone"][2] - 68.392), 0.08)
        self.assertGreater(s["fit"]["cone"][2] - s["fit"]["highest"], 0.5)
        self.assertEqual(len(s["crossCheck"]["earlySigned"]), 3)
        self.assertLess(s["crossCheck"]["lateMedianAbs"], 0.10)
        with self.assertRaises(ValueError):
            fit_spire(np.full((10, 3), [0, 0, 65]), 0, 0)

    def test_hull(self):
        x, y = np.mgrid[-1:3, -1:3]
        z = np.full_like(x, 42)
        heights, mix = restore_grade(
            z, [[0, 0, 47], [1, 0, 48], [0, 1, 46]], x, y, x >= 0
        )
        self.assertEqual(heights[0, 0], 42)
        self.assertEqual(mix[0, 0], 0)
        self.assertTrue(np.isfinite(heights).all())
        self.assertGreater(heights[1, 1], 42)

    def test_export(self):
        with TemporaryDirectory() as tmp:
            build(Path(tmp))
            for name in ("maple", "gate"):
                buf = (Path(tmp) / (name + ".glb")).read_bytes()
                magic, version, size, n, tag = struct.unpack_from("<4sIIII", buf)
                self.assertEqual(
                    (magic, version, size, tag), (b"glTF", 2, len(buf), 0x4E4F534A)
                )
                doc = json.loads(buf[20 : 20 + n])
                self.assertEqual(len(doc["meshes"]), 2)
                self.assertEqual(doc["buffers"][0]["byteLength"] + 28 + n, size)
                for ac in doc["accessors"]:
                    self.assertGreater(ac["count"], 0)
