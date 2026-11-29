#!/usr/bin/env python3
"""Render an Armourer's Workshop v13 .armour weapon to a transparent WebP.

Requires Pillow. The v13 layout is documented in Armourer's Workshop's
SkinSerializerV13, SkinPartSerializerV13, and SkinCubeData source files.
"""

import argparse
from io import BytesIO
import math
from pathlib import Path
from struct import Struct

from PIL import Image, ImageDraw


CUBE = Struct('>Bbbb24B')
FACE_NORMALS = ((0, 1, 0), (0, -1, 0), (0, 0, -1), (0, 0, 1), (1, 0, 0), (-1, 0, 0))


class SkinReader(BytesIO):
    def take(self, size):
        value = self.read(size)
        if len(value) != size:
            raise ValueError('Truncated skin data')
        return value

    def number(self, pattern):
        field = Struct('>' + pattern)
        return field.unpack(self.take(field.size))[0]

    def string(self):
        return self.take(self.number('H')).decode('utf-8', 'replace')

    def expect(self, label):
        if self.string() != label:
            raise ValueError(f'Expected {label}')


def read_weapon(path):
    if path.stat().st_size > 16 * 1024 * 1024:
        raise ValueError('Skin exceeds the 16 MiB renderer limit')
    stream = SkinReader(path.read_bytes())
    if stream.number('I') != 13:
        raise ValueError("Expected Armourer's Workshop version 13")
    stream.expect('AW-SKIN-START')
    stream.expect('PROPS-START')
    for _ in range(stream.number('I')):
        stream.string()
        kind = stream.number('B')
        if kind == 0:
            stream.string()
        elif kind in (1, 2, 3):
            stream.take({1: 4, 2: 8, 3: 1}[kind])
        else:
            raise ValueError(f'Unknown property kind {kind}')
    stream.expect('PROPS-END')
    stream.expect('TYPE-START')
    stream.string()
    stream.expect('TYPE-END')
    stream.expect('PAINT-START')
    if stream.number('B'):
        stream.take(64 * 32 * 4)
    stream.expect('PAINT-END')
    if stream.number('B') != 1:
        raise ValueError('Expected a single-part weapon skin')
    stream.expect('PART-START')
    stream.string()
    count = stream.number('I')
    if not 0 < count <= 20_000:
        raise ValueError(f'Unexpected voxel count {count}')
    cubes = {}
    for cube in CUBE.iter_unpack(stream.take(CUBE.size * count)):
        kind, x, y, z, *colors = cube
        if kind > 3:
            raise ValueError(f'Unknown voxel kind {kind}')
        cubes[x, y, z] = (kind, colors)
    stream.take(4 * stream.number('I'))
    stream.expect('PART-END')
    stream.expect('AW-SKIN-END')
    if stream.read(1):
        raise ValueError('Unexpected trailing skin data')
    return cubes


def dot(left, right):
    return sum(a * b for a, b in zip(left, right))


def normalized(vector):
    length = math.sqrt(dot(vector, vector))
    return tuple(component / length for component in vector)


def camera(cubes, tilt):
    spans = [max(axis) - min(axis) for axis in map(list, zip(*cubes))]
    if spans[1] < spans[0] and spans[1] < spans[2]:
        forward = normalized((0.44, -1.0, -0.22))
        right = normalized((1, 0.44, 0))
    else:
        forward = normalized((1.0, -0.21, 0.30))
        right = normalized((0.30, 0, -1.0))
    down = (
        right[1] * forward[2] - right[2] * forward[1],
        right[2] * forward[0] - right[0] * forward[2],
        right[0] * forward[1] - right[1] * forward[0],
    )
    if down[1] < 0 and spans[1] >= spans[0]:
        down = tuple(-value for value in down)
    angle = math.radians(tilt)
    cosine = math.cos(angle)
    sine = math.sin(angle)
    return (
        tuple(a * cosine - b * sine for a, b in zip(right, down)),
        tuple(a * sine + b * cosine for a, b in zip(right, down)),
        forward,
    )


def visible_faces(cubes, direction):
    light = normalized((0.7, -0.8, -0.35))
    for position, (kind, colors) in cubes.items():
        is_glass = kind in (2, 3)
        for index, normal in enumerate(FACE_NORMALS):
            if dot(normal, direction) <= 0:
                continue
            neighbor = tuple(a + b for a, b in zip(position, normal))
            if neighbor in cubes and (is_glass or cubes[neighbor][0] < 2):
                continue
            color_index = index * 4
            if colors[color_index + 3] == 0:
                continue
            coordinate = next(i for i in range(3) if normal[i])
            others = [i for i in range(3) if i != coordinate]
            vertices = []
            for x, y in ((0, 0), (1, 0), (1, 1), (0, 1)):
                corner = list(position)
                corner[coordinate] += normal[coordinate] > 0
                corner[others[0]] += x
                corner[others[1]] += y
                vertices.append(tuple(corner))
            brightness = 1 if kind in (1, 3) else 0.77 + max(0, dot(normal, light)) * 0.28
            rgb = tuple(min(255, round(channel * brightness)) for channel in colors[color_index:color_index + 3])
            yield vertices, (*rgb, 127 if is_glass else 255)


def render(cubes, size, tilt):
    right, down, direction = camera(cubes, tilt)
    faces = []
    for vertices, color in visible_faces(cubes, direction):
        plane = [(dot(right, corner), dot(down, corner)) for corner in vertices]
        depth = sum(dot(direction, corner) for corner in vertices) / 4
        faces.append((depth, plane, color))
    if not faces:
        raise ValueError('Skin has no visible painted faces')

    pixels = size * 3
    x, y = zip(*(point for _, plane, _ in faces for point in plane))
    scale = (pixels * 0.90) / max(max(x) - min(x), max(y) - min(y))
    offset_x = (pixels - (min(x) + max(x)) * scale) / 2
    offset_y = (pixels - (min(y) + max(y)) * scale) / 2
    image = Image.new('RGBA', (pixels, pixels))
    brush = ImageDraw.Draw(image)
    for _, plane, color in sorted(faces, key=lambda face: face[0]):
        points = [(round(x * scale + offset_x), round(y * scale + offset_y)) for x, y in plane]
        if color[3] == 255:
            brush.polygon(points, fill=color)
            continue
        origin_x = min(x for x, _ in points)
        origin_y = min(y for _, y in points)
        width = max(x for x, _ in points) - origin_x + 1
        height = max(y for _, y in points) - origin_y + 1
        layer = Image.new('RGBA', (width, height))
        polygon = [(x - origin_x, y - origin_y) for x, y in points]
        ImageDraw.Draw(layer).polygon(polygon, fill=color)
        image.alpha_composite(layer, dest=(origin_x, origin_y))
    return image.resize((size, size), Image.Resampling.LANCZOS)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--size', type=int, default=256)
    parser.add_argument('--tilt', type=float, default=39)
    args = parser.parse_args()
    if not 32 <= args.size <= 640:
        parser.error('--size must be 32 to 640 pixels')
    try:
        image = render(read_weapon(args.source), args.size, args.tilt)
        image.save(args.output, format='WEBP', lossless=True, method=6)
    except (OSError, ValueError) as error:
        parser.exit(1, f'{args.source.name}: {error}\n')


if __name__ == '__main__':
    main()
