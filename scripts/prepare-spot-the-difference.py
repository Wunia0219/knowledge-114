"""Pack the approved diptychs and their pixel masks for the game."""
import json
import re
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / ".art-output/spot-the-difference"
VERIFIED = SOURCE / "verified"
RUNTIME = ROOT / "assets/images/spot-the-difference"
LEVELS = RUNTIME / "levels"


def load_rgb(path):
    with Image.open(path) as image:
        return image.convert("RGB")


def save_panel(panel, path):
    pixels = panel.tobytes()
    if path.exists():
        current = load_rgb(path)
        if current.size == panel.size and current.tobytes() == pixels:
            return
    panel.save(path, lossless=True, method=4)
    saved = load_rgb(path)
    if saved.size != panel.size or saved.tobytes() != pixels:
        raise ValueError(f"Panel pixels do not match: {path}")


def prepare_level(entry, titles):
    file = entry["file"]
    level_id = Path(file).stem
    width, height = entry["panel"]
    separator = entry["separator"]
    board = load_rgb(VERIFIED / file)
    assert board.size == (width * 2 + separator, height), file
    left = board.crop((0, 0, width, height))
    right = board.crop((width + separator, 0, board.width, height))

    with Image.open(VERIFIED / "masks" / file) as mask:
        assert mask.mode == "L" and mask.size == (width, height), file
        assert {value for _, value in mask.getcolors(256)} == set(range(6)), file
        assert mask.histogram()[1:6] == [item["pixels"] for item in entry["answers"]], file
        red, green, blue = ImageChops.difference(left, right).split()
        changes = ImageChops.lighter(ImageChops.lighter(red, green), blue)
        assert changes.point(lambda value: 255 if value else 0).tobytes() == mask.point(
            lambda value: 255 if value else 0
        ).tobytes(), file
        mask.save(LEVELS / f"{level_id}-mask.png", optimize=True)

    panels = []
    for image, side in [(left, "left"), (right, "right")]:
        relative = (f"mona-lisa-{side}-v1.webp" if level_id == "01-mona-lisa"
                    else f"levels/{level_id}-{side}.webp")
        save_panel(image, RUNTIME / relative)
        panels.append(relative)
    return {"id": level_id, "title": titles[int(level_id[:2])], "width": width,
            "height": height, "panels": panels, "mask": f"levels/{level_id}-mask.png"}


def main():
    specs = json.loads((VERIFIED / "answers.json").read_text(encoding="utf-8"))
    authoring = (SOURCE / "masterpieces/answers-and-prompts.md").read_text(encoding="utf-8")
    titles = {int(number): name for number, name in re.findall(r"^\| \[(\d+)《([^》]+)》\]", authoring, re.M)}
    assert len(specs) == len(titles) == 20
    LEVELS.mkdir(exist_ok=True)
    levels = [prepare_level(entry, titles) for entry in specs]
    (LEVELS / "index.json").write_text(json.dumps(levels, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Verified {len(levels)} pairs and masks")


if __name__ == "__main__":
    main()
