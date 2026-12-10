#!/usr/bin/env python3
"""Attach source particle timelines to practice-arena spells that lack them."""

import argparse
import ast
from collections import Counter, defaultdict
from functools import lru_cache
import hashlib
from io import BytesIO
import json
import math
import operator
from pathlib import Path
import random
import re
import runpy
from zipfile import ZipFile

from PIL import Image


spell_source = runpy.run_path(str(Path(__file__).with_name('import-arena-sounds.py')))
definition = spell_source['definition']
spell_type = spell_source['spell_type']
number = spell_source['numeric']
ticks = spell_source['milliseconds']
MAX_TIME = 16000
PARTICLES = {
    'reddust': ('#de3129', .13), 'redstone': ('#de3129', .13),
    'spell': ('#cfd0ec', .10), 'spell_instant': ('#edf6ff', .12), 'instantspell': ('#edf6ff', .12),
    'cloud': ('#e6e9ed', -.34), 'smoke_normal': ('#454751', -.28), 'smoke_large': ('#42444c', -.54),
    'explosion_normal': ('#d1d2d6', -.35), 'explosion_large': ('#f1eeee', -.65),
    'enchantment_table': ('#e4b9f1', .12), 'end_rod': ('#fff9e6', .105),
    'flame': ('#ff9434', .118), 'lava': ('#ff7619', .15), 'drip_lava': ('#f67e27', .105),
    'water_splash': ('#80c9ff', .12), 'water_drop': ('#9ed2ff', .105), 'crit': ('#f4db8d', .105),
    'crit_magic': ('#aec9ff', .11), 'spell_witch': ('#a351d5', .13), 'totem': ('#c4d754', .13),
    'heart': ('#f2638a', .13), 'villager_happy': ('#9add43', .13), 'town_aura': ('#919197', .1),
    'block_crack': ('#8e8478', .15), 'block_dust': ('#aca399', .15), 'item_crack': ('#c0ac97', .14),
    'footstep': ('#b6a896', .1), 'portal': ('#a35ee0', .135), 'dragon_breath': ('#a448cc', -.21),
}
MATERIAL_COLORS = {
    'bedrock': '#403d43', 'coal_block': '#1d1c20', 'stone': '#919194', 'obsidian': '#1e1729',
    'dirt': '#956645', 'grass': '#6d8b4b', 'gold_block': '#f5c542', 'iron_block': '#d2d2d2',
    'redstone_block': '#a32723', 'emerald_block': '#36c062', 'diamond_block': '#60d8e8',
    'packed_ice': '#9bc9f1', 'ice': '#acd6ff', 'snow_block': '#e6f0fb', 'glowstone': '#e8bb64',
    'quartz_block': '#e7e0d6', 'lapis_block': '#254c92', 'nether_brick': '#55252f',
}
DYE_COLORS = '#efefef #df7420 #b13bad #42a3cb #e9c327 #7ab42f #e891b4 #4f5057 #8b8b84 #1a8c91 #8139ab #363bab #724926 #536a22 #a52a28 #1b1b21'.split()
MATH = {'sin': math.sin, 'cos': math.cos, 'tan': math.tan, 'sqrt': math.sqrt, 'abs': abs,
        'floor': math.floor, 'ceil': math.ceil, 'asin': math.asin, 'acos': math.acos,
        'atan': math.atan, 'atan2': math.atan2, 'min': min, 'max': max}
OPERATIONS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv,
              ast.Pow: operator.pow, ast.Mod: operator.mod, ast.USub: operator.neg, ast.UAdd: operator.pos}
ENTRY = re.compile(r'([^\s(]+)(?:\(([^()]*)\))?')


@lru_cache(maxsize=4096)
def equation(value):
    text = re.sub(r'\s+', '', str(value or 0)).lower().replace('^', '**')
    words = re.findall(r'(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-z_]\w*|\*\*|.', text)
    tokens = []
    for word in words:
        implicit_product = re.fullmatch(r'(t2|t|u|pi|e)([a-z]+)',word)
        if implicit_product and implicit_product[2] in MATH:
            tokens.extend(implicit_product.groups())
        else:
            tokens.append(word)
    expression = []
    previous = ''
    for token in tokens:
        if token == 't2':
            token = 'u'
        left_value = previous == ')' or previous[:1].isalnum() or previous.startswith('.')
        right_value = token == '(' or token[:1].isalnum() or token.startswith('.')
        function_call = token == '(' and (previous in MATH or previous == 'rand')
        if left_value and right_value and not function_call:
            expression.append('*')
        expression.append(token)
        previous = token
    return ast.parse(''.join(expression), mode='eval').body


def evaluate(node, t, u, rng):
    if isinstance(node, ast.Constant) and type(node.value) in (int, float):
        return node.value
    if isinstance(node, ast.Name):
        return {'t': t, 'u': u, 'pi': math.pi, 'e': math.e}[node.id]
    if isinstance(node, ast.BinOp):
        left = evaluate(node.left, t, u, rng)
        right = evaluate(node.right, t, u, rng)
        if isinstance(node.op, ast.Pow) and abs(right) > 12:
            raise ValueError('unsupported exponent')
        return OPERATIONS[type(node.op)](left, right)
    if isinstance(node, ast.UnaryOp):
        return OPERATIONS[type(node.op)](evaluate(node.operand, t, u, rng))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
        fn = rng.uniform if node.func.id == 'rand' else MATH[node.func.id]
        return fn(*(evaluate(value, t, u, rng) for value in node.args))
    raise ValueError('unsupported particle equation')


def particle_style(options):
    name = str(options.get('particle', options.get('particle-name', 'redstone'))).lower()
    aliases = {'smokelarge': 'smoke_large', 'smokenormal': 'smoke_normal', 'largeexplode': 'explosion_large',
               'explode': 'explosion_normal', 'endrod': 'end_rod', 'blockdust': 'block_dust',
               'blockcrack': 'block_crack', 'mobspell': 'spell', 'mob_spell': 'spell'}
    name = aliases.get(name, name)
    color, size = PARTICLES.get(name, ('#e1e5eb', .12))
    material = str(options.get('material', '')).lower()
    material_data = int(number(options.get('material_data', options.get('data'))))
    if name.startswith('block_') or name == 'item_crack':
        color = DYE_COLORS[material_data % 16] if material in ('concrete','wool','stained_clay') else MATERIAL_COLORS.get(material, color)
    elif name in ('redstone', 'reddust', 'spell'):
        tint = str(options.get('color', '')).lstrip('#')
        if re.fullmatch(r'(?i)[a-f\d]{1,6}', tint):
            color = '#' + tint.zfill(6)
    return name, color, size


def compact(value):
    return f'{round(value, 2):g}' if abs(value) >= .005 else '0'


def xyz_option(value):
    if value is None:
        return [0.,0.,0.]
    return [float(n) for n in str(value).split(',')]


def rotate(point, angles):
    x, y, z = point
    a, b, c = angles
    y,z = y*math.cos(a)-z*math.sin(a), y*math.sin(a)+z*math.cos(a)
    x,z = z*math.sin(b)+x*math.cos(b), z*math.cos(b)-x*math.sin(b)
    x,y = x*math.cos(c)-y*math.sin(c), x*math.sin(c)+y*math.cos(c)
    return x,y,z


SHAPE_DEFAULTS = {
    'equation': ('redstone',1,8,20,1), 'circle': ('villager_happy',2,50,20,.4),
    'sphere': ('spell',1,500,50,.6), 'shield': ('flame',1,500,50,3),
    'helix': ('flame',10,8,80,10), 'star': ('flame',4,50,50,1),
    'vortex': ('flame',1,200,12,2), 'line': ('flame',1,8,100,0),
    'donut': ('flame',1,8,36,2),
}


class ParticleCompiler:
    def __init__(self, archive):
        self.archive = archive
        self.members = {name.lower():name for name in archive.namelist()}
        self.unsupported = Counter()

    @lru_cache(maxsize=512)
    def geometry(self, encoded):
        settings = json.loads(encoded)
        kind = str(settings.get('class','')).removesuffix('Effect').lower()
        radius_equation = None
        if kind == 'modified':
            nested = settings.get('effect') or {}
            parameters = settings.get('parameters') or {}
            if str(nested.get('class', '')).lower() != 'sphereeffect' or set(parameters) != {'radius'}:
                self.unsupported[kind] += 1
                return None
            radius_equation = equation(parameters['radius'])
            settings={**nested, 'duration':settings.get('duration',5000), 'period':settings.get('period',1)}
            kind='sphere'
        if kind == 'coloredimage':
            return self.image(settings)
        if kind not in SHAPE_DEFAULTS or kind=='line' and not number(settings.get('length')):
            self.unsupported[kind or 'unlabelled effect'] += 1
            return None
        default_particle, default_period, iterations, default_count, default_radius = SHAPE_DEFAULTS[kind]
        _, color, size = particle_style({'particle':default_particle,**settings})
        period = max(1, int(number(settings.get('period'),default_period)))
        duration = int(number(settings.get('duration'),number(settings.get('iterations'),iterations)*period*50))
        duration = max(50, min(MAX_TIME, duration))
        frames = (duration + period*50 - 1)//(period*50)
        major = min(256,max(1,int(number(settings.get('particles'),default_count))))
        minor = min(128,max(1,int(number(settings.get('particles2'),1))))
        strands = max(1,int(number(settings.get('strands'),8)))
        spikes = max(1,int(number(settings.get('spikesHalf'),3)))
        circles = max(1,int(number(settings.get('circles'),3 if kind=='vortex' else 36)))
        helixes = max(1,int(number(settings.get('helixes'),4)))
        tube_points = max(1,int(number(settings.get('particlesCircle'),10)))
        point_count = {'helix':major*strands, 'star':major*spikes*4, 'vortex':circles*helixes,
                       'donut':circles*tube_points}.get(kind,major*minor)
        if kind=='circle' and not settings.get('wholeCircle'):
            point_count=1
        per_frame = min(point_count, 16, max(4,220//frames))
        parts = [equation(settings.get(axis+'Equation',0)) for axis in 'xyz'] if kind == 'equation' else []
        subparts = [equation(settings.get(axis+'2Equation',0)) for axis in 'xyz'] if minor > 1 and parts else []
        orientation = kind=='vortex' or (kind=='equation' and settings.get('orient') is not False)
        rng = random.Random(int.from_bytes(hashlib.sha256(encoded.encode()).digest()[:8]))
        points = []
        radius = number(settings.get('radius'), default_radius)
        grow = number(settings.get('radiusIncrease'))
        max_steps = int(number(settings.get('maxSteps')))
        dx, dy, dz = xyz_option(settings.get('relativeOffset'))
        for frame in range(frames):
            for sample in range(per_frame):
                index = sample * point_count // per_frame
                step, mini = divmod(index, minor)
                t = frame * major + step
                if max_steps > 0 and settings.get('cycle', True):
                    t %= max_steps + 1
                if subparts and settings.get('cycleMiniStep', True) is False:
                    mini += minor*t
                if parts:
                    pos = [evaluate(expr,t,mini,rng) for expr in parts]
                    if subparts:
                        pos = [value + evaluate(expr,t,mini,rng) for value,expr in zip(pos,subparts)]
                    x,y,z = pos
                    x,y,z = (x+dz,y+dy,-z+dx) if orientation else (z+dz,y+dy,x+dx)
                else:
                    if kind in ('sphere','shield'):
                        plane_y = rng.uniform(-1,1)
                        angle = rng.random()*math.tau
                        r = (evaluate(radius_equation,frame,0,rng) if radius_equation else radius + grow*(frame+1))
                        horizontal = math.sqrt(1-plane_y**2)*r
                        x,y,z = horizontal*math.cos(angle), plane_y*r, horizontal*math.sin(angle)
                        if kind=='shield' and not settings.get('sphere'):
                            y=abs(y)
                        y+=number(settings.get('yOffset'))
                    elif kind=='circle':
                        at = frame*point_count+index
                        angle = math.tau*at/major
                        origin=(math.cos(angle)*radius,0,math.sin(angle)*radius)
                        origin=rotate(origin,[number(settings.get(f'{axis}Rotation')) for axis in 'xyz'])
                        if settings.get('enableRotation') is not False:
                            origin=rotate(origin,[at*number(settings.get(f'angularVelocity{axis}'),math.pi/default)
                                                  for axis,default in zip('XYZ',(200,170,155))])
                        x,y,z=(value-number(settings.get(f'{axis}Subtract')) for value,axis in zip(origin,'xyz'))
                    elif kind=='helix':
                        strand,offset=divmod(index,major)
                        ratio=offset/major
                        angle=math.tau*(number(settings.get('curve'),10)*ratio+strand)/strands+number(settings.get('rotation'),math.pi/4)
                        x,y,z=math.cos(angle)*ratio*radius,0,math.sin(angle)*ratio*radius
                    elif kind=='star':
                        spike,point=divmod(index//2,major)
                        height=number(settings.get('spikeHeight'),3.5)
                        inner=number(settings.get('innerRadius'),.5)
                        length=rng.uniform(0,height)
                        radial=3*inner/1.73205*(height-length)/max(.01,height)
                        angle=math.tau*point/major
                        origin=rotate((radial*math.cos(angle),inner+length,radial*math.sin(angle)),(math.pi*spike/spikes,0,0))
                        x,y,z=rotate(origin,(math.pi,math.pi/2,0)) if index%2 else origin
                    elif kind=='vortex':
                        ring,arm=divmod(index,helixes)
                        at=frame*circles+ring
                        angle=at*number(settings.get('radials'),math.pi/16)+math.tau*arm/helixes
                        x,y,z=rotate((math.cos(angle)*radius,at*number(settings.get('grow'),.05),
                                      math.sin(angle)*radius),(math.pi/2,0,0))
                    elif kind=='line':
                        x,y,z=0,0,number(settings.get('length'))*index/major
                    else:
                        ring,tube=divmod(index,tube_points)
                        theta,phi=math.tau*ring/circles,math.tau*tube/tube_points
                        width=number(settings.get('radiusTube'),.5)
                        r=number(settings.get('radiusDonut'),2)+width*math.cos(phi)
                        x,y,z=rotate((r*math.cos(theta),r*math.sin(theta),width*math.sin(phi)),
                                     [number(settings.get(f'{axis}Rotation')) for axis in 'xyz'])
                    x,y,z=z+dz,y+dy,x+dx
                if any(not math.isfinite(value) or abs(value)>80 for value in (x,y,z)):
                    x,y,z = 0,-80,0
                points.extend((x,y,z))
        curve = {'points':','.join(map(compact,points)), 'color':color, 'size':size, 'period':period,
                 'perTick':per_frame, 'emitDuration':duration}
        if not orientation:
            curve['fixed'] = True
        elif settings.get('orientPitch', kind in ('equation','vortex')):
            curve['orientPitch'] = True
        if angle := number(settings.get('yaw_offset')):
            curve['yawOffset'] = -angle
        if speed := number(settings.get('speed')):
            curve['speed'] = speed
        return {'pattern':'source-equation','curves':[curve],'duration':duration+160}

    def image(self, settings):
        path = str(settings.get('fileName','')).replace('\\','/')
        local_path = re.sub(r'^plugins/MagicSpells/', '', path, flags=re.I).lower()
        if local_path not in self.members:
            self.unsupported[f'image:{Path(path).name}'] += 1
            return None
        image = Image.open(BytesIO(self.archive.read(self.members[local_path]))).convert('RGBA')
        xs = max(1,int(number(settings.get('stepX'),10)))
        ys = max(1,int(number(settings.get('stepY'),10)))
        scale = number(settings.get('size'),.025)
        while math.ceil(image.width/xs)*math.ceil(image.height/ys)>1200:
            xs *= 2
            ys *= 2
        x_offset,y_offset,z_offset = xyz_option(settings.get('relativeOffset'))
        pixels = []
        for y in range(0,image.height,ys):
            for x in range(0,image.width,xs):
                red,green,blue,alpha = image.getpixel((x,y))
                if alpha or settings.get('transparency') is not True:
                    pixels.extend((round((image.width/2-x)*scale+x_offset,2),
                                   round((image.height/2-y)*scale+y_offset,2),f'#{red:02x}{green:02x}{blue:02x}'))
        sheet={'pixels':pixels,'size':min(.4,max(.075,scale*max(xs,ys)))}
        if z_offset:
            sheet['forward']=z_offset
        if settings.get('rotation'):
            sheet['rotation']=[math.radians(angle) for angle in xyz_option(settings['rotation'])]
        if settings.get('orient') is False:
            sheet['fixed']=True
        if settings.get('enableRotation') is not False and settings.get('iterations')!=1:
            plane=str(settings.get('plane','XYZ')).upper()
            sheet['angularVelocity']=[number(settings.get(f'angularVelocity{axis}'),math.pi/default) if axis in plane else 0
                                      for axis,default in zip('XYZ',(200,170,155))]
            sheet['period']=max(1,number(settings.get('period'),2))
        return {'image':sheet,
                'duration':max(150,min(1000,int(number(settings.get('duration'),320))))}

    def effect(self, effect):
        kind = str(effect.get('effect','')).lower()
        if kind.startswith('effectlib') and isinstance(effect.get('effectlib'),dict):
            try:
                compiled = self.geometry(json.dumps(effect['effectlib'],ensure_ascii=False,sort_keys=True))
            except (ArithmeticError,ValueError,TypeError,KeyError,SyntaxError) as error:
                self.unsupported[str(effect['effectlib'].get('class','EffectLib'))+':'+type(error).__name__] += 1
                return None
            return {**compiled,'source':'effectlib'} if compiled else None
        if kind in ('particles','particle'):
            name,color,size = particle_style(effect)
            if name in ('take','none','') or number(effect.get('count'),1) <= 0:
                return None
            particle = {'name':name,'color':color,'count':min(80,number(effect.get('count'),1)),
                        'horizontal':number(effect.get('horiz-spread'),.05), 'vertical':number(effect.get('vert-spread'),.05),
                        'speed':number(effect.get('speed')),'size':size}
            return {'duration':240,'vanillaParticle':particle,'source':'magicspells'}
        return None


def authored(emitter):
    return isinstance(emitter,dict) and not emitter.get('source') and (emitter.get('curves') or emitter.get('image') or emitter.get('pattern') or emitter.get('vanillaParticle'))


class Trace:
    def __init__(self, local, all_spells, compiler, control):
        self.local = local
        self.all_spells = all_spells
        self.compiler = compiler
        self.control = control
        self.timelines = {'cast': defaultdict(list), 'landing': defaultdict(list)}
        self.targets = defaultdict(list)
        self.carriers = []
        self.missing = set()
        self.listeners=defaultdict(list)
        self.landing_listeners=defaultdict(list)
        self.walks=0
        for name,block in local.items():
            if '.PassiveSpell' in block:
                passive=definition(block)
                for trigger in passive.get('triggers') or []:
                    if isinstance(trigger,str) and trigger.startswith('spellcast '):
                        self.listeners[trigger.removeprefix('spellcast ')].append(name)
                    elif isinstance(trigger,str) and trigger.startswith('ticks '):
                        guards=passive.get('modifiers') or []
                        if 'onblock 0 denied' in guards:
                            for guard in guards:
                                if isinstance(guard,str) and re.fullmatch(r'buffactive (\S+) required',guard):
                                    self.landing_listeners[guard.split()[1]].append((name,guard))

    def read(self, name):
        return definition(self.local.get(name) or self.all_spells.get(name) or '')

    def walk(self, entry, time=0, path=(), known=(), stage=1, phase='cast'):
        if not isinstance(entry,str) or time>MAX_TIME or len(path)>22 or self.walks>=800:
            return
        parts=ENTRY.fullmatch(entry.strip())
        if not parts or parts[1] in path:
            return
        name,args=parts.groups()
        data=self.read(name)
        if not data:
            self.missing.add(name)
            return
        self.walks+=1
        if args and (delay:=re.search(r'(?:^|,)\s*delay=(\d+)',args)):
            time+=ticks(int(delay[1]))
        kind=spell_type(data)
        filters=data.get('modifiers') or []
        for rule in filters:
            if not isinstance(rule,str):
                continue
            if rule == 'sneaking denied' and self.control in ('sl','sr') or rule == 'sneaking required' and self.control in ('l','r'):
                return
            if rule.startswith('sneaking castinstead ') and self.control in ('sl','sr'):
                self.walk(rule.split(maxsplit=2)[2],time,(*path,name),known,stage,phase)
                return
            if rule.endswith(' required') and rule.split()[0] in ('variableequals','buffactive') and rule not in known:
                return
        effects=data.get('effects')
        projectile=kind in ('ParticleProjectileSpell','ProjectileSpell','MissileSpell')
        stationary=projectile and (not number(data.get('max-distance'),15) or not number(data.get('projectile-velocity')))
        can_anchor_special=kind in ('MultiSpell','DummySpell','PulserSpell') or (kind in ('AreaEffectSpell','TargetedMultiSpell') and data.get('point-blank',True))
        flight=[]
        target=[]
        def walk_child(child, delay=0):
            self.walk(child,delay,(*path,name),known,stage,phase)
        if isinstance(effects,dict):
            for effect in effects.values():
                if not isinstance(effect,dict):
                    continue
                position=str(effect.get('position','caster')).lower()
                if position not in ('caster','start','special','target','buff'):
                    continue
                if position=='special' and not (projectile or can_anchor_special):
                    continue
                base=self.compiler.effect(effect)
                if not base:
                    continue
                particle={**base,'delay':ticks(effect.get('delay')), 'liveAim':True}
                if position=='target':
                    particle.update(center='target')
                    particle.pop('liveAim')
                if effect.get('effect')=='effectlibentity' or position=='buff':
                    particle['follow']=True
                if projectile and position=='special':
                    if not stationary:
                        particle.pop('liveAim',None)
                        flight.append(particle)
                        continue
                    ground=data.get('hug-surface') is True
                    particle.update(height=number(data.get('height-from-surface'),.6) if ground else number(data.get('start-y-offset'),0),
                                    forwardOffset=number(data.get('start-forward-offset')), sideOffset=-number(data.get('start-z-offset')))
                    if ground:
                        particle['ground']=True
                elif position=='target':
                    if projectile:
                        target.append(particle)
                    elif phase=='cast':
                        self.targets[time].append(particle)
                    continue
                if position=='buff' and (interval:=ticks(effect.get('effect-interval',20))):
                    duration=round(number(data.get('duration'))*1000)
                    count=max(1,min(24,math.ceil(duration/interval)))
                    if count>1:
                        particle['repeat']={'count':count,'interval':interval}
                particle['delay']+=time
                if particle['delay']<=MAX_TIME:
                    self.timelines[phase][particle['delay']].append(particle)
        if projectile and phase=='cast' and not stationary and (flight or target):
            self.carriers.append((time,data,flight,target))
        child_time=time
        children=data.get('spells')
        if kind in ('MultiSpell','TargetedMultiSpell','AreaEffectSpell','PassiveSpell') and isinstance(children,list):
            for child in children:
                if isinstance(child,str) and (delay:=re.fullmatch(r'DELAY\s+(\d+)',child.strip())):
                    child_time+=ticks(int(delay[1]))
                else:
                    walk_child(child,child_time)
        if kind=='PulserSpell' and isinstance(children,list):
            interval=ticks(data.get('interval',30))
            pulses=min(20,int(number(data.get('total-pulses'),5)))
            for pulse in range(max(0,pulses)):
                for child in children:
                    walk_child(child,time+interval*pulse)
        if projectile and stationary and data.get('hit-air-at-end') and not number(data.get('start-forward-offset')):
            walk_child(data.get('spell-on-hit-air') or data.get('spell'),time)
        if kind=='ExternalCommandSpell':
            for command in data.get('command-to-execute') or []:
                if isinstance(command,str) and (child:=re.fullmatch(r'/?c (\S+)',command)):
                    walk_child(child[1],time)
        if kind in ('LandingSpell','LandSpell'):
            self.walk(data.get('spell-on-land') or data.get('spell'),0,(*path,name),known,stage,'landing')
        for listener,guard in self.landing_listeners[name]:
            self.walk(listener,0,(*path,name),(*known,guard),stage,'landing')
        branches=set(known)
        if not path:
            variables=self.read('variables')
            for variable,settings in variables.items():
                if isinstance(settings,dict) and 'default' in settings:
                    branches.add(f"variableequals {variable}:{settings['default']} required")
            incremented=[rule.split()[0] for rule in data.get('variable-mods-cast') or []
                         if isinstance(rule,str) and re.fullmatch(r'\S+ \+1',rule)]
            for variable in incremented:
                branches={rule for rule in branches if not rule.startswith(f'variableequals {variable}:')}
                branches.add(f'variableequals {variable}:{stage} required')
        for listener in self.listeners[name]:
            self.walk(listener,time,(*path,name),branches,stage,phase)

    def particles(self, phase):
        particles=[]
        for _,emitters in sorted(self.timelines[phase].items()):
            grouped={}
            for emitter in emitters:
                if emitter.get('curves'):
                    controls={key:value for key,value in emitter.items() if key not in ('curves','duration')}
                    group_key=json.dumps(controls,sort_keys=True)
                    target=grouped.setdefault(group_key,{**controls,'duration':0,'curves':[]})
                    target['duration']=max(target['duration'],emitter['duration'])
                    for curve in emitter['curves']:
                        if curve not in target['curves'] and len(target['curves'])<16:
                            target['curves'].append(curve)
                elif emitter not in particles:
                    particles.append(emitter)
            particles.extend(grouped.values())
        return sorted(particles,key=lambda emitter:emitter['delay'])[:56]


def match_projectile(hit, data, time):
    source_range=number(data.get('max-distance'),15)
    source_speed=abs(number(data.get('projectile-velocity')))
    speed=number(hit.get('speed'))
    interval=number(data.get('tick-interval'),2)
    return hit.get('shape')=='projectile' and abs(ticks(data.get('delay'))+time-number(hit.get('delay')))<75 and \
        abs(source_range-number(hit.get('range')))<.6 and speed>0 and (
            abs(speed-source_speed)<.65 or interval>0 and abs(speed-source_speed/interval)<.65)


def enrich_stage(move, trace):
    expanded=False
    emitters=trace.particles('cast')
    if not any(authored(emitter) for emitter in move.get('particles',[])) and emitters:
        move['particles']=emitters
        for hit in move.get('hits',[]):
            if hit.get('shape') in ('area','target') and any(abs(number(hit.get('delay'))-emitter['delay'])<=100 for emitter in emitters):
                hit['visual']=False
        expanded=True
    if move.get('onLandingHits') or move.get('groundImpact'):
        landing=trace.particles('landing')
        if landing and not move.get('onLandingParticles') and not any(
                hit.get('atOriginParticles') or hit.get('effectParticles') for hit in move.get('onLandingHits',[])):
            move['onLandingParticles']=landing
            expanded=True
    for time,target in trace.targets.items():
        direct=[hit for hit in move.get('hits',[]) if hit.get('shape') in ('area','target','arc') and number(hit.get('delay'))==time]
        if len(direct)==1 and not direct[0].get('onHitParticles'):
            direct[0]['onHitParticles']=target[:16]
            expanded=True
    for hit in move.get('hits',[]):
        if hit.get('shape')!='projectile':
            continue
        matches = [(data,flight,target) for time,data,flight,target in trace.carriers if match_projectile(hit,data,time)]
        if len(matches)!=1:
            continue
        data,flight,target=matches[0]
        if flight and not hit.get('vanillaParticle') and not hit.get('particleTrail') and not hit.get('flight',{}).get('particles'):
            interval=hit.get('projectileTickMs',ticks(data.get('tick-interval',2)))*max(1,int(number(data.get('special-effect-interval'),1)))
            if interval and 'flight' not in hit:
                hit['flight']={'interval':interval,'delay':hit.get('projectileStartMs',interval),'particles':flight}
                hit['particleTrail']='hidden'
                expanded=True
        if target and not hit.get('onHitParticles'):
            hit['onHitParticles']=target
            expanded=True
    return expanded


def catalog_text(data):
    def pack_pixels(match):
        indent, value = match.groups()
        pixels = json.loads(f'[{value}]')
        rows = [json.dumps(pixels[start:start+24])[1:-1] for start in range(0,len(pixels),24)]
        return f'{indent}"pixels": [\n' + ',\n'.join(indent+'  '+row for row in rows) + f'\n{indent}]'
    text = json.dumps(data,ensure_ascii=False,indent=2)
    return re.sub(r'(?ms)^([ ]*)"pixels": \[\n(.*?)^\1\]',pack_pixels,text)+'\n'


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('magicspells',type=Path)
    parser.add_argument('skript',type=Path)
    parser.add_argument('--overrides',type=Path)
    parser.add_argument('--catalog',type=Path,default=spell_source['PUBLIC'] / 'arena-spells.json')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--audit',type=Path)
    args=parser.parse_args()
    files=spell_source['spell_files'](args.magicspells,args.overrides)
    all_spells={key:definition for file in files.values() for key,definition in file.items()}
    slots=spell_source['bindings'](spell_source['archive_files'](args.skript,'.sk')['쿨타임'])
    data=json.loads(args.catalog.read_text(encoding='utf-8'))
    audit={}
    with ZipFile(args.magicspells) as archive:
        compiler=ParticleCompiler(archive)
        for profile,controls in data.items():
            group,item=profile.split(':',1)
            filename,roots=spell_source['skill_roots'](group,item,slots,files)
            audit[profile]={}
            for control,move in controls.items():
                trace=Trace(files[filename],all_spells,compiler,control)
                trace.walk(roots.get(control))
                changed=enrich_stage(move,trace)
                audit[profile][control]={'root':roots.get(control),'enriched':changed,'checked':trace.walks,'unresolved':sorted(trace.missing)}
    args.output.write_text(catalog_text(data),encoding='utf-8')
    if args.audit:
        args.audit.write_text(json.dumps({'inputs':audit,'unsupported':dict(compiler.unsupported)},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    inputs=[row for keys in audit.values() for row in keys.values()]
    print(f'Checked {sum(row["checked"]>0 for row in inputs)}/{len(inputs)} roots. Added effects to {sum(row["enriched"] for row in inputs)} controls.')


if __name__=='__main__':
    main()
