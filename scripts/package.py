#!/usr/bin/env python3
"""Build the three beginner-downloadable source ZIP packages."""

import json
import shutil
import struct
import tempfile
import zlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
PACKAGES = {
    "web": ROOT / "ArthAI_Web.zip",
    "pwa": ROOT / "ArthAI_PWA.zip",
    "android": ROOT / "ArthAI_Android.zip",
}


def png_chunk(kind: bytes, data: bytes) -> bytes:
    payload = kind + data
    return struct.pack(">I", len(data)) + payload + struct.pack(">I", zlib.crc32(payload) & 0xFFFFFFFF)


def make_icon(size: int) -> bytes:
    rows = bytearray()
    center = (size - 1) / 2
    radius = size * 0.48
    for y in range(size):
        rows.append(0)
        for x in range(size):
            dx, dy = x - center, y - center
            distance = (dx * dx + dy * dy) ** 0.5
            if distance > radius:
                rgba = (16, 15, 14, 0)
            else:
                shade = max(0.0, min(1.0, 1 - distance / (radius * 1.5)))
                r = int(27 + 45 * shade)
                g = int(23 + 28 * shade)
                b = int(19 + 10 * shade)
                # Draw a thick, geometric gold "A" without a third-party image library.
                nx = (x - center) / (size * 0.24)
                ny = (y - center) / (size * 0.31)
                left = abs(nx + 0.58 * ny)
                right = abs(nx - 0.58 * ny)
                bar = abs(ny + 0.04) < 0.13 and abs(nx) < 0.48
                letter = (left < 0.13 or right < 0.13) and -0.8 < ny < 0.72
                if letter or bar:
                    rgba = (238, 183, 105, 255)
                else:
                    rgba = (r, g, b, 255)
            rows.extend(rgba)
    header = struct.pack(">2I5B", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", header) + png_chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + png_chunk(b"IEND", b"")


def copy_tree(source: Path, destination: Path) -> None:
    shutil.copytree(
        source,
        destination,
        ignore=shutil.ignore_patterns(".env", ".DS_Store", "__pycache__", "*.pyc", ".git")
    )


def add_file(zip_file: ZipFile, path: Path, root: Path) -> None:
    zip_file.write(path, path.relative_to(root))


def zip_directory(source: Path, destination: Path) -> None:
    with ZipFile(destination, "w", ZIP_DEFLATED) as archive:
        for path in sorted(source.rglob("*")):
            if path.is_file():
                add_file(archive, path, source)


def main() -> None:
    web_zip, pwa_zip, android_zip = PACKAGES.values()
    for path in PACKAGES.values():
        if path.exists():
            path.unlink()
    icon_dir = ROOT / "pwa" / "icons"
    icon_dir.mkdir(parents=True, exist_ok=True)
    for size in (192, 512):
        (icon_dir / f"icon-{size}.png").write_bytes(make_icon(size))

    with tempfile.TemporaryDirectory(prefix="arth-ai-packages-") as temporary:
        staging = Path(temporary)
        docs = [
            ROOT / "README_HINDI.md",
            ROOT / "GITHUB_SETUP_GUIDE_HINDI.md",
            ROOT / "APK_BUILD_GUIDE_HINDI.md",
            ROOT / "FEATURE_STATUS.md",
        ]

        web = staging / "ArthAI_Web"
        web.mkdir()
        copy_tree(ROOT / "web", web / "web")
        copy_tree(ROOT / "backend", web / "backend")
        for doc in docs:
            shutil.copy2(doc, web / doc.name)
        index_file = web / "web" / "index.html"
        index_file.write_text(
            index_file.read_text(encoding="utf-8").replace(
                '  <link rel="manifest" href="./manifest.webmanifest">\n', ""
            ),
            encoding="utf-8"
        )
        (web / "web" / "manifest.webmanifest").unlink(missing_ok=True)
        zip_directory(web, web_zip)

        pwa = staging / "ArthAI_PWA"
        pwa.mkdir()
        copy_tree(ROOT / "web", pwa / "web")
        for name in ("index.html", "app.css", "app.js"):
            shutil.copy2(ROOT / "web" / name, pwa / name)
        copy_tree(ROOT / "pwa", pwa / "pwa")
        for name in ("manifest.webmanifest", "sw.js"):
            shutil.copy2(ROOT / "pwa" / name, pwa / name)
        shutil.copytree(ROOT / "pwa" / "icons", pwa / "icons", dirs_exist_ok=True)
        copy_tree(ROOT / "backend", pwa / "backend")
        for doc in docs:
            shutil.copy2(doc, pwa / doc.name)
        zip_directory(pwa, pwa_zip)

        android = staging / "ArthAI_Android"
        android.mkdir()
        for name in ("app", "build.gradle.kts", "settings.gradle.kts", "gradle.properties", ".gitignore"):
            source = ROOT / name
            destination = android / name
            if source.is_dir():
                copy_tree(source, destination)
            else:
                shutil.copy2(source, destination)
        copy_tree(ROOT / ".github", android / ".github")
        copy_tree(ROOT / "backend", android / "backend")
        for doc in docs:
            shutil.copy2(doc, android / doc.name)
        zip_directory(android, android_zip)

    for name, path in PACKAGES.items():
        print(f"Created {path.name} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
