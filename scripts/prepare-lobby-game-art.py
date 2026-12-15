"""Prepare the game-menu artwork from the game assets and carved button master."""

import json
from math import cos, hypot, radians, sin
from pathlib import Path
from subprocess import check_output

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps


ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/images'
MASTERS = ROOT / 'docs/world/art/site'
THUMB_SIZE = (432, 270)
PAPER_SIZE = (360, 300)
PAPER_SOURCES = {'magic-workshop': 'games', 'side-scroller': 'science', 'detective-golden-owl': 'downloads'}


def load(path):
    return Image.open(ART / path).convert('RGBA')


def place(canvas, path, box, *, cell=None, pixel=False):
    source = load(path)
    if cell is not None:
        source = source.crop(cell)
    sprite = source.crop(source.getbbox())
    x, y, w, h = box
    sampling = Image.Resampling.NEAREST if pixel else Image.Resampling.LANCZOS
    sprite = ImageOps.contain(sprite, (w, h), sampling)
    canvas.alpha_composite(sprite, (x + (w - sprite.width) // 2, y + h - sprite.height))


def magic_workshop():
    folder = 'magic-workshop/display/'
    preview = ImageOps.fit(load(folder + 'workbench-twilight-v1.webp'), THUMB_SIZE, centering=(.5, .58))
    preview = Image.alpha_composite(preview, Image.new('RGBA', THUMB_SIZE, (30, 23, 36, 44)))

    bottle = load(folder + 'bottle-empty-v1.webp')
    liquid = load(folder + 'ui-liquid.webp')
    # Use the water texture inside the sprite's decorative edge. The bottle contour supplies the edge.
    opaque = liquid.getchannel('A').point(lambda value: 255 if value >= 245 else 0)
    left, top, right, bottom = opaque.getbbox()
    liquid = liquid.crop((left + 6, top + 10, right - 6, bottom - 6))

    bottles = ((188, 0, .34, (300, 127)), (190, 102, .39, (210, 84)))
    geometry_module = (ROOT / 'src/games/magic-workshop/liquid-geometry.ts').as_uri()
    requests = [(size * 560 / 1254, size * 851 / 1254, fraction, radians(degrees))
                for size, degrees, fraction, _ in bottles]
    shapes = json.loads(check_output(['node', '--input-type=module', '-e',
        f'import {{ liquidGeometry }} from {json.dumps(geometry_module)}; '
        f'console.log(JSON.stringify({json.dumps(requests)}.map(args => liquidGeometry(...args))));']))

    shadow = Image.new('RGBA', THUMB_SIZE)
    ImageDraw.Draw(shadow).ellipse((252, 243, 348, 252), fill=(40, 22, 19, 96))
    preview.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(3)))
    for (size, degrees, _, (mouth_x, mouth_y)), (width, height, _, angle), shape in zip(bottles, requests, shapes):
        # The artwork's clear interior is measured from the glass's bottom center, like in the game.
        base_x, base_y = size * 625 / 1254, size * 1063 / 1254
        lip_x = width * .16 if degrees else 0
        lip_y = -height * .955
        cosine, sine = cos(angle), sin(angle)
        origin_x = mouth_x - (lip_x * cosine - lip_y * sine)
        origin_y = mouth_y - (lip_x * sine + lip_y * cosine)

        def world(point):
            x, y = point['x'], point['y']
            return origin_x + x * cosine - y * sine, origin_y + x * sine + y * cosine

        glass = bottle.resize((size, size), Image.Resampling.LANCZOS)
        glass = glass.rotate(-degrees, resample=Image.Resampling.BICUBIC, expand=True)
        center_x, center_y = world({'x': size / 2 - base_x, 'y': size / 2 - base_y})
        position = (round(center_x - glass.width / 2), round(center_y - glass.height / 2))
        visible = glass.getchannel('A').point(lambda value: 255 if value >= 16 else 0).getbbox()
        assert visible and all(0 < visible[i] + position[i % 2] < THUMB_SIZE[i % 2] for i in range(4)), visible
        preview.alpha_composite(glass, position)

        mask = Image.new('L', THUMB_SIZE)
        ImageDraw.Draw(mask).polygon([world(point) for point in shape['points']], fill=255)
        bounds = mask.getbbox()
        assert bounds and min(bounds[:2]) > 0 and bounds[2] < THUMB_SIZE[0] and bounds[3] < THUMB_SIZE[1]
        water = Image.new('RGBA', THUMB_SIZE)
        water.paste(liquid.resize((bounds[2] - bounds[0], bounds[3] - bounds[1]), Image.Resampling.BICUBIC), bounds[:2])
        surface = [world(point) for point in shape['surface']]
        assert abs(surface[0][1] - surface[1][1]) < .01
        ImageDraw.Draw(water).line([(x, y + 1) for x, y in surface], fill='#b6f2ec', width=2)
        water.putalpha(ImageChops.multiply(water.getchannel('A'), mask.point(lambda value: round(value * .86))))
        preview.alpha_composite(water)
        glass.putalpha(glass.getchannel('A').point(lambda value: round(value * .13)))
        preview.alpha_composite(glass, position)

    # The two necks and continuous motion read at thumbnail size, like the game’s pouring animation.
    start, turn, end = bottles[1][3], (265, 88), bottles[0][3]
    stream = [tuple(round((1 - t)**2 * a + 2 * (1 - t) * t * b + t*t * c)
                    for a, b, c in zip(start, turn, end)) for t in (step / 40 for step in range(41))]
    drawing = ImageDraw.Draw(preview, 'RGBA')
    drawing.line(stream, fill='#156f85', width=8)
    drawing.line(stream, fill='#63d9e6', width=5)
    drawing.line([(x, y - 1) for x, y in stream], fill='#dbfffa', width=2)
    return preview


def magic_library():
    folder = 'side-scroller/'
    backgrounds = folder + 'world/backgrounds/'
    preview = Image.new('RGBA', THUMB_SIZE, '#bdddf4')
    for name, size, y in (
        ('background_clouds', (432, 270), 0),
        ('background_fade_hills', (432, 210), 53),
        ('background_fade_trees', (432, 174), 95),
    ):
        layer = load(backgrounds + name + '.webp')
        if name != 'background_clouds':
            layer.putalpha(layer.getchannel('R').point(lambda red: min(255, (255 - red) * 6)))
        preview.alpha_composite(layer.resize(size), (0, y))

    for start, y, count in ((0, 221, 3), (311, 211, 3)):
        for i in range(count):
            edge = 'left' if i == 0 else 'right' if i == count - 1 else 'middle'
            terrain = load(folder + f'world/terrain/terrain_stone_horizontal_{edge}.webp')
            preview.alpha_composite(terrain.resize((40, 48), Image.Resampling.NEAREST), (start + i * 40, y))
    for color, x, y in (('red', 140, 185), ('blue', 200, 152), ('red', 266, 127)):
        place(preview, folder + f'world/obstacles/block_{color}.webp', (x, y, 36, 36), pixel=True)
    place(preview, folder + 'sprites/milo-jump-v1.webp', (174, 55, 82, 89), cell=(512, 0, 768, 256), pixel=True)
    place(preview, folder + 'sprites/finish-portal-v1.webp', (337, 139, 66, 64), cell=(0, 0, 256, 256), pixel=True)
    return preview


def golden_owl():
    folder = 'detective/golden-owl/'
    office = load(folder + 'background1.webp')
    for frame, x, y, width, height in (('picture1', 202, 102, 102, 139), ('picture2', 665, 125, 102, 142)):
        # The case positions its actual paintings on a 960 × 600 reference stage.
        scale = office.width / 960
        painting = load(folder + frame + '_frame.webp')
        office.alpha_composite(painting.resize((round(width * scale), round(height * scale)), Image.Resampling.LANCZOS),
                               (round(x * scale), round(y * scale)))
    size = tuple(value * 2 for value in THUMB_SIZE)
    preview = office.resize(size, Image.Resampling.LANCZOS, box=(370, 290, 2470, 1602.5))
    preview = Image.alpha_composite(preview, Image.new('RGBA', size, (25, 19, 31, 42)))

    # Zoom in on the empty display stand. The plaque’s date is an in-game clue.
    stand = load(folder + 'trophy.webp')
    stand = stand.resize((280, 286), Image.Resampling.LANCZOS)
    engraving = (83, 69, 201, 194)
    stand.paste(stand.crop(engraving).filter(ImageFilter.GaussianBlur(3.5)), engraving[:2])
    shadow = Image.new('RGBA', size)
    ImageDraw.Draw(shadow).ellipse((252, 394, 543, 430), fill=(22, 16, 16, 142))
    preview.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(8)))
    preview.alpha_composite(stand, (260, 124))
    drawing = ImageDraw.Draw(preview, 'RGBA')
    drawing.arc((238, 104, 562, 428), start=193, end=255, fill='#bc905c', width=6)
    drawing.arc((238, 104, 562, 428), start=283, end=345, fill='#bc905c', width=6)
    magnifier = Image.open(ROOT / 'docs/world/art/detective/shared/magnifier-v1.png').convert('RGBA')
    alpha = magnifier.getchannel('A').point(lambda value: 0 if value < 8 else value)
    magnifier.putalpha(alpha)
    magnifier = ImageOps.contain(magnifier.crop(alpha.getbbox()), (347, 381), Image.Resampling.LANCZOS)
    office_light = ImageOps.colorize(magnifier.convert('L'), '#261d19', '#929e93')
    toned = Image.blend(magnifier.convert('RGB'), office_light, .72).filter(ImageFilter.GaussianBlur(.7))
    toned.putalpha(magnifier.getchannel('A'))
    magnifier = toned
    preview.alpha_composite(magnifier, (398, 482 - magnifier.height))
    return preview


def card_paper(source):
    paper = Image.open(MASTERS / f'lobby-parchment-{source}-v3.png').convert('RGBA')
    paper = paper.resize(PAPER_SIZE, Image.Resampling.NEAREST)
    w, h = PAPER_SIZE
    shade = Image.new('L', PAPER_SIZE)
    shade.putdata([
        round(255 * (1 - .26 * max(0, 1 - hypot(min(x, w - x - 1) / (w * .29),
                                                min(y, h - y - 1) / (h * .28)))))
        for y in range(h) for x in range(w)
    ])
    shaded = ImageChops.multiply(paper.convert('RGB'), Image.merge('RGB', (shade, shade, shade)))
    shaded.putalpha(paper.getchannel('A'))
    return shaded


def carved_button():
    button = Image.open(MASTERS / 'lobby-game-button-v1.png')
    assert button.mode == 'RGBA' and button.size == (1254, 1254)
    alpha = button.getchannel('A').point(lambda value: 0 if value < 8 else value)
    bounds = alpha.getbbox()
    crop = (101, 97, 1153, 1149)
    assert bounds and all((crop[0] < bounds[0], crop[1] < bounds[1], bounds[2] < crop[2], bounds[3] < crop[3]))
    button.putalpha(alpha)
    return button.crop(crop).resize((88, 88), Image.Resampling.NEAREST)


def prepare():
    files = []

    def export(name, art, *, lossless=False):
        destination = ART / 'site' / f'lobby-{name}.webp'
        art.save(destination, 'WEBP', quality=88, lossless=lossless, method=6)
        files.append({'file': destination.name, 'size': art.size, 'bytes': destination.stat().st_size})

    with Image.open(MASTERS / 'lobby-spot-the-difference-preview-v1.png') as source:
        export('spot-the-difference-preview-v1', source.convert('RGB').resize(THUMB_SIZE, Image.Resampling.LANCZOS))
    export('spot-the-difference-paper-v1', ImageOps.mirror(card_paper('games')), lossless=True)
    for name, compose, version in (
        ('magic-workshop', magic_workshop, 5),
        ('side-scroller', magic_library, 1),
        ('detective-golden-owl', golden_owl, 4),
    ):
        export(f'{name}-preview-v{version}', compose().convert('RGB'))
        export(f'{name}-paper-v1', card_paper(PAPER_SOURCES[name]), lossless=True)
    for name, paper in (('water-acid-base', 'world'), ('magic-ink', 'teacher-tools')):
        with Image.open(MASTERS / f'lobby-{name}-capture-v1.jpg') as screenshot:
            # Some stages are wider than the card. Extend the stage's own backdrop around the capture.
            preview = ImageOps.pad(screenshot, THUMB_SIZE, Image.Resampling.LANCZOS, color=screenshot.getpixel((0, 0)))
        export(f'{name}-preview-v1', preview)
        export(f'{name}-paper-v1', card_paper(paper), lossless=True)
    export('game-button-v1', carved_button(), lossless=True)
    return files


if __name__ == '__main__':
    for file in prepare():
        print(file['file'], file['size'], file['bytes'])
