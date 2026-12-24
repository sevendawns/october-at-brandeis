"""Local packaging only. The complete campus is a pinned input, never a recursive copy."""

import argparse
import json
import re
import shutil
from hashlib import sha256
from io import BytesIO
from pathlib import Path, PurePosixPath
from subprocess import run
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

BASE = Path(__file__).resolve().parents[1]
META = json.loads((BASE / "package.json").read_text("utf-8"))
LOCK = json.loads((BASE / "campus.lock.json").read_text("utf-8"))
ELECTRON = "45.8.2"
ELECTRON_SHA = "995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3"
TITLE = "October at Brandeis"
PREFIX = META["name"] + "-" + META["version"]
NOTICES = [
    "LICENSE",
    "ASSET-LICENSE.md",
    "THIRD-PARTY-NOTICES.md",
    "CREDITS.md",
    "DISCLAIMER.md",
    "web/vendor/LICENSE",
    "licenses/meshoptimizer.txt",
    "web/phenology.txt",
    "docs/art.md",
    "docs/materials.md",
]
FILES = (BASE / "desktop/runtime-files.txt").read_text("utf-8").splitlines()


def digest(path):
    h = sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def local(key):
    p = BASE / key
    if (
        not p.is_file()
        or p.resolve() != p
        or not p.is_relative_to(BASE)
        or ".." in PurePosixPath(key).parts
        or not re.fullmatch("[a-zA-Z0-9_./-]+", key)
    ):
        raise ValueError("Missing or unexpected input " + key)
    return p


class Release:
    def __init__(self, zipfile, prefix):
        self.archive = zipfile
        self.prefix = prefix + "/"
        self.names = set()

    def emit(self, key, source, *, mode=0o644, level=3):
        if (
            key.casefold() in self.names
            or not key
            or key.startswith("/")
            or ".." in key
            or "\\" in key
            or ":" in key
        ):
            raise ValueError("Duplicate or invalid release path " + key)
        self.names.add(key.casefold())
        info = ZipInfo(self.prefix + key, (2016, 10, 24, 16, 0, 0))
        info.create_system = 3
        info.external_attr = (0o100000 | mode) << 16
        info.compress_type = ZIP_DEFLATED if level else ZIP_STORED
        if hasattr(info, "compress_level"):
            info.compress_level = level
        else:
            info._compresslevel = level
        with self.archive.open(info, "w") as sink:
            if isinstance(source, bytes):
                source = BytesIO(source)
            if isinstance(source, Path):
                source = source.open("rb")
            with source:
                shutil.copyfileobj(source, sink, 1 << 20)

    def app(self, desktop):
        root = "Runtime/resources/app/" if desktop else ""
        package = dict(
            name=META["name"],
            version=META["version"],
            private=True,
            type="module",
            description=META["description"],
            license="MIT",
        )
        if desktop:
            package.update(productName=TITLE, main="desktop/main.cjs")
            self.emit(TITLE + ".exe", local("work/build/Launch.exe"), mode=0o755)
            for k in ("desktop/main.cjs", "desktop/leaf.ico"):
                self.emit(root + k, local(k))
        else:
            package.update(
                engines=META["engines"],
                scripts={
                    k: META["scripts"][k]
                    for k in ("start", "serve", "verify", "sample", "unpack")
                },
            )
            for k in ("tools/serve.mjs", "tools/assets.mjs", "lib/acquire.mjs"):
                self.emit(k, local(k))
            self.emit(
                "Start Walk.cmd",
                local("desktop/start.cmd")
                .read_bytes()
                .replace(b"\r\n", b"\n")
                .replace(b"\n", b"\r\n"),
            )
            self.emit("Start Walk.command", local("desktop/start.sh"), mode=0o755)
        self.emit(
            root + "package.json", (json.dumps(package, indent=2) + "\n").encode()
        )
        for key in ("lib/host.mjs", "lib/pack.mjs", "campus.lock.json", *FILES):
            self.emit(root + key, local(key))
        self.emit(
            "Start Here.txt",
            local("desktop/" + ("WINDOWS" if desktop else "WEB") + ".txt")
            .read_text("utf-8")
            .replace("\n", "\r\n")
            .encode("utf-8-sig"),
        )
        for key in NOTICES:
            path = local(key)
            if key in ("CREDITS.md", "docs/art.md"):
                # In the small player notices, show paths for developer-only chapters.
                text = re.sub(
                    r"\[([^\]]+)\]\(((?:docs/)?(?:history|process)\.md)\)",
                    r"\1 (source edition, \2)",
                    path.read_text("utf-8"),
                )
                self.emit("Notices/" + key, text.encode())
            else:
                self.emit("Notices/" + key, path)
        pack = "content/" + LOCK["file"]
        self.emit(root + pack, local(pack))

    def engine(self, upstream):
        with ZipFile(upstream, "r") as engine:
            if engine.read("version").decode().strip() != ELECTRON:
                raise ValueError("Unexpected engine version")
            for item in engine.infolist():
                if item.is_dir() or item.filename == "resources/default_app.asar":
                    continue
                self.emit(
                    "Runtime/" + item.filename,
                    engine.open(item),
                    mode=0o755 if item.filename.endswith(".exe") else 0o644,
                )


def bundle(directory, upstream=None):
    platform = "windows-x64" if upstream else "web"
    name = PREFIX + "-" + platform + ".zip"
    target = directory / name
    pending = directory / (name + ".part")
    if pending.exists():
        raise FileExistsError(
            "An interrupted package already exists at " + str(pending)
        )
    try:
        with ZipFile(pending, "x") as f:
            release = Release(f, TITLE if upstream else TITLE + " - Browser")
            if upstream:
                release.engine(upstream)
            release.app(bool(upstream))
        if pending.stat().st_size >= 2**31:
            raise ValueError("Release asset must stay below 2 GiB")
        with ZipFile(pending) as check:
            bad = check.testzip()
            if bad is not None:
                raise ValueError("ZIP integrity failure in " + bad)
        pending.replace(target)
    except BaseException:
        pending.unlink(missing_ok=True)
        raise
    print(digest(target), name, flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=BASE / "dist")
    ap.add_argument(
        "--electron",
        type=Path,
        help="Official electron-v" + ELECTRON + "-win32-x64.zip",
    )
    ap.add_argument("--windows-only", action="store_true")
    args = ap.parse_args()
    if args.windows_only and not args.electron:
        ap.error("--windows-only requires --electron")
    if args.electron and digest(args.electron) != ELECTRON_SHA:
        ap.error("Electron release checksum mismatch")
    if any(not k.startswith("web/") or k.startswith("web/assets/") for k in FILES):
        ap.error("Unexpected application file")
    run(["node", "tools/assets.mjs", "verify"], cwd=BASE, check=True)
    for key in [*NOTICES, *FILES]:
        local(key)
    args.out.mkdir(parents=True, exist_ok=True)
    if not args.windows_only:
        bundle(args.out)
    if args.electron:
        bundle(args.out, args.electron)


if __name__ == "__main__":
    main()
