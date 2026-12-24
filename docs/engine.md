# From survey to frame

The campus is a specific, metre-scale reconstruction. The portable subset can be run on its own. The full scene uses precomputed outputs from a larger authoring process.

```mermaid
flowchart TD
    A[Two survey epochs] --> B[Register and date components]
    R[Historical evidence] --> B
    B --> G[Ground, paths and buildings]
    B --> V[Tree skeletons and habitat]
    G --> C[Cycles receivers and probes]
    V --> C
    G --> D[Collision and atlas]
    C --> P[Campus pack and SHA-256 index]
    V --> P
    D --> P
    W[Winter fields and cues] --> P
    P --> H[Loopback file slices]
    H --> L[Shared scene and bounded local detail]
    I[Walk, tour and map] --> L
    L --> S[Light, shadow, water and glass]
    S --> T[Linear HDR, temporal resolve and display]
    I --> M[Web Audio]
```

## 1 · Author in metres

[Coordinates](../pipeline/coordinates.py) keeps the projected origin common across buildings, height fields and routes. [Survey](../pipeline/survey.py) fits roof profiles and blends earlier ground where construction changed a site. Apply the blend inside the coverage of classified ground. Carry a weight image so a reviewer can distinguish a replacement from a real measurement.

[Mesh](../pipeline/mesh.py) provides metre-scaled wall UVs, slabs with holes, strips, tubes, per-material batches, two UV channels and an explicit ENU-to-glTF conversion. A roof, a door recess and a stair contact solve different occlusion problems. Spend triangles where a grazing angle will expose the silhouette. Use a material or a normal field for fine grain. Build the walking surface from the same grade, then check it at intersections, including the space **under** a bridge. The [route sampler](../web/itinerary.js) resolves stacked surfaces along the approach, so seeking on a route does not arbitrarily jump to the upper level.

A material is more than a color image. The [material register](materials.md) records measured scales and scan sources through the runtime metadata. Color, tangent relief, roughness, weathering and contact need consistent scale. Paint at the base of a wall should respond to the same moisture and light conditions as the adjoining ground.

## 2 · Populate a site

The scene index contains 10,019 tree and shrub records. That count includes plant groups. It is neither a 2016 tree census nor a count of draw calls.

- [Arbor](../pipeline/arbor.py) makes the large forks once, then changes cross-section density, branch order and terminal clusters by distance. [Botany](../pipeline/botany.py) samples sockets on the same curved parent used by the mesh. The demonstration sweeps a generic root. Full campus assets also include local trunk relief and individually adapted bases.
- The campus uses textured shoot cards at varied orientations. [Petioles](../web/petioles.js), [needles](../web/needles.js) and [nearby branches](../web/branches.js) add detail close to the camera. Wind remains a continuous uniform even when the CPU visibility lists stay still.
- [Ground plots](../web/groundplots.js), [ground cover](../web/groundcover.js), [duff](../web/duff.js) and [turf](../web/turf.js) respond to a site's prepared surface and habitat information. Maintenance, shade, road edges and trunk contact should agree across bare soil, grass and scattered leaves. A uniform random sprinkling is easy to notice from eye height.
- Keep a stable identifier when moving vegetation. Check the ground mask, collision, root relief, debris, near and distant light, reflection views and the corresponding winter field. Deleting a draw can leave a perfectly circular shadow on the pavement.

## 3 · Pay for the changes

[World](../web/world.js) installs the shared silhouettes and fallback materials. [Districts](../web/districts.js) stream fine geometry. [SurveyQueue](../web/receipts.js) orders pending work and can cancel jobs that are no longer useful. A job's worth can change between fetch, decoding and GPU submission. [Packet warming](../web/packetwarmth.js) prepares local objects without adding their contents to the visible scene.

| Mechanism | Values in this tree | Meaning |
| --- | --- | --- |
| [Approach](../web/approach.js) | 85 ms pointer dwell, 96 ms focus dwell | A cancellable intent. The target cannot move the camera until confirmed. |
| Prediction allowances | 128 MiB geometry, 112 MiB pages, 20 MiB ground cover, 16 groups | Limits of one preparation policy. These do not cap driver memory. |
| [GroundPages](../web/pagecache.js) | 192 × 160 m chart, 640 MiB policy limit, up to 256 MiB spare allowance by default | Retain coarse coverage through swaps, split uploads into bands where supported. |
| [ReturnShelf](../web/returns.js) | 128 MiB on High, 48 MiB on Smooth, at most 26 groups, 32 s lifetime | Reuse recently vacated fine geometry. Clean up objects that lose residency. |
| District hysteresis | Load margin 22 m, drop margin 68 m relative to packet range | A few steps across the threshold should not force a new download. |

These policies overlap. Never sum them and label the result “VRAM used.” Textures, render targets, decoded CPU data, GPU programs and transient uploads have separate lifetimes. Use [the size table](../web/stream_sizes.js) to estimate decoded geometry, instrument allocations to study residency, and record the driver separately.

### Why a dirty prefix is easy to get wrong

[Grove](../web/forest.js) can reuse coarse visibility at small camera changes. The main condition compares **squared displacement** with 0.86 and a forward dot product with 0.9938 while also checking projection and forced updates. Near details still have their own update paths. Main, pond and glass views can differ. The expensive part of a refresh used to include rebuilding and resubmitting lanes that had not changed.

[Canopy](../web/canopy.js) compares the occupants of each destination lane. For each affected attribute, translate instance indices into component offsets using its own item size. Union the dirty interval with the interval still waiting for a draw. For example, a hidden mirror writes rows 2 through 4, then 20 through 21. If only the second update survives, the first rows will be stale when the mirror next renders. The same rule covers both matrices and colors. Check fast turns and a returning reflection before accepting a lower upload count.

## 4 · Separate slow light from moving light

The offline process used Blender Cycles to separate sky response and indirect transport on receivers. It also stored directional information for objects that cannot share one static chart. [The probe atlas](../web/volume.js) keeps directional lobes separate and bounds interpolation to a parcel. The [runtime lighting shaders](../web/light.js) combine stored information with direct light, current shadow tests, material response and the local environment.

[Water](../web/lakearea.js) and [windows](../web/windows.js) create additional visibility and reflection work. A reflection draw can be the first consumer of an uploaded tree. Reflected water, glass and camera views must agree on season and level of detail. In the high-quality path the [temporal resolve](../web/temporal.js) uses metric depth for disocclusion and a local YCoCg neighborhood to constrain history. A jump invalidates the accumulated image. The [camera](../web/camera.js) applies a sampled display response. See [how to regenerate all four response tables](../pipeline/README.md#display-response).

## 5 · Switch seasons without moving the observer

[Seasons](../web/seasons.js) records the desired state and a monotonically increasing request number. A single pending preparation may be reused. Only the current request can commit. [December](../web/december.js) keeps October resources available while it stages winter draws and fields. [Snowpack](../web/snowpack.js), [shelter](../web/shelter.js), [flurries](../web/flurry.js) and [night light](../web/nocturne.js) handle accumulation, shielding, flakes and lighting separately. Thin snow is shading over the existing walkable surface. Window light and woodland moonlight need different exposure cues.

[VisitMusic](../web/visit_music.js) schedules the musical transition on the audio clock. [Sound](../web/sound.js) separates the score, steps, ambience and chimes. Contact sounds follow travelled metres. [Stride](../web/stride.js) keeps the motion of the eye separate from the collision solver. [Controller sampling](../web/walk-input.js) has a radial dead zone, hysteresis, a neutral interval and a missed-poll guard. [CampusPad](../web/gamepad.js) shares destinations, settings and movement with the keyboard. The [atlas](../web/atlas.js) uses a local raster and the same position frame.

## Where to start reading

Start with [the runnable example](../pipeline/README.md), then trace one walk from [app.js](../web/app.js) into [world.js](../web/world.js) and one upload through [canopy.js](../web/canopy.js). For practical tests see [performance](performance.md) and the [development notes](process.md). The public source includes the runtime and selected generators. Rebuilding every receiver, fitted facade, habitat mask and packet from arbitrary GIS data remains outside this toolset.
