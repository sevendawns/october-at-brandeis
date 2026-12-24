# October at Brandeis ｜ 布兰迪斯的十月

**回到 2016 年，沿着记忆里的坡道走一遍。**

美国马萨诸塞州沃尔瑟姆 · 浏览器实时三维漫游 · [English](README.md) / 简体中文

![十月的 Chapel Pond，池边石墙绕向对岸，教堂和红叶倒映在水里](docs/media/cover.jpg)

**[下载 Windows 版](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-windows-x64.zip)** · [下载浏览器版](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-web.zip) · [下载实机短片 · 1080p60](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-tour.mp4) · [发行说明](https://github.com/sevendawns/october-at-brandeis/releases/tag/v1.0.0-rc.1)

有些地方，得走上一段路才会想起来。去城堡的坡有多陡，Chum’s 门前的木檐有多低，下午四点，从三教堂那边走过来，哪一段路已经罩在树荫里。

这次漫游从学园石出发。你可以跟着路线走，也可以在任何一个路口拐弯。走到湖边，试试在原地把十月切换到十二月。水边的那棵树上，灯已经亮了。

[开始漫游](#开始漫游) · [独立小样](#先从一座门楼和一棵枫树开始) · [渲染与加载](docs/engine.md) · [年代考证](docs/history.md) · [性能实测](docs/performance.md)

本项目为独立、非官方、非营利的历史校园复原作品，与 Brandeis University 没有隶属、赞助或认可关系。[MIT 代码许可](LICENSE)和[校园及展示资源条款](ASSET-LICENSE.md)分开适用。

## 开始漫游

在 [**v1.0.0-rc.1 → Assets**](https://github.com/sevendawns/october-at-brandeis/releases/tag/v1.0.0-rc.1) 中选一种方式即可。两份玩家压缩包都已包含完整的校园数据。请先完整解压，再从本地启动，之后可以离线游玩。

| 适合谁 | 下载文件 | 打开方法 |
| --- | --- | --- |
| 想在 Windows 上直接走走 | [`october-at-brandeis-1.0.0-rc.1-windows-x64.zip`](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-windows-x64.zip)，约 1.16 GiB | 完整解压，双击 **October at Brandeis.exe**。已内置浏览器引擎。 |
| 想用自己的桌面浏览器 | [`october-at-brandeis-1.0.0-rc.1-web.zip`](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-web.zip)，约 1.01 GiB | 安装 [Node.js](https://nodejs.org/) 22.14 或更新版本，在解压目录运行 `node tools/serve.mjs --open`。 |
| 想先看看实机画面 | [`october-at-brandeis-tour.mp4`](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-tour.mp4)，约 51 秒 | 1080p、60 帧/秒，约 159 MiB。保留两季配乐片段。 |
| 想读源码、改场景 | 克隆本仓库，或下载[源码 ZIP](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-at-brandeis-1.0.0-rc.1-source.zip) | 按下文的[源码运行步骤](#从源码运行)另行安装校园资源。 |

[SHA-256 校验表](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/SHA256SUMS.txt) · [如何核对文件](docs/player.md#check-a-download) · [问题反馈](https://github.com/sevendawns/october-at-brandeis/issues/new/choose)

第一次进入需要准备地形、建筑和光照。出现画面后单击开启声音。按 **T** 自动漫游，按 **M** 打开地图。设置中可以随时切换中文和英文，所在位置会保留。游玩无需注册账号，也无需安装 Python、Blender 或 GIS 工具。

**运行条件**　需要 64 位桌面设备、支持硬件加速 WebGL 2 的显卡与驱动。下载加解压建议预留约 4 GiB。建议独显从 1080p 或更小的窗口开始体验。Windows 程序未签名。浏览器版面向 Windows、macOS 和 Linux，本次实测覆盖 Windows x64 的 Edge 与自带的 Electron，尚未确定最低显卡和内存配置。详见[校验、设置与故障排查](docs/player.md)。

## 走过两个季节

| ![城堡石墙与锥顶门楼](docs/media/arch.jpg) | ![Chum’s 的木门和屋檐](docs/media/coffee.jpg) |
| --- | --- |
| **Usen Castle** · 复原 2017 年改建前的建筑群。 | **Chum’s** · 看一扇门，也能感受墙体的尺度。 |
| ![从小径望向 Mandel Quad](docs/media/mandel.jpg) | ![树影下的三教堂与池水](docs/media/chapel.jpg) |
| **Mandel Quad** · 顺着小径走进教学区。 | **Chapel Pond** · 看风吹树梢，也看水里的倒影。 |
| ![Rose 美术馆前积雪中的两排路灯](docs/media/lights.jpg) | ![冬夜池边的银白灯光](docs/media/silver.jpg) |
| **Rose Art Museum** · Chris Burden 的 *Light of Reason*。 | **冬夜** · 把银白色的灯挂在落叶后的枝头。 |

秋季以 **2016 年 10 月 24 日下午 4 点**的太阳位置为基准。冬季取同年 **12 月 24 日傍晚 6 点**的时间设定。天空、植被色彩、降雪、节日装饰和声音中都有艺术创作。复原范围以校园室外为主，部分室内空间无法进入，远景也做了简化。[考证说明](docs/history.md)记录了各个年代的测量、历史材料和推断依据。

![从发行候选版实机画面截取的漫游动图](docs/media/walk.gif)

*截图与动图来自本版的实际运行画面。短片做了节奏剪辑。帧时间请参考[测试条件和结果](docs/performance.md)。*

### 操作

| 动作 | 键鼠 | 标准手柄 |
| --- | --- | --- |
| 行走和环视 | W A S D，鼠标拖动，双击锁定指针 | 左右摇杆，按右摇杆回平 |
| 快走 | 按住 Shift，持续 3 秒自动保持，Q 切换保持状态 | RT / R2，按左摇杆切换保持 |
| 自动漫游 | T，手动移动可接管 | LB / L1 |
| 地图与地标 | M 地图，N 小地图，数字 1–9 跳转 | Y / △ 地图，X / □ 地标 |
| 切换季节 | L | 菜单键打开设置后选择季节 |
| 选择与返回 | 单击，Esc | 方向键、A / × 和 B / ○ |
| 声音与界面 | 扬声器按钮，H 隐藏界面，F 全屏 | RB / R1 声音，View 隐藏界面 |

地图显示实时位置，提供 32 个主要地标。手柄接入后轻按任意键，再松开所有按键，让摇杆回中。设置中可调整死区、转向速度与分段转身，详见[手柄与舒适度说明](docs/player.md)。

## 从源码运行

播放器只依赖 Node 内置模块和仓库里的 Three.js。推荐 Node 24。完整校园需要另取 [1.31 GiB 资源包](https://github.com/sevendawns/october-at-brandeis/releases/download/v1.0.0-rc.1/october-campus-85.1.pak)，下面的命令会自动下载并校验。

```sh
git clone https://github.com/sevendawns/october-at-brandeis.git
cd october-at-brandeis
npm run assets
npm run verify
npm start
```

下载器从 Git 的 origin 和源码版本推导发行地址。若使用源码压缩包、缺少发行附件的分支仓库，或需完全离线安装，可以先单独取得资源包。以下命令假设资源包放在仓库的上一级目录。

```sh
npm run assets -- --from "../october-campus-85.1.pak"
npm run verify
npm start
```

下载中断后重新执行同一条命令即可续传。下载器根据 [campus.lock.json](campus.lock.json) 校验整包和其中的 1,195 个文件。运行播放器无需 `npm install`。浏览器版退出后，用 Ctrl+C 结束本机服务。[查看资源格式、解包和本地编辑方法](docs/assets.md)。

## 先从一座门楼和一棵枫树开始

**只下载源码，执行 `npm run sample` 就能打开独立小样。** 绕门楼转半圈，切换到点云显示，再看看锥面拟合后的塔顶。激光扫描没有打中尖顶时，直接采用最高点会把塔楼建矮多少？

[![门楼、枫树与锥顶拟合示例](docs/media/study.jpg)](pipeline/README.md)

示例用合成观测点演示真实工程里遇到的误差。[制作教程](pipeline/README.md)提供坐标转换、本地 EPT 点云裁切、老城堡跨年代核验、树木生成及 Blender 显示变换采样方法。完整校园使用预计算的网格和光照。若要从头再生成全部场景，还需要相应授权的原始数据和各场地的专门制作工作。

## 工程导览

```mermaid
flowchart LR
    A[多期测绘和历史考证] --> B[地形与程序化网格]
    B --> C[光照烘焙与季节数据]
    C --> D[带索引的校园资源包]
    D --> E[本机服务]
    E --> F[WebGL 2 与 Web Audio]
    G[行走相机和地图] --> F
```

| 目录 | 可以从哪个问题开始读 |
| --- | --- |
| [pipeline/](pipeline/README.md) | 如何从不同时期的扫描里找到已经消失的塔楼？ |
| [web/](web/) | 如何保持树木密度，同时减少实例缓冲区的刷新量？ |
| [lib/](lib/) 和 [tools/](tools/) | 如何只读取所需地块，省去全量解包？ |
| [desktop/](desktop/) | Windows 启动器如何与浏览器共用一套程序？ |
| [tests/](tests/) 和 [qa/](qa/) | 如何验证断线重连，如何在下一版复拍同一机位？ |
| [docs/](docs/) | 哪些细节有实测，哪些来自推断，哪些尝试后来放弃了？ |

[技术架构](docs/engine.md)涵盖植被、落叶、反射、积雪、光照、细节层级和分区预算。[开发复盘](docs/process.md)记录了与 Codex 等 AI 工具合作的方式，包括失败的尝试和需要人做出的取舍。

在 Ryzen 5 7500F、RTX 4080 SUPER、32 GB 内存的 Windows 电脑上，Edge 原生 1080p 高画质四段短测的 **P99 动画帧回调间隔为 6.4–12.6 毫秒**。隔离环境首次进入十月用时 **15.5 秒**，首次准备冬夜用时 **19.0 秒**。加载时长、浏览器回调间隔和显卡实际呈现的帧率是三种不同指标。[实测条件与局限](docs/performance.md) · [相对校园 85 版的变化](docs/changes-from-85.md)

## 一起完善这条路

一张有确切年代的门廊照片所提供的线索，可能和一次渲染优化同样有用。欢迎提交资料的公开链接和观察位置。提供历史材料或代码前，请先看[贡献说明](CONTRIBUTING.md)。

[版本记录](CHANGELOG.md) · [后续计划](ROADMAP.md) · [打包方法](docs/build.md) · [制作署名](CREDITS.md) · [公共艺术](docs/art.md) · [材质清单](docs/materials.md) · [第三方声明](THIRD-PARTY-NOTICES.md) · [权利异议与纠错](DISCLAIMER.md#rights-and-corrections)
