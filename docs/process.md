# How the walk was developed

A useful unit of work was a short stretch of pavement. Fixing the entrance to a building meant getting the grade, wall, shade and approach right from both directions, including the moment the camera passed under a branch.

## Human decisions and agent work

The maintainer set the date, chose the places that mattered most, played the builds, questioned mismatches and made the final visual and release decisions. OpenAI Codex helped work through evidence, write procedural geometry, edit shaders, isolate slow frames, run paired routes and package the public software. Separate agent reviews during development compared unlabeled captures and identified visible defects. Those reviews were qualitative. The comparison in this release uses new paired captures and a manual inspection.

No community adoption or independent field study is implied by that development history. A screenshot that looked photographic to one reviewer could still show the wrong building.

## Five decisions worth keeping

**Ask a different source when a wall looks wrong.** The screening wall at Berlin Chapel seemed too low. Median top elevations of 56.085 m and 56.090 m in two surveys supported a change from 54.09 m. Correcting the occlusion fixed an approach that better stone detail alone could never explain.

**Record which frame changed state.** Average speed at the pond once exceeded 90 FPS while walking still hit a regular hitch. Logging vegetation refreshes, reflection work and uploads on the same frame timeline directed attention to the destination buffers. In a historical paired check of three runs, 186 seconds per side, intervals over 20 ms fell from 306 to 11 after a group of changes. Median startup cost rose about 0.41 seconds. Several changes shipped together. Do not assign the whole gain to one function.

**Measure the first step separately.** Early loading moved some work from after a destination click to a cancellable hover or keyboard focus. Across 90 arrivals per build, the detailed ground was present on the first image 27 times in build 77 and 81 times in build 78. Median time to settled detail moved from about 630 to 446 ms. A separate stress run saw peak WebGL allocations rise about 176 MiB. The bounded cache is part of the decision.

**Benchmark the route where a migration is meant to help.** In the earlier WebGPU experiment, five alternating pairs on one 1080p route produced 15 intervals over 20 ms in WebGL 2 and 424 in the port, with P99 values of 18.7 and 25.0 ms. A local clip at Usdan favored the port. Reflection sampling differed between implementations. This evidence justified keeping the current renderer on that machine, with no general conclusion about the APIs. The experimental renderer is outside this release.

**Give a numerical proxy a chance to fail.** Snow coverage on a stone seat improved at nine of eleven sampled points. Three reviewers preferred the version that preserved the stone grain in both views. The wall fix stayed. The broad white layer was reverted.

These numbers are summaries from earlier development on specific builds. The source tree includes methods and the [current release checks](performance.md). It does not ship earlier builds, internal review logs or raw footage from those experiments.

## A compact working protocol

1. **State the discrepancy in a view.** “The far wall stays visible when I reach the second stair” gives an agent a testable question. Name a direction, camera height, season and what should remain unchanged.
2. **Separate observation from inference.** Ask for dates, units and registration residuals before editing. Lock a held-out angle or reverse walk. Let contrary evidence change the diagnosis.
3. **Make a local patch.** An artist can correct a missing edge with a short strip of geometry. Changing the global roughness curve to rescue one object has a much larger regression surface.
4. **Return a trace and two moving views.** Use an ordinary walk and an approach the patch was not tuned against. Capture input state, placement and resources. Check a second season where buffers or shaders are shared.
5. **Stop or escalate by impact.** Stop when two passes bring no repeatable improvement at walking distance, or when the remaining change would rely on unsupported historical detail. Escalate clipping, blocked paths, wrong-era construction, repeated hitches or material/visibility regressions. Retain a previous version until the affected paths are tested.
6. **Limit the retest.** During the winter work, a proposed final 156-run pass became twelve checks focused on the changed materials and vegetation. That is a reduction in planned checks. No staff-hours estimate is supported.

## Handing a task to an agent

> Reproduce the issue on a fixed route before editing. Identify the geometric, historical and runtime assumptions separately. Preserve the baseline, log the exact inputs and change the smallest independent layer. Test the reverse approach as well as the original path. Report what you measured, what you inferred, what still looks wrong, and what would make you revert. Work locally with sources approved for the task.

An agent reviewing a release should inspect the content index and collision data as well as JavaScript. Builds 84 and 85 had the same entry script. Comparing that file alone would have missed a changed sculpture and collision volume.
