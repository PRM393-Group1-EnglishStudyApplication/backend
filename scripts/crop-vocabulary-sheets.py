from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageOps


MANIFEST = Path(sys.argv[1] if len(sys.argv) > 1 else "assets/curriculum/v2/image-manifest.json")
CANVAS_SIZE = 512
CONTENT_SIZE = 480


def crop_panel(source: Image.Image, panel_index: int) -> Image.Image:
    column = panel_index % 4
    row = panel_index // 4
    left = round(column * source.width / 4)
    right = round((column + 1) * source.width / 4)
    top = round(row * source.height / 2)
    bottom = round((row + 1) * source.height / 2)
    panel = source.crop((left, top, right, bottom)).convert("RGB")

    contained = ImageOps.contain(
        panel,
        (CONTENT_SIZE, CONTENT_SIZE),
        Image.Resampling.LANCZOS,
    )
    canvas = Image.new("RGB", (CANVAS_SIZE, CANVAS_SIZE), "white")
    canvas.paste(
        contained,
        ((CANVAS_SIZE - contained.width) // 2, (CANVAS_SIZE - contained.height) // 2),
    )
    return canvas


entries = json.loads(MANIFEST.read_text(encoding="utf-8"))
if len(entries) != 192:
    raise RuntimeError(f"Expected 192 manifest entries, got {len(entries)}")

source_cache: dict[str, Image.Image] = {}
written: list[Path] = []

for entry in entries:
    source_path = Path(entry["sourceFile"])
    source = source_cache.get(str(source_path))
    if source is None:
        source = Image.open(source_path).convert("RGB")
        source_cache[str(source_path)] = source

    image = crop_panel(source, int(entry["panelIndex"]))
    difference = ImageChops.difference(image, Image.new("RGB", image.size, "white"))
    if difference.getbbox() is None:
        raise RuntimeError(f"Blank crop for {entry['lessonTitle']} / {entry['word']}")

    destination = Path(entry["localFile"])
    destination.parent.mkdir(parents=True, exist_ok=True)
    image.save(destination, "WEBP", quality=88, method=6)
    written.append(destination)

if len(written) != 192 or len(set(written)) != 192:
    raise RuntimeError("The crop output is incomplete or contains duplicate paths.")

for path in written:
    with Image.open(path) as image:
        if image.size != (CANVAS_SIZE, CANVAS_SIZE) or image.format != "WEBP":
            raise RuntimeError(f"Invalid output image: {path}")

print(f"Created and verified {len(written)} vocabulary WebP images.")
