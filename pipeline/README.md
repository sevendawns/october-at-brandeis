# The missing peak

[Open the campus guide](../README.md) · [How the rendering works](../docs/engine.md) · [Evidence and uncertainty](../docs/history.md)

![Orbit a stone gateway and inspect the estimated height of its tower.](../docs/media/study.jpg)

A laser pulse has to hit the tip of a roof for the highest return to measure its full height. It need only hit the slope to tell us something about the roof. This workshop uses that distinction to build a gate, check a historical landmark and grow a maple. The campus player is a separate, much larger example.

## 1. See it in a browser

From the **repository root**, run `npm run sample` or `node tools/serve.mjs --sample --open`. All the inputs for this view are in [web/sample](../web/sample/). No pack, package install or network connection is needed.

- Drag to orbit. Zoom to see how the stones in the arch follow its curve.
- Choose **Cone fit**, then **Returns**. Compare the highest measured return to the fitted tip. **Reset view** brings the study back into frame.
- Switch to **Winter**. Check the silhouette without the leaves. This lightweight study has its own renderer. For the campus snow, wind and hybrid lighting, see [the engine notes](../docs/engine.md).

There are 26 synthetic returns on the selected roof. The highest is at 67.693 m and the estimated apex is at 68.427 m, about **73 cm higher**. The median absolute vertical residual is about 5.6 cm. A small residual indicates agreement with the sampled slope. It cannot tell us whether the builder installed a finial.

## 2. Build it yourself

All commands below start at the repository root. Use a current Python with binary wheels for the packages in [requirements.txt](requirements.txt). Python 3.14.5 was used for the local reference run. A virtual environment keeps the authoring tools separate from the player.

```sh
python -m venv .venv
# Windows PowerShell
.\.venv\Scripts\Activate.ps1
# In a POSIX shell use this instead
# . .venv/bin/activate
python -m pip install -r pipeline/requirements.txt
python -m unittest discover -s pipeline -p "test_*.py"
python pipeline/coordinates.py
python pipeline/study.py --out work/first-study
python pipeline/arbor.py work/tree.glb --kind 6 --lod 1 2 3
```

If activation is unavailable, invoke the environment's Python directly. The source includes the generated example so you can compare it to your output. The first study creates `gate.glb`, `maple.glb` and `study.json`. The GLBs hold structural meshes and material keys. [study.js](../web/sample/study.js) adds the presentation, including the canopy. Generic model viewers may show simpler surfaces or several LODs at once.

**Try a change.** In a development checkout, change the synthetic sampling radius in [study.py](study.py) to widen the gap around the peak. Run `python pipeline/study.py` without `--out` to refresh the three tracked study files, then reload the browser. Record both the change in maximum measured height and the change in fit. Keep your working version separate from the reference. Never infer accuracy solely from a fit on generated observations.

The local environment used NumPy 2.5.5, SciPy 1.18.1, Shapely 2.2.0, mapbox-earcut 2.1.0, pyproj 3.8.0, Astral 3.2 and tzdata 2026.6. The requirements specify compatibility ranges. Other native math or triangulation builds can change final floating-point bits. Use the tests for structural and numerical checks.

### Read the code in small pieces

| Module | Reusable part | What needs local judgment |
| --- | --- | --- |
| [coordinates.py](coordinates.py) | Axis order, projected offsets, grid convergence, sun vector and round trips | Datum, time zone, survey units and origin |
| [survey.py](survey.py) | Bounded robust cone fit, two-epoch gable check, interpolated grade repair | Roof masks, radius, model family and terrain support |
| [mesh.py](mesh.py) | Triangulated faces with openings, sweeps, grouping and GLB export | Facade rhythm, corner treatment, material keys and texel scale |
| [study.py](study.py) | Synthetic points, a roof derived from the fit and a parameterized gateway | Illustrative proportions and ground datum |
| [botany.py](botany.py) and [arbor.py](arbor.py) | Branching, tapered wood, roots and structural levels of detail | Species, pruning, exposure, age and planting constraints |

In the survey frame, a roof return at `(E,N,H)` predicts an elevation `H = apex − slope × hypot(E − centreE, N − centreN)`. Fit the centre, slope and apex together with a bounded soft-L1 loss. Watch the point count, angular coverage, residual and proximity to the limits. A centre pinned to the search boundary is a reason to check the mask. A flat dormer is a reason to change the model.

## 3. Bring two survey dates

This part is optional. You need your own authorized, local LAZ-backed [Entwine Point Tiles](https://entwine.io/en/latest/entwine-point-tile.html) subsets, including `ept.json`, the intersecting `ept-hierarchy` files and `ept-data` tiles. No survey is fetched automatically. The [USGS catalog](https://www.usgs.gov/tools/lidarexplorer) and the following collection descriptors help identify the inputs. Catalogs and tile layouts can change.

- [MA_NE_CMGP_Sandy_Z19_A1_2015](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/MA_NE_CMGP_Sandy_Z19_A1_2015/ept.json) supplied the earlier geometry. The local observations are from December **2013**.
- [MA_CentralEastern_1_2021](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/MA_CentralEastern_1_2021/ept.json) supplied the later check on the surviving part of the building.

For these crops the horizontal input uses EPSG:3857. Project to NAD83 / UTM zone 19N (EPSG:26919) and subtract the projected position of longitude −71.260425°, latitude 42.368454°. Projected metres are east, north. Heights in the following example are **already NAVD88 metres**. Verify the survey metadata before passing the flag. It confirms the input and does no vertical conversion. The 50 m scene elevation offset belongs at export, after measuring in a common datum. The player uses east, up, negative north.

Place the two local subsets under `work/early-ept` and `work/late-ept`. With their hierarchies present, `--plan` prints the tile keys and expected counts. No output array is created in that mode. Missing intersecting hierarchy branches cause a failure. Retain the coarser levels too, since EPT points are additive across levels.

```sh
python -m pip install laspy==2.7.0 lazrs==0.9.0
python pipeline/clip_ept.py work/early-ept work/early.npy --rect 342 -200 419 -65 --depth 14 --plan
python pipeline/clip_ept.py work/late-ept work/late.npy --rect 381 -206 421 -170 --depth 13 --plan
python pipeline/clip_ept.py work/early-ept work/early.npy --rect 342 -200 419 -65 --depth 14 --navd88-metres
python pipeline/clip_ept.py work/late-ept work/late.npy --rect 381 -206 421 -170 --depth 13 --navd88-metres
python pipeline/check_castle.py work/early.npy work/late.npy
```

The cropper requires fresh output names. The local reference produced **32,352** rows from 23 earlier nodes and **30,014** from 16 later nodes. Columns are east, north, height, classification, intensity, return number and total returns. Check that your bounding rectangle, node depth and vertical limits suit your dataset. The default vertical search is local to this campus.

**Only have LAS, XYZ or your own synthetic cloud?** Export each epoch to a finite NumPy table with at least the first three columns in the same frame. For another site, replace the masks and search centres in [check_castle.py](check_castle.py). Do not use the Waltham bounds on arbitrary roofs. The example in [study.py](study.py) exercises the fit and grade logic without source tiles.

The three tower fits use the earlier returns. The later gable provides a check where the building survived. A later building in place of an older one cannot validate the earlier facade. For the actual elevations and residuals, see [the castle study](../docs/history.md).

## Display response

To see how a browser can approximate an offline display transform, run Blender from the repository root with its own color configuration. The second step uses the virtual environment above with OpenCV. The reference run used Blender 5.3.0 and OpenCV 5.0.0.

```sh
python -m pip install opencv-python-headless
blender --background --factory-startup --disable-autoexec --offline-mode --python-exit-code 1 --python pipeline/display_blender.py
python pipeline/display_pack.py
```

[display_blender.py](display_blender.py) samples a grid through four looks. [display_pack.py](display_pack.py) packs the sampled response into 48³ RGBA16F tables, checks a neutral ramp and writes `work/display/view.json`. Compare the hashes for `agx-base`, `agx-neutral`, `agx-medium` and `agx-high` with the matching `gi/` entries in the campus lock. All four matched in the reference run. Other Blender versions or color configurations may differ. These tables describe display response only. Rebuilding the site's irradiance receivers, visibility probes, artwork, road masks and all facade packets would require additional site data and authoring.

[Study resource terms](../ASSET-LICENSE.md) · [Credits](../CREDITS.md) · [Development notes](../docs/process.md)
