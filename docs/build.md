# Build a player

[Run from source](../README.md#run-from-source) · [Campus pack](assets.md) · [Verification](performance.md)

The build is local. No command here creates a remote repository, publishes a package or uploads a file. The Git tree is intended for the player, selected generators, documentation, compact previews and tests. ZIPs, campus data, recordings and run logs stay outside it.

## Inputs

| Task | Requirements |
| --- | --- |
| Launch, pack verification and unit tests | Node.js 22.14 or newer, npm for script shortcuts |
| Player ZIP creation | The exact [pack](assets.md) installed, Node.js, Python 3.10+ standard library, enough free space for work and output |
| Windows launcher | Windows x64, MSVC x64 Build Tools with C++17, vswhere and a Windows 10/11 SDK. The reference used SDK 10.0.26100.0. |
| Windows engine | The unmodified [Electron 45.8.2 release](https://github.com/electron/electron/releases/tag/v45.8.2) file `electron-v45.8.2-win32-x64.zip` |
| Optional visual tests | `npm ci --ignore-scripts` installs playwright-core 1.56.1. Provide a local desktop browser. |
| Optional generated geometry and display LUTs | See [the workshop](../pipeline/README.md). Already generated assets are included. |

The archive builder checks the upstream engine's SHA-256 against `995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3`. Independently compare to the [upstream checksums](https://github.com/electron/electron/releases/download/v45.8.2/SHASUMS256.txt) when acquiring it. Check runtime maintenance and advisories before each distribution. Do not change a pin without checking the upstream notices and retesting.

## Browser ZIP

```sh
npm test
npm run audit -- --pack
python tools/bundle.py --out dist
```

## Windows ZIP

Place the engine ZIP under the ignored `work/` folder. On Windows run the commands below in PowerShell in the repository root. The checked-in icon comes from [leaf.svg](../web/leaf.svg). [icon.mjs](../desktop/icon.mjs) can regenerate it when the artwork changes.

```powershell
.\desktop\build.ps1
python tools/bundle.py --out dist --windows-only --electron work/electron-v45.8.2-win32-x64.zip
```

[build.ps1](../desktop/build.ps1) finds the compiler and SDK and scopes environment changes to the build. The launcher uses the static C++ runtime and locates the engine relative to itself. [main.cjs](../desktop/main.cjs) runs the shared loopback host, uses a sandboxed renderer with context isolation and limits page requests to local resources. There is no remote update channel. Keep the engine, notices and player together.

[The builder](../tools/bundle.py) uses an explicit [web list](../desktop/runtime-files.txt), fixed app files, notices and the pinned pack. It rejects duplicate names, checks ZIP integrity and keeps each release asset under 2 GiB. ZIP timestamps are intentionally set to the autumn scene date. Use the tag for provenance. Source and output can be compared by hash. Toolchain, line endings and compression versions can change ZIP hashes, so use the release's own checksum list to verify a download.

## Release checklist

1. Version the package metadata, lock, release notes, native resources and documentation consistently. Check the pack key list and rights register. Audit source, preview metadata, third-party licenses and generated archives separately.
2. From a clean checkout run `npm run audit -- --pack --history` and `npm test`. The audit inspects local Git history only when requested and available. A source ZIP has no Git history. See [the walk protocol](performance.md) for browser and audio checks.
3. Extract each player to a different folder. Use `--check` on the launcher. For the optional Windows runtime check use `node qa/windows.mjs "path/to/October at Brandeis"`. Switch seasons, visit a known landmark, and verify a second launch with the source server stopped.
4. With the reviewed tag selected, generate a source archive using `git archive --format=zip --prefix=october-at-brandeis-1.0.0-rc.1/ --output=dist/october-at-brandeis-1.0.0-rc.1-source.zip v1.0.0-rc.1`. Inspect its tracked files. Hash each final asset. Compare the pack hash to the source lock.
5. Distribute each player only with its notices. Keep software, media, study files and third-party exclusions explicit in the release text. Include [music credits](../THIRD-PARTY-NOTICES.md#sound) for the film and the [contact process](../DISCLAIMER.md#rights-and-corrections).
6. Keep a copy of the tag and exact pack for rollback. For a corrected pack issue a new filename, lock, release and checksums. Revisit previews, baked textures and all player variants if removing a depicted work.
