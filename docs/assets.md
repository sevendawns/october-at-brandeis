# One campus, one index

[Player guide](player.md) · [Data terms](../ASSET-LICENSE.md) · [Build a release](build.md)

The player requests ordinary URLs such as `assets/scene.json`. The server reads only the corresponding portion of the campus pack. The Windows and browser apps share that implementation. Changing a shader or a menu does not require committing a new terrain model.

## Get the matching campus

Run commands at the root of a source checkout. Use Node 22.14+ with npm. The installer has no package dependencies. The lock for this release expects [**october-campus-85.1.pak**](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-campus-85.1.pak) in `content/`.

| Property | Value |
| --- | --- |
| Format | 1 · 1,195 indexed entries |
| Length | 1,406,260,174 bytes |
| SHA-256 | `e0bbcb6a5f9554025128b996c56a634d39fc689092cc65eeed981f20e7a7f81b` |
| Git tag | `v1.0.0-rc.1` |

- In a clone of the published repository run `npm run assets`. With a conventional GitHub HTTPS or SSH origin, [the CLI](../tools/assets.mjs) requests `https://github.com/OWNER/REPO/releases/download/vVERSION/FILE` using package.json and campus.lock.json. Forks need a matching release or an explicit source.
- For a source archive, offline install or alternate mirror, run `npm run assets -- --from "../october-campus-85.1.pak"`. Adjust the file path or supply an HTTPS release asset URL without credentials. Both full ZIPs also contain this pack, under `content` in the browser build and `Runtime/resources/app/content` in the desktop build.
- Run `npm run verify` and `npm start`. If npm scripts are unavailable, the equivalent commands are `node tools/assets.mjs install --from "../october-campus-85.1.pak"`, `node tools/assets.mjs verify` and `node tools/serve.mjs --open`.
- To verify a separate file without installing it, run `node tools/assets.mjs verify "../october-campus-85.1.pak"`.

**Interrupted download?** Repeat the install command. The client uses a sibling `.part` file and checks a resumed response's exact byte interval. A server returning a full file restarts from zero. An incomplete transfer can resume. A complete partial with a bad digest is discarded. A pre-existing destination is verified in place and never overwritten. If verification fails, move that file aside before retrying. Use only one installer per directory.

Publication of a verified partial uses a same-directory hard link. On volumes without hard links, copy the verified pack into a new `content` directory yourself under its exact name, then run `npm run verify`. No Git LFS or account is required. The lock checks integrity relative to this checkout. Get the checkout and checksum list from a trusted release.

## Inspect and edit

```sh
npm run unpack
npm run serve -- --loose work/assets --open
```

This needs another 1.31 GiB. The unpacker refuses an existing destination. To choose a different new directory, pass it to `npm run unpack -- work/alternate`. Loose mode allows edits to indexed keys while bypassing the archive and its hash checks. Restart for changes to the scripts or index. Use a separate workspace for experimental inputs. Keep `work/`, `content/` and generated captures outside Git.

For an unchanged unpack, use `node tools/assets.mjs repack work/assets work/rebuilt.pak`. This writes a **new file** and compares it to the pinned digest. A mismatch leaves the experimental output for inspection. It never updates the approved index. Editing a district can also require updating survey masks, receiver UVs, probes, collision and distance meshes. See [the architecture](engine.md).

## Layout

[lib/pack.mjs](../lib/pack.mjs) writes a 34-byte signature, `OCTOBER AT BRANDEIS\nCAMPUS PACK 1\n` in ASCII, followed immediately by each file in case-sensitive lexical order. The [index](../campus.lock.json) holds triples of relative key, byte length and SHA-256. Offset 0 belongs to the header. The first entry starts at 34, each subsequent entry starts at the previous end. Keys are unique even on a case-insensitive filesystem. The pack adds no recompression or padding.

[lib/host.mjs](../lib/host.mjs) maps a reviewed application root or an exact campus key to a stream. Single byte ranges for audio are relative to the individual track. The host limits requests to its loopback authority, uses a content policy with local modules and the import map, and never serves the checkout root. Loose files and scripts have no HTTP cache. Pack entries can be cached by the browser for an hour. Restart on a new port after changing packs.

For a new campus revision, supply a separately reviewed list of permissible keys to `assemble`, use a new file name, examine the returned manifest and update the version, notices, expected totals and tests together. Never select a directory by walking a development tree recursively. A license to run the software does not imply a right to redistribute all scene inputs.
