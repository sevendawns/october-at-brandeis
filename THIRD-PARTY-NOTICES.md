# Third-party notices

Last checked for the 1.0.0-rc.1 candidate. A name in this document identifies a source or a depicted subject. It does not imply endorsement. Keep this file and the referenced notices with any redistributed copies to which they apply.

## Software

| Component | Where it is used | Notice |
| --- | --- | --- |
| [Three.js r180](https://github.com/mrdoob/three.js/tree/r180) | Local modules, GLTFLoader, Reflector and BufferGeometryUtils under `web/vendor` | MIT. [Copyright © 2010–2025 three.js authors](web/vendor/LICENSE) |
| [meshoptimizer 0.22](https://github.com/zeux/meshoptimizer/tree/v0.22) | MeshoptDecoder module and its embedded decoder in the Three.js distribution | MIT. [Copyright © 2016–2024 Arseny Kapoulkine](licenses/meshoptimizer.txt) |
| [Electron 45.8.2 for Windows x64](https://github.com/electron/electron/releases/tag/v45.8.2) | Windows player only, including its Chromium and Node runtime | See `Runtime/LICENSE` and `Runtime/LICENSES.chromium.html` in that ZIP. Upstream binaries keep their own notices. |
| [Playwright](https://github.com/microsoft/playwright) | Optional browser QA and icon export | Apache-2.0. Installed separately via npm. |
| [Blender](https://www.blender.org/) with Cycles and its AgX display transform | Offline illumination and sampled display response | See [Blender licensing](https://www.blender.org/about/license/) and [AgX](https://github.com/sobotka/AgX). The pack contains calculated lighting and sampled responses. Blender and its color-management installation are separate tools. |

The optional Python workflow uses NumPy, SciPy, Shapely/GEOS, mapbox-earcut, pyproj/PROJ, tzdata, Astral, and optionally OpenCV and Pillow. FFmpeg is an optional capture tool. Obtain those programs separately subject to their respective licenses. The browser build brings its own Three.js modules. No external JavaScript service is required.

## Sound

These credits apply to both seasonal MP3s and to any excerpt in the tour.

- [Salamander Grand Piano](https://github.com/Tonejs/audio/blob/master/salamander/README), **Alexander Holm**, [Creative Commons Attribution 3.0 Unported](https://creativecommons.org/licenses/by/3.0/). Individual notes from the Tonejs/audio distribution were transposed, enveloped, filtered, spatialized and mixed into the original recordings. Retain this attribution.
- [Versilian Studios Chamber Orchestra 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/blob/master/LICENSE), **Versilian Studios**, CC0. Cello and clarinet samples were edited and mixed. The two instrument libraries are not distributed as sample collections here.
- **Joseph Sardin**, [BigSoundBank](https://bigsoundbank.com/), CC0. Edited, filtered and assembled as short surface-specific variants in `sound/shoe.ogg` and `sound/crust.ogg`. Sources include [concrete](https://bigsoundbank.com/fast-steps-on-concrete-s1319.html), [shoe](https://bigsoundbank.com/footsteps-shoe-on-concrete-s0514.html), [stone stair](https://bigsoundbank.com/step-shoe-on-stone-staircase-s0606.html), [short grass](https://bigsoundbank.com/steps-in-the-short-grass-s0854.html), [grass](https://bigsoundbank.com/steps-in-the-grass-slow-s1253.html), [gravel](https://bigsoundbank.com/steps-on-gravels-s0510.html), [leaves](https://bigsoundbank.com/feet-in-leaves-2-s2889.html), [fresh snow](https://bigsoundbank.com/footstep-in-the-snow-2-s2890.html) and [packed snow](https://bigsoundbank.com/steps-in-the-snow-3-s3363.html).
- **stephan**, [Restaurant ambience.ogg](https://commons.wikimedia.org/wiki/File:Restaurant_ambience.ogg), public domain per the source page. Edited into the distant conversation bed. Wind, leaf noise, water, animal calls and the distant bell are designed effects. None of the sounds documents an event at the university.
- The tour contains existing tracks with level changes, trims and a crossfade. The browser mixes the transport and ambience live. [CC0 terms](https://creativecommons.org/publicdomain/zero/1.0/).

## Material sources

The [material register](docs/materials.md) lists known scan identifiers, artist names where recorded, processing and local families. Poly Haven and ambientCG source assets are offered under CC0. Project-authored layout and detail layers are subject to [asset terms](ASSET-LICENSE.md) where applicable. Website designs, previews, trademarks and editorial pages are outside those grants.

## Geographic and scientific inputs

- [USGS 3DEP](https://www.usgs.gov/3d-elevation-program), [MassGIS](https://www.mass.gov/info-details/learn-about-massgis-data), [City of Waltham GIS](https://www.city.waltham.ma.us/1664/GIS) and [2016 land cover with NOAA C-CAP](https://www.mass.gov/info-details/massgis-data-2016-land-coverland-use). Used to interpret and model grades, surfaces, structures, tree masses and context. The map is drawn from project geometry. Each original data source has its own conditions. Local-government derivative rights remain an item for review.
- Data were provided by the USA National Phenology Network and the many participants who contribute to its Nature’s Notebook program. [Status and intensity data](https://doi.org/10.5066/F78S4N1V), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The project aggregated and transformed observations for seasonal color and density. See the [full credit and transformations](web/phenology.txt).
- Contains modified Copernicus Sentinel data 2016. Landsat imagery courtesy of the U.S. Geological Survey. Limited subsets were screened for cloud and quality and aggregated into seasonal context. See [data credits](web/phenology.txt).
- The [2015 WorldView service](https://www.mass.gov/info-details/massgis-data-2015-satellite-imagery) was used as a visual reference only. Its image files are excluded from distribution. No orthophotos, satellite scenes, municipal data downloads, field point clouds, source maps, scanned drawings or documentary footage are included.

## Depicted works

The [object register](docs/art.md) identifies artwork and architectural context, including works with uncertain titles or placements. These scenes include university and other institutional signs and marks. The MIT license does not grant rights in those subjects. See the [scope of the offer](ASSET-LICENSE.md) and [correction procedure](DISCLAIMER.md#rights-and-corrections).
