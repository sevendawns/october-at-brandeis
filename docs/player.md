# The first ten minutes

[Walk home](../README.md) · [中文入口](../README.zh-CN.md) · [Installation for developers](assets.md)

![The campus map with the main stopping points and paths](media/atlas.jpg)

## Choose a player

Choose **one** player asset from [release v1.0.0-rc.1](https://github.com/sevendawns/october-at-brandeis/releases/tag/v1.0.0-rc.1). The Windows and browser builds both include the pack and notices. A GitHub-generated source archive contains the code and small study only.

- **Windows x64.** Extract **all** to a local folder. Keep `Runtime`, `Notices` and `October at Brandeis.exe` together. Launch the top-level executable. The app opens a window, starts the server on your machine and shuts it down when the window closes. It keeps its app data under `%LOCALAPPDATA%\OctoberAtBrandeis`.
- **Browser.** Use [Node.js](https://nodejs.org/) 22.14 or newer and a desktop browser with hardware WebGL 2. Start a terminal in the extracted folder containing `Start Here.txt`. Run `node tools/serve.mjs --open`. Windows also has `Start Walk.cmd`. On macOS or Linux, `sh "Start Walk.command"` runs the same command. If automatic opening fails, paste the printed loopback URL into a browser. Keep the terminal open. Ctrl+C stops the server.
- **Source.** Install the pack once. The [source workflow](assets.md) explains local files, GitHub downloads, checking and editing. The commands below for the browser also work in a source checkout with the pack installed.

The server listens on `127.0.0.1` only. A random free port is the default. To choose a stable port, start in winter and use Chinese controls, try `node tools/serve.mjs --port 8440 --night --lang zh --open`. Substitute `en` for English. You can switch in Settings without restarting.

### Check a download

Compare your ZIP's SHA-256 to the matching line in the release's `SHA256SUMS.txt`, using a reference obtained from a trusted source. Run one of these commands in the download directory.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\october-at-brandeis-1.0.0-rc.1-windows-x64.zip
```

```sh
# Linux
sha256sum october-at-brandeis-1.0.0-rc.1-web.zip
# macOS
shasum -a 256 october-at-brandeis-1.0.0-rc.1-web.zip
```

A hash cannot establish who supplied the reference. This candidate has no code-signing certificate. If your system blocks it, use the browser edition or build from source. Leave security protections enabled.

For an optional full check **after extraction**, follow the `--check` instructions in the Windows player's `Start Here.txt`. Exit code **0** means the pack matched its index. In the browser edition use `node tools/assets.mjs verify`. A normal launch checks the pack signature and length for speed. A full check reads and hashes every entry.

## Walk the route

1. Start at the entrance stone. Click in the scene once to enable audio. Use **T** to start the guided route from the stone. Drag or walk to take over.
2. Open **M**. Search for **Usen Castle**, choose it and try walking around the entrance. Find the small canopy at **Chum’s**. From the hill you can see the difference between the detailed buildings nearby and the simpler skyline.
3. Try **Goldfarb Library**, **Mandel Quad** and the **Science Center**. Turn around after each arrival. The next few seconds are useful for spotting streaming or shadow issues.
4. Pick **Chapel Pond** or press **R**. Let the ripples move. **L** changes the season at your location. Winter takes extra preparation on the first visit. You can keep walking while it loads. Use **L** again to return.
5. Visit **Rose Art Museum** after dark. Look down the rows of *Light of Reason*. **H** clears the frame and **F** toggles full screen. The [art notes](art.md) identify works and uncertainties.

Use the map wheel to zoom and drag to pan. **N** toggles the mini-map. Number keys **1–9** jump to the first nine entries. The names are landmarks, not building entry guarantees. **Esc** releases a captured pointer or closes a menu. Double-click in the scene to capture the mouse again.

## Gamepad and comfort

Use a standard-mapped dual-stick controller. Press a face button with the page focused, then release buttons and let both sticks return to centre for at least 240 ms. Reconnecting, leaving the page and returning from a long input gap can require recentering. This prevents an old input from carrying you away.

- Walk with the left stick and look with the right. Press the right stick to level the camera. Head bob stays off for controller movement. In **Settings**, try the slower response or 30° snap turning if continuous turns are uncomfortable.
- If the dots do not rest inside the calibration circles, increase the dead zone from the 19% preset. The setting trades a little low-speed precision for a steadier view.
- Open the map with **Y / △**, places with **X / □**, settings with **Menu**. Use the D-pad, **A / ×** to select, **B / ○** to return. While in the map, **LB / RB** change zoom and **X / □** toggles the mini-map.
- **RT / R2** is momentary brisk walking. Press the left stick to toggle a sustained pace. On a keyboard a three-second Shift hold latches, and **Q** cancels or re-enables it. The latch changes speed only while you supply a direction.

## If something goes wrong

| Symptom | First checks |
| --- | --- |
| Browser opens a blank page or module errors | Start the loopback server. Directly opening the HTML file skips the asset service. Check hardware acceleration, WebGL 2 and the graphics driver. Try a current desktop Chromium browser. |
| Cannot find Node or the server port is busy | Check `node -v` in a new terminal. Run `node tools/serve.mjs` without a port and open the printed URL. |
| Loading stops or a sector is missing | Wait for first shader compilation. Verify the pack. Re-extract the matching player rather than mixing files from different versions. |
| A high-resolution window stutters or the graphics context is lost | Start in a smaller window, choose **Balanced**, close other GPU-heavy tabs and relaunch. Report size, season and route if the problem repeats. |
| No audio | Click the canvas, check the speaker, tab mute state and three mix levels. A browser may require a mouse or keyboard gesture even after a gamepad press. |
| Controller does not appear | Focus the page, wake the controller and release both sticks. Enable a standard mapping on the controller. Some browser/device combinations are untested. Keyboard and mouse remain available. |

See [test coverage](performance.md). Include only relevant, redacted details in a [bug report](../CONTRIBUTING.md).

## 中文操作速查

Windows 完整解压后双击顶层启动器。若系统阻止未签名程序，请核对来源与校验值，或使用浏览器版，保留系统防护。浏览器版用 `node tools/serve.mjs --lang zh --open`，不要直接打开 HTML。可用 `node tools/assets.mjs verify` 检查整包。

从学园石按 T 出发，WASD 或拖动接管。M 选地标，N 开关小地图，R 去池边，L 切换季节。若手柄无反应，先激活窗口，轻按任意键后松开，摇杆归中。设置里可以查看漂移、扩大死区或选 30° 分段转身。感觉卡顿时先缩小窗口或选“流畅”。更多操作见[中文说明](../README.zh-CN.md)。
