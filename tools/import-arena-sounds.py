#!/usr/bin/env python3
"""Extract practice-arena sound cues from MagicSpells and Skript configuration."""

import argparse
from collections import defaultdict
from functools import lru_cache
import json
import math
from pathlib import Path, PurePosixPath
import re
from zipfile import ZipFile

import yaml


PUBLIC = Path(__file__).resolve().parents[1] / 'public'
TICK_MS = 50
MAX_DELAY_MS = 40_000
MAX_CUES = 96
EDITION_CONTROLS = {'우': 'r', '쉬좌': 'sl', '쉬우': 'sr', '쉬쉬': 'ss'}
CLASS_SLOTS = {
    '네르시아': 31, '네일링': 32, '데비드': 33, '드라이어드': 34, '드레파논': 35,
    '라베스': 36, '룬로스': 37, '베르데린': 38, '브류나크': 39, '세리스': 40,
    '세피르': 41, '알타이르': 42, '에티델': 43, '카엘릭': 44, '클레릭': 45,
    '헤르만': 46, '히룬': 47, '플로렌': 61, '하르페': 64,
}
MYTHIC_ROOTS = {
    'sea-axe': (50, '바다의도끼', '바다의도끼_1_LM'),
    'beryndia-sword': (51, '베르디아의검', '베르디아좌클릭1'),
    'bellamos': (52, '벨라모스', '어둠의지팡이좌클릭'),
    'furious-dokkaebi': (53, '분노의도깨비', '분노의도깨비_1_LM'),
    'solafides': (54, '솔라피데스', '솔라피데스좌클릭1'),
    'silvanus': (55, '실바누스', '우주의검_1_LM'),
    'abyss-spear': (56, '심해의창', '심해의창_1_LM'),
    'eigengarde': (57, '쌍두룡창', '쌍두룡창좌클릭1'),
    'origin': (67, '오리온', '최초의수호자_1_레전드멀티'),
}
AWAKENED_ROOTS = {
    'aquaris': ('-아쿠아리스', '아쿠아리스_우클_각'),
    'ercanis': ('-에르카니스완성', '에르카니스우클릭_m_각'),
    'hongryeon': ('-홍련의 날개깃', '홍련의날개깃우클릭_각'),
    'reventar': ('-레벤타르', '레벤타르_우클_각'),
    'lorvan': ('-로르반완성', '로르반_우클_각'),
    'mystelia': ('-미스텔리아', '미스텔리아_우클_각'),
    'valgarion': ('-발가리온완성', '황룡_메인_각'),
    'bloody-howler': ('-블러디하울러', '블러디하울러멀티_각'),
    'solkaris': ('-솔카리스', '솔카리스더미연계'),
    'sylpherian': ('실페리안', '실페리안_우클각'),
    'ardelon': ('-아르델론', '아르델론멀티_각'),
    'libellus': ('-리벨루스', '리벨루스멀티_각'),
}
RIFT_ROOTS = {
    'steelline': '나태', 'pisura': '증오', 'marevidia': '질투', 'primalukis': '오만',
}
BOSS_ROOTS = {
    'greymore': ('spells-그레이모어', {'r': '그레이모어_0_RM', 'sr': '그레이모어SR'}),
    'frozen-dragon': ('spells-얼어붙은드래곤', {'r': '얼어붙은드래곤RM', 'sr': '얼어붙은드래곤끌기'}),
    'beryndia-oath': ('spells-무적', {'r': '무적스킬우클릭'}),
    'ignir': ('spells-월드-이그니르', {'r': '이그니르_0_RM', 'sr': '파이어끌기'}),
}
SOUND_NAME = re.compile(r'^[a-z0-9_.:-]+$', re.I)
BUKKIT_SOUND_NAMES = {'block_enchantment_table_use': 'block.enchantment_table.use'}
SPELL_HEADER = re.compile(r'^([^\s#][^:\n]*?):[ \t]*(?:#[^\n]*)?$', re.M)


def archive_files(file, extension):
    with ZipFile(file) as archive:
        return {
            PurePosixPath(member).stem: archive.read(member).decode('utf-8-sig', errors='replace')
            for member in archive.namelist()
            if member.endswith(extension)
        }


def spell_files(archive, overrides):
    sources = archive_files(archive, '.yml')
    if overrides is not None:
        for path in sorted(overrides.iterdir()):
            if path.is_file() and path.suffix in ('.yml', '.yaml'):
                # Put the override last for helper references shared with another source file.
                sources.pop(path.stem, None)
                sources[path.stem] = path.read_text(encoding='utf-8-sig')
    return {name: spell_blocks(text) for name, text in sources.items()}


def bindings(script):
    result = defaultdict(dict)
    for slot, control, name in re.findall(
        r'\{cooldowns\.skills::변수이름(\d+)::(우|쉬좌|쉬우|쉬쉬)\}\s*=\s*"([^"]+)"', script,
    ):
        result[int(slot)][EDITION_CONTROLS[control]] = name
    return result


def sound_commands(script):
    result = {}
    for command, body in re.findall(r'^command /([^\s:]+):([^\n]*(?:\n[ \t]+[^\n]*)*)', script, re.M):
        sound = re.search(r'play sound "([a-z0-9_.]+)" with volume (\d+(?:\.\d+)?) and pitch (\d+(?:\.\d+)?)', body, re.I)
        if sound:
            name, volume, pitch = sound.groups()
            name = BUKKIT_SOUND_NAMES.get(name.lower(), name.lower())
            result[command] = dict(sound=name, pitch=float(pitch), volume=float(volume))
    return result


def spell_blocks(text):
    text = text.replace('\r\n', '\n')
    headers = list(SPELL_HEADER.finditer(text))
    return {
        header[1]: text[header.end():headers[index + 1].start() if index + 1 < len(headers) else len(text)]
        for index, header in enumerate(headers)
    }


@lru_cache(maxsize=None)
def definition(block):
    try:
        value = yaml.safe_load(block)
    except yaml.YAMLError:
        # Some unused particle fields are malformed. Parse complete sibling fields independently.
        headers = list(re.finditer(r'^([ \t]+)[\w-]+:', block, re.M))
        if not headers:
            return {}
        indentation = min(len(header[1]) for header in headers)
        headers = [header for header in headers if len(header[1]) == indentation]
        value = {}
        for index, header in enumerate(headers):
            end = headers[index + 1].start() if index + 1 < len(headers) else len(block)
            try:
                field = yaml.safe_load(block[header.start():end])
            except yaml.YAMLError:
                continue
            if isinstance(field, dict):
                value.update(field)
    return value if isinstance(value, dict) else {}


def spell_type(data):
    return str(data.get('spell-class', '')).rsplit('.', 1)[-1]


def numeric(value, default=0):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else default


def milliseconds(ticks):
    return round(min(MAX_DELAY_MS, max(0, numeric(ticks) * TICK_MS)))


class SoundTrace:
    def __init__(self, local, all_spells, commands, control, move):
        self.local = local
        self.all_spells = all_spells
        self.commands = commands
        self.control = control
        self.cues = set()
        self.has_arrival = any(hit.get('landing') for hit in move['hits'])
        self.has_avatar_landing = bool(move.get('onLandingHits') or move.get('groundImpact'))
        self.has_recall = bool(move.get('recall'))
        self.listeners = defaultdict(list)
        self.buff_ticks = defaultdict(list)
        for name, block in local.items():
            if '.PassiveSpell' not in block:
                continue
            data = definition(block)
            for trigger in data.get('triggers') or []:
                if not isinstance(trigger, str):
                    continue
                if trigger.startswith('spellcast '):
                    self.listeners[trigger.removeprefix('spellcast ')].append(name)
                elif interval := re.fullmatch(r'ticks (\d+)', trigger):
                    modifiers = data.get('modifiers') or []
                    ground_only = 'onblock 0 denied' in modifiers
                    for modifier in modifiers:
                        if isinstance(modifier, str) and (guard := re.fullmatch(r'buffactive (\S+) required', modifier)):
                            self.buff_ticks[guard[1]].append((milliseconds(int(interval[1])), name, modifier, ground_only))

    def read(self, name):
        return definition(self.local.get(name) or self.all_spells.get(name) or '')

    def collect(self, effect, phase, time):
        sound = effect.get('sound')
        if not isinstance(sound, str) or not SOUND_NAME.fullmatch(sound.strip()):
            return
        delay = time + milliseconds(effect.get('delay'))
        if delay > MAX_DELAY_MS:
            return
        volume = max(0, numeric(effect.get('volume'), 1))
        pitch = max(0, numeric(effect.get('pitch'), 1))
        self.cues.add((phase, delay, sound.strip().lower(), pitch, volume))

    def projectile_followups(self, data, time, phase, path, known):
        default = data.get('spell')
        entity = data.get('spell-on-hit-entity') or default
        ground = data.get('spell-on-hit-ground') or default
        air = data.get('spell-on-hit-air') or default
        effects = data.get('effects') or {}
        target_sounds = [effect for effect in effects.values()
                         if isinstance(effect, dict) and effect.get('effect') == 'sound' and effect.get('position') == 'target'
                        ] if isinstance(effects, dict) else []
        if self.has_arrival and entity == ground == air and data.get('hit-air-at-end') and data.get('hit-ground', True):
            for effect in target_sounds:
                self.collect(effect, 'landing', 0)
            self.walk(entity, 0, 'landing', path, known)
            return

        step = milliseconds(data.get('tick-interval', 2))
        speed = abs(numeric(data.get('projectile-velocity')))
        reach = numeric(data.get('max-distance'), 15)
        duration = round(numeric(data.get('max-duration')) * 1000)
        flight = None
        if step > 0 and reach == 0:
            flight = 0
        elif step > 0 and speed > 0 and not numeric(data.get('projectile-gravity')):
            flight = max(0, math.ceil(reach * 1000 / (speed * step)) - 1) * step

        # A projectile with explicitly disabled entity collisions plays its location spell by distance.
        no_entities = data.get('hit-players') is False and data.get('hit-non-players') is False
        if data.get('hit-air-at-end') and (reach == 0 or no_entities) and flight is not None:
            if not duration or flight <= duration:
                for effect in target_sounds:
                    self.collect(effect, phase, time + flight)
                self.walk(air, time + flight, phase, path, known)
        if not no_entities and reach > 0 and numeric(data.get('hit-radius'), 1.5) > 0:
            for effect in target_sounds:
                self.collect(effect, 'impact', 0)
            self.walk(entity, 0, 'impact', path, known)
        if data.get('hit-air-during') and step > 0:
            ticks_per_spell = int(max(1, numeric(data.get('spell-interval'), 20)))
            interval = ticks_per_spell * step
            end = min(value for value in (flight, duration or None, MAX_DELAY_MS) if value is not None)
            for offset in range(interval - step, min(end + 1, interval * 32), interval):
                self.walk(data.get('spell-on-tick') or default, time + offset, phase, path, known)

    def walk(self, entry, time=0, phase='cast', path=(), known=()):
        if not isinstance(entry, str) or len(path) >= 24 or time > MAX_DELAY_MS:
            return
        parts = re.fullmatch(r'([^\s(]+)(?:\(([^()]*)\))?', entry.strip())
        if not parts or parts[1] in path:
            return
        name, modifiers = parts.groups()
        if modifiers and (delay := re.search(r'(?:^|,)\s*delay=(\d+)', modifiers)):
            time += milliseconds(int(delay[1]))
        data = self.read(name)
        if not data or time > MAX_DELAY_MS:
            return
        path = (*path, name)
        kind = spell_type(data)
        if any(isinstance(rule, str) and rule.startswith('variableequals ')
               for rule in data.get('entity-target-modifiers') or []):
            # Stack-specific effects are mutually exclusive and practice uses a shared cue per skill.
            return
        for modifier in data.get('modifiers') or []:
            if not isinstance(modifier, str):
                continue
            if modifier == 'sneaking denied' and self.control in ('sl', 'sr'):
                return
            if modifier == 'sneaking required' and self.control in ('l', 'r'):
                return
            if modifier.startswith('sneaking castinstead ') and self.control in ('sl', 'sr'):
                self.walk(modifier.split(maxsplit=2)[2], time, phase, path, known)
                return
            if modifier.endswith(' required') and modifier.split()[0] in ('variableequals', 'buffactive'):
                if modifier not in known:
                    return

        effects = data.get('effects') or {}
        if isinstance(effects, dict):
            for effect in effects.values():
                if not isinstance(effect, dict) or effect.get('effect') != 'sound':
                    continue
                position = str(effect.get('position', 'caster')).lower()
                if position == 'target':
                    if kind != 'ParticleProjectileSpell' and data.get('targeted') is not False:
                        self.collect(effect, 'impact' if phase == 'cast' else phase, time)
                elif position == 'buff' and str(data.get('spell-class', '')).startswith('.buff.'):
                    interval = milliseconds(effect.get('effect-interval', 20))
                    duration = min(MAX_DELAY_MS, round(numeric(data.get('duration')) * 1000))
                    if interval > 0:
                        for offset in range(0, max(1, duration), interval):
                            self.collect(effect, phase, time + offset)
                elif position == 'delayed' and kind == 'ParticleProjectileSpell':
                    if self.has_arrival:
                        self.collect(effect, 'landing', 0)
                elif position == 'special' and kind == 'ParticleProjectileSpell':
                    # Subsequent flight iterations end on contact. The first runs with zero scheduler delay.
                    if numeric(data.get('special-effect-interval')) > 0:
                        self.collect(effect, phase, time)
                else:
                    self.collect(effect, phase, time)
        if kind == 'SoundSpell':
            self.collect(data, phase, time)
        if kind == 'ExternalCommandSpell':
            for command in data.get('command-to-execute') or []:
                if isinstance(command, str) and command in self.commands:
                    self.collect(self.commands[command], phase, time)
                elif isinstance(command, str) and (cast := re.fullmatch(r'/?c (\S+)', command)):
                    self.walk(cast[1], time, phase, path, known)

        child_time = time
        children = data.get('spells')
        if isinstance(children, list) and kind in ('MultiSpell', 'TargetedMultiSpell', 'AreaEffectSpell', 'PassiveSpell'):
            for child in children:
                if isinstance(child, str) and (delay := re.fullmatch(r'DELAY\s+(\d+)', child.strip())):
                    child_time += milliseconds(int(delay[1]))
                else:
                    self.walk(child, child_time, phase, path, known)
                    if self.has_recall and isinstance(child, str) and spell_type(self.read(child)) == 'RecallSpell':
                        phase, child_time = 'recall', 0

        if kind in ('ParticleProjectileSpell', 'ProjectileSpell', 'MissileSpell'):
            self.projectile_followups(data, time, phase, path, known)
        elif kind in ('LandingSpell', 'LandSpell'):
            self.walk(data.get('spell-on-land') or data.get('spell'), 0, 'landing', path, known)
        elif kind == 'PulserSpell':
            interval = milliseconds(data.get('interval', 30))
            pulses = min(32, int(max(0, numeric(data.get('total-pulses'), 5))))
            if interval > 0:
                for pulse in range(pulses):
                    for child in children or []:
                        self.walk(child, time + interval * pulse, phase, path, known)
                self.walk(data.get('spell-on-break'), time + interval * pulses, phase, path, known)

        if str(data.get('spell-class', '')).startswith('.buff.'):
            duration = round(max(0, numeric(data.get('duration'))) * 1000)
            for interval, listener, guard, ground_only in self.buff_ticks[name]:
                if ground_only:
                    if self.has_avatar_landing:
                        self.walk(listener, 0, 'landing', path, (*known, guard))
                elif interval > 0:
                    for offset in range(interval, min(MAX_DELAY_MS, duration), interval):
                        self.walk(listener, time + offset, phase, path, (*known, guard))

        # A left-click DummySpell increments combo state before its spellcast listener.
        combo_first = {
            f"variableequals {operation.split()[0]}:1 required"
            for operation in data.get('variable-mods-cast') or []
            if isinstance(operation, str) and re.fullmatch(r'\S+ \+1', operation)
        } if self.control == 'l' and not path[:-1] else set()
        if combo_first:
            for variable, settings in self.read('variables').items():
                if isinstance(settings, dict) and 'default' in settings:
                    initial = settings['default']
                    if not any(condition.startswith(f'variableequals {variable}:') for condition in combo_first):
                        combo_first.add(f'variableequals {variable}:{initial} required')
        for listener in self.listeners[name]:
            self.walk(listener, time, phase, path, (*known, *combo_first))

    def export(self):
        ordered = sorted(self.cues, key=lambda cue: (cue[1], cue[0], cue[2:]))
        return [dict(phase=phase, delay=delay, sound=sound, pitch=pitch, volume=volume)
                for phase, delay, sound, pitch, volume in ordered[:MAX_CUES]]


def skill_roots(catalog, item, slots, files):
    if catalog == 'classes':
        return 'spells-W' + item, {**slots[CLASS_SLOTS[item]], 'l': f'{item}_4_LM'}
    if catalog == 'weapons':
        slot, file, left = MYTHIC_ROOTS[item]
        return 'spells-최종-' + file, {**slots[slot], 'l': left}
    if catalog == 'relics':
        suffix, right = AWAKENED_ROOTS[item]
        file = next(name for name in files if name.startswith('spell') and name.endswith('고대유물' + suffix))
        return file, {'r': right, 'sr': right}
    if catalog == 'bosses':
        return BOSS_ROOTS[item]
    prefix = RIFT_ROOTS[item]
    return 'spell-균열-' + prefix, {
        'r': '오만균열_rc_각' if prefix == '오만' else f'{prefix}균열_우클_각',
        'sl': f'{prefix}균열쉬좌_각',
        'sr': '오만균열쉬우' if prefix == '오만' else f'{prefix}균열_쉬프트우클',
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('magicspells', type=Path)
    parser.add_argument('skript', type=Path)
    parser.add_argument('--overrides', type=Path, help='Directory of newer YAML files that supersede ZIP members by filename')
    parser.add_argument('--catalog', type=Path, default=PUBLIC / 'arena-spells.json')
    parser.add_argument('--output', type=Path, default=PUBLIC / 'arena-sounds.json')
    options = parser.parse_args()
    if options.overrides is not None and not options.overrides.is_dir():
        parser.error('--overrides must point to a directory of MagicSpells YAML files')
    files = spell_files(options.magicspells, options.overrides)
    all_spells = {name: block for file in files.values() for name, block in file.items()}
    scripts = archive_files(options.skript, '.sk')
    slots = bindings(scripts['쿨타임'])
    commands = sound_commands(scripts.get('사운드', ''))
    catalog = json.loads(options.catalog.read_text(encoding='utf-8'))
    result = {}
    capped = []
    for key, controls in catalog.items():
        group, item = key.split(':', 1)
        file, roots = skill_roots(group, item, slots, files)
        result[key] = {}
        for control, move in controls.items():
            tracer = SoundTrace(files[file], all_spells, commands, control, move)
            tracer.walk(roots.get(control))
            if len(tracer.cues) > MAX_CUES:
                capped.append((key, control, len(tracer.cues)))
            result[key][control] = tracer.export()
    options.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    all_controls = [cues for item in result.values() for cues in item.values()]
    print(f'{sum(map(len, all_controls))} cues for {sum(map(bool, all_controls))}/{len(all_controls)} inputs across {len(result)} items')
    if capped:
        print(f'Capped {len(capped)} long or concurrent timelines to {MAX_CUES} cues:', capped)


if __name__ == '__main__':
    main()
