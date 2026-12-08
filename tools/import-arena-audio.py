#!/usr/bin/env python3
"""Index the sound clips supplied for the Beryndia arena without changing their encoding."""

import argparse
import hashlib
import json
import re
from collections import defaultdict
from contextlib import ExitStack
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

AUDIO_EXTENSIONS = (".ogg", ".wav", ".mp3")
MAX_CLIP_BYTES = 12 * 1024 * 1024
MOVEMENT_EVENTS = ('block.stone.step', 'entity.player.small_fall')
ALIASES = {
    "arena.melee.normal": "entity.player.attack.strong",
    "arena.melee.critical": "entity.player.attack.crit",
    "arena.melee.blocked": "entity.player.attack.nodamage",
    "block.enchantment.table.use": "block.enchantment_table.use",
    "entity.ender_dragon.growl": "entity.enderdragon.growl",
    "entity.irongolem.dead": "entity.irongolem.death",
    "entity.wither.dead": "entity.wither.death",
    "entity.zombie.attack.iron.door": "entity.zombie.attack_iron_door",
}


def sound_name(name):
    return name.lower().removeprefix("minecraft:")


def file_entries(sources, stack):
    for source in sources:
        if source.is_dir():
            for path in sorted(source.rglob("*")):
                if path.is_file() and not path.is_symlink():
                    yield path.relative_to(source).as_posix(), path.stat().st_size, path.read_bytes
        else:
            archive = stack.enter_context(ZipFile(source))
            for entry in archive.infolist():
                if not entry.is_dir():
                    yield entry.filename, entry.file_size, lambda zip=archive, info=entry: zip.read(info)


class ArchiveAudio:
    def __init__(self, entries):
        self.clips = defaultdict(list)
        self.registries = []
        for filename, size, read in entries:
            path = PurePosixPath(filename.replace("\\", "/").lower())
            if path.is_absolute() or ".." in path.parts or size > MAX_CLIP_BYTES:
                continue
            if path.name == "sounds.json":
                self.registries.append(json.loads(read()))
            elif path.suffix in AUDIO_EXTENSIONS:
                for index in range(len(path.parts)):
                    suffix = "/".join(path.parts[index:])
                    self.clips[suffix].append((filename, path.suffix, read))

    def find(self, name):
        path = name.replace(":", "/").lower()
        if path.startswith("minecraft/"):
            path = path.removeprefix("minecraft/")
        candidates = [path] if path.endswith(AUDIO_EXTENSIONS) else [path + ext for ext in AUDIO_EXTENSIONS]
        for candidate in candidates:
            matches = self.clips.get(candidate, [])
            if len(matches) == 1:
                return matches[0]
        return None


def resolve(registry, event, seen=frozenset()):
    if event in seen:
        return
    definition = registry.get(event, {})
    for clip in definition.get("sounds", []):
        if isinstance(clip, str):
            yield {"name": clip}
            continue
        if clip.get("type") != "event":
            yield clip
            continue
        referred = sound_name(clip["name"])
        for variant in resolve(registry, referred, seen | {event}):
            yield {
                **variant,
                "pitch": variant.get("pitch", 1) * clip.get("pitch", 1),
                "volume": variant.get("volume", 1) * clip.get("volume", 1),
                "weight": variant.get("weight", 1) * clip.get("weight", 1),
            }


def build_manifest(source, registry, events, public):
    destination = public / "audio" / "effects"
    destination.mkdir(parents=True, exist_ok=True)
    manifest = {}
    saved = {}
    for event in sorted(events):
        registry_name = event if event in registry else ALIASES.get(event, event)
        options = list(resolve(registry, registry_name)) or [{"name": registry_name}]
        direct = source.find(event)
        options_with_clips = [(option, source.find(option["name"])) for option in options]
        if direct and not any(clip for _, clip in options_with_clips):
            options_with_clips = [({}, direct)]
        for option, clip in options_with_clips:
            if clip is None:
                continue
            filename, extension, read = clip
            if filename not in saved:
                data = read()
                digest = hashlib.sha256(data).hexdigest()[:12]
                stem = PurePosixPath(filename.replace("\\", "/")).stem.lower()
                readable_name = re.sub(r"[^a-z0-9_-]", "-", stem)[:48]
                target = destination / f"{readable_name}-{digest}{extension}"
                target.write_bytes(data)
                saved[filename] = target.relative_to(public).as_posix()
            variant = {"src": saved[filename]}
            for field in ("pitch", "volume", "weight"):
                if field in option and option[field] != 1:
                    variant[field] = option[field]
            manifest.setdefault(event, []).append(variant)
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", nargs="+", type=Path, help="Archive or folder containing supplied sound clips.")
    parser.add_argument("--registry", type=Path, help="Optional base Minecraft sounds.json.")
    parser.add_argument("--public", type=Path, default=Path("public"))
    args = parser.parse_args()

    cue_manifest = json.loads((args.public / "arena-sounds.json").read_text(encoding="utf8"))
    events = {
        sound_name(cue["sound"])
        for entry in cue_manifest.values()
        for cues in entry.values()
        for cue in cues
    }
    events.update(alias for alias in ALIASES if alias.startswith("arena."))
    events.update(MOVEMENT_EVENTS)
    registry = json.loads(args.registry.read_text(encoding="utf8")) if args.registry else {}

    with ExitStack() as stack:
        source = ArchiveAudio(file_entries(args.sources, stack))
        for supplied_registry in source.registries:
            registry.update(supplied_registry)
        registry = {sound_name(event): definition for event, definition in registry.items()}
        manifest = build_manifest(source, registry, events, args.public)

    (args.public / "arena-audio.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )
    files = {variant["src"] for variants in manifest.values() for variant in variants}
    print(f"{len(manifest)}/{len(events)} events, {len(files)} audio files")
    missing = sorted(events - manifest.keys())
    if missing:
        print("Missing: " + ", ".join(missing))


if __name__ == "__main__":
    main()
