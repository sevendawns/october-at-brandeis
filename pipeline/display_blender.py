"""Tabulate Blender's installed display transform in linear-light RGB. No external LUT."""

from pathlib import Path

import bpy
import numpy as np

out = Path(__file__).resolve().parents[1] / "work/display"
out.mkdir(exist_ok=True, parents=True)
if not bpy.app.background:
    raise RuntimeError("Use Blender background mode with --factory-startup")
s = bpy.context.scene
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGB"
s.render.image_settings.color_depth = "16"
s.render.dither_intensity = 0
s.render.use_stamp = False
s.view_settings.exposure = 0
s.view_settings.gamma = 1
s.view_settings.view_transform = "AgX"
size = 48
b, g, r = np.indices((size, size, size), dtype="f") / (size - 1)
rgb = np.stack([r, g, b], axis=-1)
values = (np.exp2(rgb * np.log2(2049.0)) - 1) / 64.0
pixels = np.concatenate([values, np.ones_like(r[..., None])], -1)
image = bpy.data.images.new(
    "Response samples", size * size, size, alpha=True, float_buffer=True
)
image.colorspace_settings.name = "Linear Rec.709"
image.pixels.foreach_set(pixels.astype("f").ravel())
image.update()
for look, id in [
    ("None", "neutral"),
    ("AgX - Medium High Contrast", "medium"),
    ("AgX - High Contrast", "high"),
    ("AgX - Base Contrast", "base"),
]:
    try:
        s.view_settings.look = look
    except Exception as e:
        print(e)
        continue
    image.save_render(str(out / ("agx-" + id + ".png")), scene=s)
    print("Saved", look, id)
