# Choosing an October

A present-day scan would put a building in the wrong decade. The reconstruction starts with the question **what could someone have seen from this path in the fall of 2016?** It uses separate evidence for existence, dimensions and appearance.

## A date for geometry, a date for light

- The scene represents the main outdoor campus in Waltham, Massachusetts. **24 October 2016, 4 p.m. EDT** is the chosen instant for the autumn sun. It fixes a lighting problem. No observation establishes the exact sky, foliage, crowds or shadows at that minute.
- **24 December 2016, 6 p.m.** is an imagined winter evening on the same grounds. Snow depth, moonlight, decorated trees, window lights and the soundscape are interpretations. They make no claim about that evening's weather or the university's holiday program.
- The map covers 1,200 × 1,088 metres. Terrain and silhouettes extend beyond the walkable centre to give views over the hillside. The map and terrain have different extents. An exterior landmark can be present without an accessible interior.

## Case study · Usen Castle before Skyline

In [January 2016](https://www.brandeis.edu/president/past/lynch-letters/2016-01-25.html) the university described a plan to retain A and B, including Chum’s, and remove C, D, E and Schwartz Castle after the following spring semester. The [2017 housing account](https://www.brandeis.edu/magazine/2017/summer/the-brief/dorm.html) and [2018 Skyline report](https://www.brandeis.edu/now/2018/september/skyline-video.html) help bound the change. The walk includes the earlier connected complex, the separate Schwartz volume and the old coffeehouse approach. Skyline would be an anachronism here.

Start the reconstruction with the earlier roofs and the earlier ground beneath them. Use the later point set where independent evidence supports continuity. A new DEM can make a convincing old wall float, even when its plan is correct.

### What the survey actually says

The [portable solver](../pipeline/survey.py) fits the sloping surface of each small turret. If `r` is the horizontal distance to the fitted centre, it minimizes residuals of `height − slope × r − observed Z` with a bounded soft-L1 loss. The crop excludes unrelated roof levels. A laser rarely lands exactly on an apex. Taking the largest return as the finished height introduces a directional bias.

| Earlier control | Returns in crop | Highest Z | Fitted tip Z | Median absolute vertical residual |
| --- | ---: | ---: | ---: | ---: |
| North | 27 | 67.790 m | 68.140 m | 0.114 m |
| Gate | 26 | 67.880 m | 68.392 m | 0.064 m |
| South | 25 | 67.810 m | 68.113 m | 0.107 m |

The elevations use the NAVD88 control frame. Residuals summarize agreement with the selected returns. They cannot tell us the accuracy of a reconstructed finial, an unobserved side or the absolute datum.

For a **different** question, the small surviving porch gable, fit the better-sampled 2021 surface using 14 returns. Its median absolute residual was 0.048 m. Against the three earlier returns, predicted minus observed height was +0.153, +0.394 and +0.057 m. Three points, all on one side of zero, warrant caution. The result does not justify importing a later roofline into a demolished wing.

The release check repeated the crop and solver locally. The early and late windows produced 32,352 and 30,014 rows respectively, equal to the working survey subsets after accounting for point order. The [teaching scene](../pipeline/README.md) uses synthetic observations, so its numbers differ deliberately.

## Sources and their limits

| Evidence | Use | What to check |
| --- | --- | --- |
| [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) via [LidarExplorer](https://www.usgs.gov/tools/lidarexplorer) | December 2013 and March 2021 returns, stable roof and ground controls | Use acquisition metadata. The earlier catalog identifier includes 2015. Check classification and vertical units independently of web-map coordinates. |
| [Waltham GIS](https://www.city.waltham.ma.us/1664/GIS), [MassGIS](https://www.mass.gov/info-details/learn-about-massgis-data), state ortho series and elevation products | Plan geometry, spots, grades, approach paths and comparisons across dates | A municipal outline can represent several roof levels. In an earlier 12-landmark check, the largest required horizontal correction was about 1.18 m at Shapiro Campus Center. Different dates can explain a mismatch. |
| [2016 land cover](https://www.mass.gov/info-details/massgis-data-2016-land-coverland-use), terrain and reference views | Off-campus tree masses and the distant horizon | A remote silhouette is less constrained than a measured entrance. |
| [USA-NPN](https://doi.org/10.5066/F78S4N1V), modified Copernicus Sentinel data and Landsat context | Aggregated autumn color and crown-density cues | An observing site does not identify the digitized tree in front of a particular window. See [transformations](../web/phenology.txt). |
| [Campus art guide](https://www.brandeis.edu/arts/sculpture.html), university accounts, dated films, publications and reference photographs | Occupancy, signs, railings, surface patterns, art and occlusion from ground level | Check the date photographed separately from the date published. The [object register](art.md) flags weak identifications. |

The [2015 WorldView web service](https://www.mass.gov/info-details/massgis-data-2015-satellite-imagery) limits distribution of the imagery. No service tiles or satellite files ship with this project. The atlas uses reconstructed paths, footprints, ground and planting. The scene is an interpretation, unsuitable for navigation, engineering or property decisions.

## Keeping the frames straight

1. Use longitude, latitude input order. The origin is −71.260425°, 42.368454°. Project to NAD83 / UTM 19N (EPSG:26919). Keep intermediate positions in double precision.
2. Subtract 313876.28192786407 m east and 4693161.427689133 m north. Keep absolute survey Z when fitting. At mesh export the default vertical origin is 50 m.
3. Survey `(E, N, Z)` becomes WebGL `(E, Z − 50, −N)` for local E and N. Walking code names its two ground coordinates `x,y`. Its second ground coordinate is north. Passing a Three.js world Z directly to the map mirrors the path.
4. True solar azimuth 234.542° minus grid convergence −1.524° gives a grid azimuth of about 236.065°. Apparent altitude is 17.277°. Rotate the horizontal direction once. The sun setting over one side of the complex is an effective orientation check.
5. Compare controls in metres, then test eye-level occlusion. A coordinate round trip checks arithmetic. A reliable historical date, an independently measured wall and a credible view require different evidence.

See [survey and generation tools](../pipeline/README.md), [rendering](engine.md) and [source conditions](../THIRD-PARTY-NOTICES.md).
