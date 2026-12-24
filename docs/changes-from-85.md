# From campus build 85 to 1.0.0-rc.1

[Walk home](../README.md) · [Test protocol](performance.md) · [Release files](build.md)

Build 85 is the visual reference for the outdoor walk. It predates this repository. The release starts a new source history. Its version number describes a packaging and documentation release.

## What stayed

The approved runtime had 1,195 campus files. Each file was individually hashed and placed in an indexed pack. All **1,406,260,140 payload bytes** match those files. Another 34 bytes identify the container. The [index](../campus.lock.json) gives the SHA-256 of every entry. That comparison covers models, public art, maps, terrain, routes, lighting, texture levels, vegetation, seasonal data, both scores and effects.

Of 85 existing web files, **78 are byte-identical**. These include the scene and streaming logic, camera math, movement and controller sampling, forest, lake, lighting, animation and vendor modules. The two startup scripts and the former server were specific to the previous distribution. New launch paths replace all three.

## What changed

| Existing web file | Scope |
| --- | --- |
| [index.html](../web/index.html) | Release title, original leaf icon, independent project label and a language choice |
| [style.css](../web/style.css) | Loading screen, desktop and narrow layout for English labels |
| [app.js](../web/app.js) | Language initialization, loading text, landmarks, walk status and control labels |
| [atlas.js](../web/atlas.js) | Distance, bearing, search and map controls in the selected language |
| [gamepad.js](../web/gamepad.js) | Controller instructions, states and feedback |
| [seasons.js](../web/seasons.js) | Switching, progress and failure messages |
| [sound.js](../web/sound.js) | Speaker labels and status messages |

There are eight additional web files. [locale.js](../web/locale.js) updates labels without a scene reload. [leaf.svg](../web/leaf.svg) supplies the identity. [sample/](../web/sample/) holds six files for the optional teaching scene. All 93 web files are on the [player build list](../desktop/runtime-files.txt).

The Node host, pack installer, Windows wrapper, portable authoring tools, workshop, tests, documentation and release media belong to the new distribution. The authoring tools publish selected methods. Full original working sets and raw reference media are outside the release.

## What the paired views showed

The same gallery script visited the baseline and the isolated candidate at **1600 × 900**, high quality, without interface overlays. It recorded eleven October views and five winter views. Cameras matched. The two simulations ran independently. The table reports mean absolute RGB channel difference on an 8-bit scale, from lossless PNG captures. It cannot measure historical accuracy.

| October camera | Mean | December camera | Mean |
| --- | ---: | --- | ---: |
| Entrance stone | 1.5321 | Light of Reason | 0.7775 |
| Chapel Pond | 2.1119 | Decorated tree | 1.0987 |
| Castle | 1.4103 | Rose | 0.3987 |
| Castle arch | 1.1446 | Library court | 0.3471 |
| Chum’s | 1.1752 | Castle | 0.4838 |
| Library | 1.7363 | | |
| Mandel Quad | 2.5664 | | |
| Science Center | 0.3843 | | |
| Chapel shore | 4.9410 | | |
| Rose | 0.4933 | | |
| Pond path | 2.8331 | | |

The mean across the 16 views was **1.4646 / 255**. At the chapel shore, 11.807% of pixels changed by more than 16 in at least one channel. Moving reflection detail is conspicuous there. No missing landmark or clear geometry regression was found in the paired review. Water, foliage, skies and temporal history make pixel equality a poor pass criterion. These samples cover the views above. They do not cover every approach or variation of the weather.

![The path around Chapel Pond in the release build](media/walkway.jpg)
