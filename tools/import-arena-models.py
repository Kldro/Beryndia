#!/usr/bin/env python3
"""Convert supplied v13 .armour weapon skins into the arena's cuboid models.

Uses the existing Armourer's Workshop reader in render-armour.py (Pillow).
"""

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import runpy
import unicodedata


ROOT = Path(__file__).resolve().parent.parent
CATALOGS = {'classes': 'game-data', 'weapons': 'weapons', 'relics': 'relics', 'rifts': 'rifts'}
RENDERER = runpy.run_path(str(Path(__file__).with_name('render-armour.py')))


def file_key(name):
    return ''.join(unicodedata.normalize('NFC', name).casefold().split()).removeprefix('new')


def source_skins(directory):
    skins = {}
    for path in sorted(directory.rglob('*.armour')):
        key = file_key(path.stem)
        previous = skins.get(key)
        if previous and previous.read_bytes() != path.read_bytes():
            raise ValueError(f'Conflicting skins named {path.stem}')
        skins[key] = path
    return skins


def voxel_colors(cubes):
    voxels = {}
    for position, (_, paint) in cubes.items():
        exposed = []
        painted = []
        for face, normal in enumerate(RENDERER['FACE_NORMALS']):
            red, green, blue, alpha = paint[4 * face:4 * face + 4]
            if not alpha:
                continue
            rgb = (red, green, blue)
            painted.append(rgb)
            if tuple(coordinate + step for coordinate, step in zip(position, normal)) not in cubes:
                exposed.append(rgb)
        if not painted:
            continue
        color, _ = Counter(exposed or painted).most_common(1)[0]
        x, y, z = position
        voxels[x, -y - 1, z] = '#%02x%02x%02x' % color
    return voxels


def merge_axis(boxes, axis):
    groups = defaultdict(list)
    for low, high, color in boxes:
        fixed_bounds = tuple((low[i], high[i]) for i in range(3) if i != axis)
        groups[color, fixed_bounds].append((low, high))

    merged = []
    for (color, _), group in groups.items():
        group.sort(key=lambda box: box[0][axis])
        low, high = group[0]
        for next_low, next_high in group[1:]:
            if high[axis] == next_low[axis]:
                high = next_high
            else:
                merged.append((low, high, color))
                low, high = next_low, next_high
        merged.append((low, high, color))
    return merged


def arena_boxes(voxels):
    if not voxels:
        raise ValueError('No painted voxels')

    boxes = [(point, tuple(value + 1 for value in point), color) for point, color in voxels.items()]
    while True:
        size = len(boxes)
        for axis in range(3):
            boxes = merge_axis(boxes, axis)
        if size == len(boxes):
            break

    bounds = [(min(values), max(values) + 1) for values in zip(*voxels)]
    center = [(low + high) / 2 for low, high in bounds]
    size = max(high - low for low, high in bounds)

    def normalized(point):
        return [round((coordinate - offset) / size, 6) for coordinate, offset in zip(point, center)]

    return [[*normalized(low), *normalized(high), color] for low, high, color in sorted(boxes)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Folder containing the supplied .armour files')
    parser.add_argument('output', type=Path, nargs='?', default=ROOT / 'public/arena-models.json')
    args = parser.parse_args()
    models = {}
    missing = []
    total_voxels = 0

    try:
        skins = source_skins(args.source)
        for catalog, filename in CATALOGS.items():
            data = json.loads((ROOT / 'public' / f'{filename}.json').read_text(encoding='utf-8'))
            items = data['classes' if catalog == 'classes' else 'weapons']
            for item in items:
                identifier = f'{catalog}:{item["id"]}'
                skin = skins.get(file_key(item['name']))
                if not skin:
                    missing.append(identifier)
                    continue
                voxels = voxel_colors(RENDERER['read_weapon'](skin))
                total_voxels += len(voxels)
                models[identifier] = arena_boxes(voxels)
        if not models:
            raise ValueError('None of the supplied skins matched a catalog entry')

        # A line per weapon keeps the generated file compact while preserving catalog boundaries.
        entries = [f'  {json.dumps(key, ensure_ascii=False)}:{json.dumps(boxes, separators=(",", ":"))}'
                   for key, boxes in models.items()]
        args.output.write_text('{\n' + ',\n'.join(entries) + '\n}\n', encoding='utf-8')
    except (OSError, ValueError) as error:
        parser.exit(1, f'{error}\n')

    print(f'{len(models)} models, {total_voxels} voxels to {sum(map(len, models.values()))} cuboids')
    if missing:
        print('Missing models: ' + ', '.join(missing))


if __name__ == '__main__':
    main()
