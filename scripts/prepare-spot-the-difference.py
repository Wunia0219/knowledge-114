"""Pack verified diptychs as lossless base images, transparent changes and hit masks."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / ".art-output/spot-the-difference"
VERIFIED = SOURCE / "verified"
RUNTIME = ROOT / "assets/images/spot-the-difference"
LEVELS = RUNTIME / "levels"


def save_lossless(image, path):
    buffer = BytesIO()
    image.save(buffer, format="WEBP", lossless=True, method=6)
    if not path.exists() or path.read_bytes() != buffer.getvalue():
        path.write_bytes(buffer.getvalue())


def prepare_level(task):
    folder, entry, title = task
    file = entry["file"]
    level_id = Path(file).stem
    width, height = entry["panel"]
    separator = entry["separator"]
    with Image.open(folder / file) as board:
        assert board.mode == "RGB" and board.size == (width * 2 + separator, height), file
        left = board.crop((0, 0, width, height))
        right = board.crop((width + separator, 0, board.width, height))

    panels = [(f"mona-lisa-{side}-v1.webp" if level_id == "01-mona-lisa"
               else f"levels/{level_id}-{side}.webp") for side in ("left", "right")]
    base, patch = [RUNTIME / name for name in panels]
    labels = f"levels/{level_id}-mask.png"
    with Image.open(folder / "masks" / file) as mask:
        assert mask.mode == "L" and mask.size == (width, height), file
        assert {value for _, value in mask.getcolors(256)} == set(range(6)), file
        assert mask.histogram()[1:6] == [item["pixels"] for item in entry["answers"]], file
        red, green, blue = ImageChops.difference(left, right).split()
        changes = ImageChops.lighter(ImageChops.lighter(red, green), blue)
        alpha = mask.point(lambda value: 255 if value else 0)
        assert changes.point(lambda value: 255 if value else 0).tobytes() == alpha.tobytes(), file
        mask.save(RUNTIME / labels, optimize=True)
        with Image.open(RUNTIME / labels) as saved:
            assert saved.tobytes() == mask.tobytes(), file

    # Only transmit changed pixels twice. Binary alpha avoids blending at the edges.
    delta = Image.new("RGBA", right.size)
    delta.paste(right, mask=alpha)
    save_lossless(left, base)
    save_lossless(delta, patch)
    with Image.open(base) as saved, Image.open(patch) as overlay:
        assert saved.size == overlay.size == left.size, file
        assert saved.convert("RGB").tobytes() == left.tobytes(), file
        restored = Image.alpha_composite(saved.convert("RGBA"), overlay)
        assert restored.convert("RGB").tobytes() == right.tobytes(), file

    digest = sha256()
    files = (base, patch, RUNTIME / labels)
    for path in files:
        digest.update(path.read_bytes())
    print(f"Verified {level_id}", flush=True)
    return {"id": level_id, "title": title, "width": width, "height": height,
            "panels": panels, "mask": labels, "revision": digest.hexdigest()[:12],
            "bytes": [path.stat().st_size for path in files]}


def main():
    assert __debug__, "Run with assertions enabled"
    authoring = (SOURCE / "masterpieces/answers-and-prompts.md").read_text(encoding="utf-8")
    titles = {int(number): name for number, name in re.findall(r"^\| \[(\d+)《([^》]+)》\]", authoring, re.M)}
    tasks = []
    for folder in [VERIFIED, *(VERIFIED / f"{n}-{n+9}" for n in range(21, 101, 10))]:
        for entry in json.loads((folder / "answers.json").read_text(encoding="utf-8")):
            number = int(entry["file"].split("-")[0])
            assert number == len(tasks) + 1, entry["file"]
            tasks.append((folder, entry, titles[number]))
    assert len(tasks) == len(titles) == 100
    LEVELS.mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        levels = list(pool.map(prepare_level, tasks))
    (LEVELS / "index.json").write_text(json.dumps(levels, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Verified {len(levels)} pairs and masks")


if __name__ == "__main__":
    main()
