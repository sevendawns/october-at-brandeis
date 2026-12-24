# October at Brandeis

**A walk through the Brandeis University campus as it stood in 2016.**

Waltham, Massachusetts · WebGL 2 · English / [简体中文](README.zh-CN.md)

![Across Chapel Pond on an October afternoon. The trees and the chapel meet again in the water.](docs/media/cover.jpg)

**[Download for Windows](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-windows-x64.zip)** · [Browser ZIP](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-web.zip) · [Download the 1080p60 film](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-tour.mp4) · [Release notes](https://github.com/sevendawns/october-at-brandeis/releases/tag/v1.0.0-rc.1)

A campus changes one path at a time. Someone who knew Brandeis in 2016 might remember the climb to the Castle, the little wooden canopy above the door to Chum’s, or the way the brick paths went dark under the trees. Some of those walks are impossible today.

Start at the university sign. Take the long way up the hill. You can stop at any point, leave the guided walk, or stay by the pond until you feel like seeing the place in snow.

[Start walking](#start-walking) · [Try the small example](#a-gate-and-a-maple) · [How the world works](docs/engine.md) · [Historical evidence](docs/history.md) · [Performance](docs/performance.md)

Independent, unofficial and noncommercial. Brandeis University has no affiliation with this project and has not sponsored or endorsed it. The [MIT software](LICENSE) and the [campus and media](ASSET-LICENSE.md) have different terms.

## Start walking

Open [**v1.0.0-rc.1 → Assets**](https://github.com/sevendawns/october-at-brandeis/releases/tag/v1.0.0-rc.1) and choose **one** route. Both player ZIPs contain the whole campus. They run locally and work offline after extraction. Keep the files together.

| I want to… | Get | First step |
| --- | --- | --- |
| Play on Windows x64 | [`october-at-brandeis-1.0.0-rc.1-windows-x64.zip`](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-windows-x64.zip) · 1.16 GiB | Extract all, then open **October at Brandeis.exe**. Includes a browser engine. |
| Use my desktop browser | [`october-at-brandeis-1.0.0-rc.1-web.zip`](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-web.zip) · 1.01 GiB | Install [Node.js](https://nodejs.org/) 22.14+ and run `node tools/serve.mjs --open` in the extracted folder. |
| Look around first | [`october-at-brandeis-tour.mp4`](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-tour.mp4) · 51 seconds | A 1080p60 tour with excerpts from both scores. About 159 MiB. |
| Work on the source | Clone this repository or extract the [source ZIP](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-source.zip) | See [source setup](#run-from-source). The campus is a separate download. |

[SHA-256 checksums](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/SHA256SUMS.txt) · [How to verify a download](docs/player.md#check-a-download) · [Report an issue](https://github.com/sevendawns/october-at-brandeis/issues/new/choose)

Give the first view time to settle. Click in the scene for sound. Try **T** for a guided walk and **M** for the map. Settings switches between English and Chinese in place. No account, external tile service, Python or Blender is needed to play.

**Requirements.** Use a 64-bit desktop, a current graphics driver and hardware-accelerated WebGL 2. Allow about 4 GiB free for the download and extraction. Start at 1080p or below on a dedicated GPU. The Windows build is unsigned. The browser route targets Windows, macOS and Linux. Testing here covered Windows x64 with Edge and the bundled Electron runtime. Minimum GPU and RAM have not been established. See [setup, verification and troubleshooting](docs/player.md).

## Two walks on the same hill

| ![Usen Castle and its round towers](docs/media/castle.jpg) | ![The door to Cholmondeley’s](docs/media/coffee.jpg) |
| --- | --- |
| **Usen Castle** · The connected complex before the 2017 changes. | **Chum’s** · A door is a useful way to check the scale of a wall. |
| ![Maples and afternoon light along a campus path](docs/media/walkway.jpg) | ![Steps, lawn and bicycles outside the science center](docs/media/science.jpg) |
| **Chapel Pond** · Watch the long shadows cross the path. | **Science Center** · Try climbing the steps and looking back. |
| ![Two lines of illuminated street lamps in the snow](docs/media/lights.jpg) | ![Silver lights in the bare branches near the pond](docs/media/silver.jpg) |
| **At the Rose** · Chris Burden’s *Light of Reason*. | **December** · An imagined winter evening by the water. |

The autumn sun is set for **24 October 2016, 4 p.m.** The winter view imagines **24 December at 6 p.m.** The trees, weather, decor and sounds interpret the season. The reconstruction covers the outdoor campus. Many interiors and distant areas have limited detail. The [evidence notes](docs/history.md) distinguish measurements, dated observations and inference.

![Short view from the live walk](docs/media/walk.gif)

*The screens and moving preview come from this release. The tour is edited for length. See the [test notes](docs/performance.md) for frame timing.*

### Controls

| Action | Keyboard and mouse | Standard gamepad |
| --- | --- | --- |
| Move and look | W A S D, drag to look, double-click to capture the pointer | Left and right sticks, R3 to level |
| Walk briskly | Shift, hold for three seconds to latch, Q to toggle | RT / R2, press left stick to latch |
| Guided walk | T, move to take over | LB / L1 |
| Campus map and places | M for map, N for mini-map, 1–9 for shortcuts | Y / △ for map, X / □ for places |
| Change season | L | Menu → season control |
| Choose and go back | Click, Esc | D-pad, A / × and B / ○ |
| Sound and display | Speaker, H for a clear view, F for full screen | RB / R1 for sound, View for a clear view |

The map follows your position and offers 32 jumps. On a controller, press a button once, release it and let both sticks settle. [More on comfort, dead zones and navigation](docs/player.md).

## Run from source

The player uses Node’s built-in modules and a local copy of Three.js. Use Node 24 if available. The commands below fetch the [1.31 GiB campus pack](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-campus-85.1.pak) and check it against the source index.

```sh
git clone https://github.com/sevendawns/october-at-brandeis.git
cd october-at-brandeis
npm run assets
npm run verify
npm start
```

`npm run assets` reads the version and GitHub origin. If you have a source archive, a fork without release assets, or an offline machine, use a local copy instead. In this example the file is next to the repository directory.

```sh
npm run assets -- --from "../october-campus-85.1.pak"
npm run verify
npm start
```

The installer can resume an interrupted transfer. It checks the pack and all 1,195 entries against [campus.lock.json](campus.lock.json). No npm install is needed to run the player. Stop the local server with Ctrl+C. See [the pack format, unpacking and local edits](docs/assets.md).

### A gate and a maple

**Try `npm run sample` before downloading the campus.** Orbit a stone gate, switch on the survey points and see how much height you miss if you trust the highest return. The points are synthetic. The fitting, mesh generation and branching code also work on their own.

[![Survey study with a gate, a maple and measured and fitted heights](docs/media/study.jpg)](pipeline/README.md)

The [workshop](pipeline/README.md) includes rebuilding the example, projecting coordinates, clipping local EPT tiles, checking a real castle fit, growing a tree and sampling a Blender display transform. The campus pack supplies finished geometry and lighting. Full reconstruction from scratch would also require the site-specific authoring work and appropriately licensed survey inputs.

## Inside the walk

```mermaid
flowchart LR
    A[Survey epochs and historical records] --> B[Ground and procedural meshes]
    B --> C[Lighting and seasonal data]
    C --> D[Indexed campus pack]
    D --> E[Local server]
    E --> F[WebGL 2 and Web Audio]
    G[Walking camera and map] --> F
```

| Path | A good question to start with |
| --- | --- |
| [pipeline/](pipeline/README.md) | How do you find a vanished tower in two incompatible surveys? |
| [web/](web/) | How can tree density stay constant while fewer instance buffers change? |
| [lib/](lib/) and [tools/](tools/) | How can the player read one tile without unpacking a gigabyte? |
| [desktop/](desktop/) | How does the Windows launcher use the same player as a browser? |
| [tests/](tests/) and [qa/](qa/) | Can a controller reconnect safely, and can the next build repeat a view? |
| [docs/](docs/) | What was measured, inferred, tried and eventually discarded? |

[Rendering and streaming](docs/engine.md) covers the terrain, leaf litter, reflections, snow, lighting, LOD and resource budgets. [Development notes](docs/process.md) describe working with Codex and other AI assistance, including experiments that failed and decisions that needed human judgment.

On a Ryzen 5 7500F, RTX 4080 SUPER and 32 GB of RAM, four short 1080p high-quality samples in Edge had **6.4–12.6 ms p99 animation-frame intervals**. The first autumn view took **15.5 s** in that isolated run. Preparing the first winter scene took **19.0 s**. Load latency, callback intervals and displayed GPU frames are different measurements. See the [conditions and limitations](docs/performance.md) and [changes from campus build 85](docs/changes-from-85.md).

## Take part

A dated observation about a doorway can improve the work as much as a renderer patch. Please read [Contributing](CONTRIBUTING.md) before sending evidence or code. [Release notes](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Build a player](docs/build.md)

[Credits](CREDITS.md) · [Art register](docs/art.md) · [Materials](docs/materials.md) · [Third-party notices](THIRD-PARTY-NOTICES.md) · [Asset terms](ASSET-LICENSE.md) · [Rights, corrections and removal](DISCLAIMER.md#rights-and-corrections)
