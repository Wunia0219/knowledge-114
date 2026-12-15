"""Build WOFF2 notice fonts with fonttools and brotli: python scripts/prepare-guild-font.py Iansui-Regular.ttf [AbbrFesFont.ttf]."""

import sys
from pathlib import Path
from re import findall

from fontTools import subset
from fontTools.ttLib import TTFont


def subset_font(font, text, *, keep_substitutions=True):
    options = subset.Options()
    options.name_IDs = ['*']
    if not keep_substitutions:
        options.drop_tables += ['GSUB']
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=text)
    subsetter.subset(font)


def save_font(font, directory, family):
    # Name the derivative independently of the original OFL font.
    for record in font['name'].names:
        if record.nameID in (1, 3, 4, 6, 16):
            record.string = family.replace(' ', '') + '-Regular' if record.nameID == 6 else family
    font.flavor = 'woff2'
    font.save(directory / (family.lower().replace(' ', '-') + '.woff2'))


def heading_text(root, app):
    titles = findall(r"name:\s*'([^']+)'", app)
    for category in ('game', 'science'):
        entries = (root / f'src/content/{category}Entrances.ts').read_text(encoding='utf-8')
        titles.extend(findall(r"title:\s*'([^']+)'", entries))
    menu = (root / 'src/app/LobbyShelf.tsx').read_text(encoding='utf-8')
    titles.extend(findall(r"title:\s*'([^']+)'", menu))
    header = (root / 'src/app/ShelfHeader.tsx').read_text(encoding='utf-8')
    titles.extend(findall(r'[\u3400-\u9fff]+', header))
    teacher = (root / 'src/app/TeacherTools.tsx').read_text(encoding='utf-8')
    titles.extend(findall(r'<strong>([^<]+)</strong>', teacher))
    return ''.join(titles)


def check_headings(font, labels):
    missing = set(labels) - set(map(chr, font.getBestCmap()))
    if missing:
        raise ValueError('公會手寫字缺字：' + ''.join(sorted(missing)))


def main():
    root = Path(__file__).resolve().parents[1]
    directory = root / 'assets/fonts/site'
    text = (root / 'src/app/App.tsx').read_text(encoding='utf-8')
    if sys.argv[1] == '--check':
        with TTFont(directory / 'guild-handwriting.woff2') as font:
            check_headings(font, heading_text(root, text))
        return
    with TTFont(sys.argv[1], recalcTimestamp=False) as font:
        subset_font(font, text)
        save_font(font, directory, 'Guild Lettering')
    if len(sys.argv) > 2:
        labels = heading_text(root, text)
        with TTFont(sys.argv[2], recalcTimestamp=False) as font:
            # Keep full navigation labels even when the upstream face defines abbreviations.
            subset_font(font, labels, keep_substitutions=False)
            check_headings(font, labels)
            save_font(font, directory, 'Guild Handwriting')


if __name__ == '__main__':
    main()
