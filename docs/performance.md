# How the release was checked

[Architecture and budgets](engine.md) · [What changed](changes-from-85.md) · [How to report an issue](../CONTRIBUTING.md)

## What the numbers cover

These are short, single-run observations on one machine. They describe a bounded regression check for **1.0.0-rc.1**. Historical development runs in the [process notes](process.md) answer different questions.

| Condition | Reference run |
| --- | --- |
| Host | Windows 10 x64, AMD Ryzen 5 7500F, 32 GB RAM |
| GPU | NVIDIA GeForce RTX 4080 SUPER, ANGLE D3D11, hardware WebGL 2 |
| Browser | Edge 158.0.4370.61, fresh automated profile, high quality, 1920 × 1080 drawing buffer |
| Inputs | A clean directory with the candidate application and its verified pack, loopback server on a fresh port |
| Network | Playwright restricted page requests to the local origin and inline resources. Request routing also disabled the browser's HTTP cache. The OS network adapter stayed on. |
| Audio | Media decoders and Web Audio active, browser output muted during automation |

Readiness is `performance.now()` at the player's ready flag, relative to navigation. It includes scene preparation. It does not include ZIP extraction or OS boot. The filesystem cache was not flushed. The first autumn scene became ready in **15,522 ms**. The first winter transition took **18,977 ms** and the return to autumn **232 ms**. The stationary observer's horizontal position was unchanged across both transitions. Walking is possible during background preparation. These durations include waiting for the target season.

### Moving after arrival

[walk.mjs](../qa/walk.mjs) samples successive `requestAnimationFrame` timestamps. Long intervals are counted strictly above the stated threshold. No frame interpolation was used for these results. A callback can run without a new frame reaching a physical display.

| Segment | Seconds | Gaps | Callbacks/s | Median ms | P95 ms | P99 ms | Max ms | >20 ms | >50 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| October, walking | 4.051 | 627 | 154.8 | 6.3 | 6.4 | 12.5 | 12.6 | 0 | 0 |
| October, guided | 6.207 | 914 | 147.3 | 6.3 | 12.5 | 12.6 | 12.6 | 0 | 0 |
| Winter, walking | 4.201 | 672 | 160.0 | 6.3 | 6.3 | 6.4 | 6.4 | 0 | 0 |
| Winter, guided | 6.201 | 904 | 145.8 | 6.3 | 12.5 | 12.6 | 31.3 | 5 | 0 |

The samples exclude initial loading, jumps and season preparation. The winter guided sample had five gaps above 20 ms. There is no claim about minimum hardware, sustained frame rate, 4K performance, a full-length tour, memory peaks or an extended soak. No physical controller, speaker system, macOS, Linux or GPU other than the above was exercised for these numbers.

### Functional route

- The map offered 32 destinations. Walking covered 19.685 m in the keyboard check. Dragging turned the view. Shift latched and released through the pace control. The guided walk moved and stopped on command.
- The route used Usen Castle, Chum’s, Goldfarb Library, Mandel Quad, the Science Center, Rose Art Museum, Berlin, Bethlehem and Harlan Chapels and Chapel Pond. A saved camera at *Light of Reason* checked the winter scene. The list of saved cameras is longer than the public jump list.
- A simulated standard gamepad moved 2.948 m, turned the camera, opened the map, stopped on disconnect and required neutral input to rearm. This exercises browser logic, without testing a radio or USB device.
- The music clock advanced in both seasons and again after returning. Measurements of music, ambience and mixed output were nonzero. Three controls reduced gain and restored it. Snow contacts advanced. The log includes **two cancelled MP3 requests** for the seasonal tracks. Both tracks played in the check with no recorded decoder failures. Cancellations remain visible separately from errors.
- 857 distinct loopback resources were observed. The walk recorded no off-origin page requests, HTTP errors, console errors, uncaught exceptions or WebGL errors at its checkpoints. A checkpoint cannot exclude every transient fault.

## Other entry points

The extracted Windows launcher returned 0 from its full pack check. A separate background run in the packaged Electron 45.8.2 / Chromium 156.0.8078.159 reached the entrance stone with Chinese UI in **17.127 s** at 1920 × 1083, searched for Chum’s, visited winter and returned. The test used a temporary profile and an automated window. The extracted browser ZIP started directly in Chinese winter mode in **31.354 s** at 1600 × 900 in Edge, switched language, started and stopped a guided segment and returned to autumn. The two times have different workloads and cannot rank the players.

## Repeating the checks

The small deterministic checks run without a campus or a browser. The visual checks need a local installation of Edge on Windows or Chrome elsewhere. Select a Playwright browser channel with `WALK_BROWSER` if needed. `npm ci` installs the pinned automation client, without downloading a browser. The player itself needs no npm install.

```sh
npm test
npm run audit
npm ci --ignore-scripts
node qa/sample.mjs
# Install and verify the matching pack before the following steps
npm run verify
npm run smoke
node qa/gallery.mjs
```

For the restricted route above, set `$env:WALK_OFFLINE = '1'` in PowerShell or `export WALK_OFFLINE=1` in a POSIX shell before `npm run smoke`. Inspect `results/walk.json` and the four interval arrays. Results stay local. Select another output directory with `WALK_RESULTS`. Use a fresh directory per comparison.

For a camera comparison run [gallery.mjs](../qa/gallery.mjs) in each matching checkout, saving separate results. The default uses 16 cameras at 1600 × 900. With NumPy and Pillow installed, run `python qa/compare.py results/before results/after`. The comparator checks the shot keys, poses and seasons before computing color differences. Review both images as well. Clouds, wind, water and temporal sampling have their own clocks.

`node qa/gallery.mjs --publish-size` saves larger stills and a map view.

## Recording a moving camera

A smooth walk can make a jerky recording. In the first cut, the VP9 recorder produced uneven timestamps even while the renderer was drawing several frames between exposures. Converting that file to a constant frame rate held a few images too long. Look at the path past the pond or the edge of the library during a turn.

The [release film](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-tour.mp4) uses eight fresh takes from the running player. The optional [camera recorder](../qa/camera60.mjs) on the main branch samples the original path at 1/60-second steps. It waits for an actual rendered frame per exposure and checks its position and angles against the path. The world clock, snow, water and foliage continue in real time. Chunks stay in memory until the end of each short shot so that writing to disk cannot stall the camera. There is no frame interpolation. The edit uses cuts and a crossfade between excerpts of the two existing scores.

With the pack and automation client installed, run these commands from the project root. Use a fresh output directory. The default is `results/`. If you set `WALK_RESULTS`, pass the same directory to Python.

```sh
node qa/record.mjs --camera60
python qa/tour.py results
```

Use a browser with hardware H.264 encoding at 1080p60, plus Python, FFmpeg with libx264 and ffprobe. The encoder checks frame order and the final count. A completed run has 3,036 frames over 50.6 seconds. To test one shot, try `node qa/record.mjs --camera60 stone` in a separate output directory. The film assembler requires all eight shots. Omit `--camera60` to use the original 30 fps VP9 capture path, which also works in the tagged checkout.

The presentation timestamps in a film measure the edit. For capture delays, compare the browser timestamps in `takes.json` with each scheduled exposure. To measure the player, use the walk protocol above with recording disabled.

## When to test more

Repeat a route when a changed subsystem can affect its result. For changes to loading, capture first arrival separately. For a new canopy policy, compare slow turns, a reversal and a reflection. For controller changes, test disconnect with a deflected stick. A local label correction needs a layout check in both languages. Save longer, repeated runs for a performance claim or a suspected leak.
