import assert from 'node:assert/strict';
import test from 'node:test';
import { arenaMovementSounds, createArenaWorld } from '../public/arena-game.js';
import spells from '../public/arena-spells.json' with { type: 'json' };
import soundBank from '../public/arena-sounds.json' with { type: 'json' };
import gameData from '../public/game-data.json' with { type: 'json' };
import mythicRelics from '../public/weapons.json' with { type: 'json' };
import ancientRelics from '../public/relics.json' with { type: 'json' };
import patchNotes from '../public/patch-notes.json' with { type: 'json' };

const idle = { forward: 0, strafe: 0, crouch: false, jump: false, yaw: 0, pitch: 0 };

function trainingWorld(sequence, events = [], spell = {}) {
  const hits = sequence.map(([delay, damage]) => ({ delay, damage, shape: 'area', range: 8 }));
  return createArenaWorld([{ input: 'l', name: '연습', cooldown: .15, spell: { hits, ...spell } }], event => events.push(event));
}

function classWorld(id, onEvent) {
  const key = `classes:${id}`;
  return createArenaWorld(Object.entries(spells[key]).map(([input, spell]) => ({
    input, name: input, spell, sounds: soundBank[key][input], cooldown: input === 'l' ? .7 : 10,
  })), onEvent);
}

test('the 10-tick protection accepts only an increase and does not restart on a partial hit', () => {
  const events = [];
  const world = trainingWorld([[0, 1000], [250, 1500], [400, 1200], [499, 1500], [500, 1200]], events);
  world.use('l');
  world.advance(.52, idle);

  const results = events.filter(event => event.type === 'hit' || event.type === 'blocked');
  assert.deepEqual(results.map(event => [event.type, event.amount, event.partial]), [
    ['hit', 1000, false],
    ['hit', 500, true],
    ['blocked', undefined, undefined],
    ['blocked', undefined, undefined],
    ['hit', 1200, false],
  ]);
  assert.equal(world.frame.totalDamage, 2700);
  assert.equal(world.frame.strikes, 3);
  assert.equal(world.frame.blocked, 2);
  assert.equal(world.frame.dummy.hp, world.frame.dummy.maxHp - 2700);
});

test('equal pulses at 0, 5 and 10 ticks land twice across a slow frame', () => {
  const world = trainingWorld([[0, 1000], [250, 1000], [500, 1000]]);
  world.use('l');
  world.advance(.51, idle);
  assert.equal(world.frame.totalDamage, 2000);
  assert.equal(world.frame.strikes, 2);
  assert.equal(world.frame.blocked, 1);

  world.reset();
  world.use('l');
  assert.equal(world.frame.totalDamage, 1000);
  assert.equal(world.frame.blocked, 0);
});

test('zero-damage contact does not open the protection window', () => {
  const world = trainingWorld([[0, 0], [50, 500]]);
  world.use('l');
  world.advance(.06, idle);
  assert.equal(world.frame.totalDamage, 500);
  assert.equal(world.frame.blocked, 0);
});

test('fast ground charges cannot cross a dummy between frames', () => {
  const world = trainingWorld([], [], { dash: 8 });
  world.use('l');
  world.advance(.22, idle);
  assert.ok(world.frame.player.z < world.frame.dummy.z);
  assert.ok(world.frame.dummy.z - world.frame.player.z >= .67);
});

test('held movement travels the same distance through a slow presentation frame', () => {
  const normal = trainingWorld([]);
  const slow = trainingWorld([]);
  const walking = { ...idle, forward: 1 };
  for (let index = 0; index < 12; index++) normal.advance(.02, walking);
  slow.advance(.24, walking);
  assert.ok(Math.abs(normal.frame.player.z - slow.frame.player.z) < .0001);
});

test('sprinting changes forward speed and crouch takes precedence', () => {
  const running = { ...idle, forward: 1, sprint: true };
  const world = trainingWorld([]);
  world.advance(.30, running);
  assert.ok(world.frame.player.sprinting && world.frame.player.horizontalSpeed > 5.4);
  const before = world.frame.player.z;
  world.advance(.20, { ...running, crouch: true });
  assert.ok(!world.frame.player.sprinting && world.frame.player.crouch);
  assert.ok(Math.abs(world.frame.player.z - before - .26) < .001);
});

test('ordinary jump follows a 1.25-block profile and reports one landing', () => {
  const events = [];
  const world = trainingWorld([], events);
  const { player } = world.frame;
  world.advance(.01, { ...idle, jump: true });
  assert.ok(!player.grounded && player.verticalSpeed > 8);
  let peak = player.groundY;
  while (!player.grounded && world.frame.now < .75) {
    world.advance(.01, idle);
    peak = Math.max(peak, player.groundY);
  }
  assert.ok(Math.abs(peak - 1.252) < .003);
  assert.ok(player.grounded && player.landingStrength > .4);
  assert.ok(Math.abs(world.frame.now - .57) < .011);
  assert.equal(events.filter(event => event.cue?.sound === arenaMovementSounds.step).length, 1);
});

test('held jump repeats on the ground and release finishes the current jump', () => {
  const world = trainingWorld([]);
  world.advance(.62, { ...idle, jumpHeld: true });
  assert.ok(world.frame.player.groundY > .25 && world.frame.player.verticalSpeed > 0);
  world.advance(.62, idle);
  assert.ok(world.frame.player.grounded);
});

test('movement settles against the wall without emitting stationary footsteps', () => {
  const events = [];
  const world = trainingWorld([], events);
  const toWall = { ...idle, strafe: 1 };
  world.advance(3, toWall);
  assert.equal(world.frame.player.x, 10.65);
  assert.ok(events.some(event => event.cue?.sound === arenaMovementSounds.step));
  const previous = events.length;
  world.advance(1, toWall);
  assert.equal(world.frame.player.horizontalSpeed, 0);
  assert.equal(events.length, previous);
});

test('three-block eye ray chooses melee even while the left skill is cooling down', () => {
  const hits = [{ delay: 0, damage: 100, shape: 'area', range: 6 }];
  const world = createArenaWorld([{ input: 'l', name: '좌클릭 주문', spell: { hits }, cooldown: 4 }], () => {}, { damage: 4, speed: 1.6 });
  world.use('l');
  assert.equal(world.frame.totalDamage, 100);
  world.advance(.6, idle);
  world.frame.player.z = world.frame.dummy.z - .32 - 3;
  world.use('l');
  assert.equal(world.frame.melee.hits, 0);
  world.advance(.052, idle);
  assert.equal(world.frame.melee.hits, 1);
  assert.equal(world.frame.totalDamage, 101);
  assert.ok(world.cooldown('l') > 3);
  world.advance(.6, idle);
  world.frame.player.z -= .02;
  world.use('l');
  assert.equal(world.frame.melee.hits, 1);
  assert.equal(world.frame.totalDamage, 101);
});

test('a falling charged critical lands immediately and every melee impact deals 1 damage', () => {
  function hitAfterJump(elapsed, sprint = false) {
    const events = [];
    const world = createArenaWorld([], event => events.push(event), { damage: 4, speed: 1.6 });
    world.frame.player.z = world.frame.dummy.z - 1.6;
    world.advance(.01, { ...idle, jump: true });
    world.advance(elapsed, idle);
    if (sprint) world.advance(.01, { ...idle, forward: 1, sprint: true });
    world.look(0, -.55);
    world.use('l');
    const immediate = world.frame.totalDamage;
    world.advance(.06, idle);
    return [immediate, world.frame.totalDamage, events.find(event => event.type === 'hit')?.critical];
  }
  assert.deepEqual(hitAfterJump(.48), [1, 1, true]);
  assert.deepEqual(hitAfterJump(.18), [0, 1, false]);
  assert.deepEqual(hitAfterJump(.48, true), [0, 1, false]);
});

test('a ready left-click spell still casts inside the melee reach', () => {
  const events = [];
  const world = trainingWorld([[150, 100]], events);
  world.frame.player.z = world.frame.dummy.z - 1.6;
  world.use('l');
  assert.deepEqual(events.map(event => event.type), ['cast']);
  world.advance(.2, idle);
  assert.ok(events.some(event => event.type === 'hit' && event.melee && event.amount === 1));
  assert.ok(events.some(event => event.type === 'hit' && !event.melee && event.amount === 99));
  assert.equal(world.frame.totalDamage, 100);
});

test('a left-click sequence advances on a successful cast and honors its reset window', () => {
  const hits = damage => [{ shape: 'area', range: 6, delay: 0, damage }];
  const spell = { comboResetMs: 2000, combo: [{ hits: hits(10) }, { hits: hits(20) }, { hits: hits(30) }] };
  const world = createArenaWorld([{ input: 'l', name: '연속 공격', cooldown: .55, spell }]);
  world.use('l');
  world.use('l');
  world.advance(.56, idle);
  world.use('l');
  world.advance(.56, idle);
  world.use('l');
  assert.equal(world.frame.totalDamage, 60);
  world.advance(.56, idle);
  world.use('l');
  world.advance(2.01, idle);
  world.use('l');
  assert.equal(world.frame.totalDamage, 80);
});

test('a deployed field keeps its damage centered where it was placed', () => {
  const spell = { hits: [
    { shape: 'area', range: .5, delay: 100, placeField: true, damage: 0 },
    { shape: 'area', range: 5, delay: 400, center: 'field', damage: 50 },
  ] };
  const world = createArenaWorld([{ input: 'r', name: '설치기', spell }]);
  world.use('r');
  world.advance(.15, idle);
  world.frame.player.x = 9;
  world.advance(.3, idle);
  assert.equal(world.frame.totalDamage, 50);
});

test('David spreads three piercing shots and waits two ticks before a forward shot after backstep', () => {
  const world = classWorld('데비드');
  const shots = () => world.frame.effects.filter(effect => effect.kind === 'projectile');
  const angles = () => shots().map(shot => Math.round(Math.atan2(shot.vector[0], shot.vector[2]) * 180 / Math.PI)).sort((a, b) => a - b);
  world.use('l');
  world.advance(.01, idle);
  assert.deepEqual(angles(), [-10, 0, 10]);
  assert.ok(shots().every(shot => shot.hitspec.pierce && shot.particleTrail === 'david-arrow'));
  world.advance(.08, idle);
  assert.equal(shots().length, 3);
  assert.equal(world.frame.totalDamage, 1);

  world.reset();
  const startingZ = world.frame.player.z;
  world.use('r');
  world.advance(.09, idle);
  assert.ok(world.frame.player.z < startingZ && world.frame.player.groundY > 0);
  assert.equal(shots().length, 0);
  world.advance(.01, idle);
  assert.deepEqual(angles(), [-20, -10, 0, 10, 20]);
});

test('David buffs the shot for five seconds and plays the source buff sound every second', () => {
  const cues = [];
  const world = classWorld('데비드', ({ cue }) => {
    if (cue?.sound === 'entity.player.levelup') cues.push([Math.round(world.frame.now * 1000), cue.pitch, cue.volume]);
  });
  world.use('ss');
  world.use('sr');
  world.use('l');
  world.advance(.01, idle);
  assert.equal(world.frame.effects.filter(effect => effect.particleTrail === 'david-powered-arrow').length, 3);
  world.advance(5.01, idle);
  assert.deepEqual(cues, [0, 1000, 2000, 3000, 4000].map(delay => [delay, 0, .7]));
  world.use('l');
  world.advance(.01, idle);
  assert.equal(world.frame.effects.filter(effect => effect.particleTrail === 'david-arrow').length, 3);
});

test('Altair leaves a fixed five-pulse field and its persistent source particles', () => {
  const pulses = [];
  const world = classWorld('알타이르', event => {
    if (event.type === 'hit') pulses.push([Math.round(world.frame.now * 1000), event.amount]);
  });
  const original = { x: world.frame.player.x, z: world.frame.player.z };
  world.use('sr');
  world.frame.player.x = 10.5;
  world.frame.player.z = 12;
  world.advance(3.01, idle);
  const field = world.frame.effects.find(effect => effect.pattern === 'altair-field');
  assert.deepEqual({ x: field.x, y: field.y, z: field.z }, { ...original, y: 1 });
  assert.deepEqual(pulses, [250, 1000, 1750, 2500, 3000].map(delay => [delay, 9000]));
  assert.ok(world.frame.dummy.z < 3.1);
  world.advance(2, idle);
  assert.ok(!world.frame.effects.some(effect => effect.pattern === 'altair-field'));
});

test('Lavess swaps with the target and detonates at the original position', () => {
  const spell = spells['classes:라베스'].sl;
  const world = createArenaWorld([{ input: 'sl', name: '위치 교환', spell }]);
  const { player, dummy } = world.frame;
  const playerStart = player.z;
  const targetStart = dummy.z;
  world.use('sl');
  assert.equal(player.z, targetStart);
  assert.equal(dummy.z, playerStart);
  world.advance(4.99, idle);
  assert.equal(world.frame.totalDamage, 0);
  world.advance(.02, idle);
  assert.equal(world.frame.totalDamage, 8000);
  world.reset();
  assert.equal(player.z, playerStart);
  assert.equal(dummy.z, targetStart);
});

test('catalog and arena keep the exact values published in v0.6.2', () => {
  const controls = { 우클릭: ['R', '우클릭'], 쉬쉬: ['SS', '웅크리기 두 번'],
    쉬좌: ['SL', '웅크리기 + 좌클릭'], 쉬우: ['SR', '웅크리기 + 우클릭'] };
  const catalogs = { classes: gameData.classes, weapons: mythicRelics.weapons, relics: ancientRelics.weapons };
  const patch = patchNotes.entries.find(entry => entry.id === 'v0.6.2');
  for (const { changes } of patch.sections) {
    for (const { route, items } of changes) {
      const [catalog, id] = route.slice(2).split('/');
      const record = catalogs[catalog].find(item => item.id === id);
      for (const { label, to } of items) {
        if (!label?.endsWith(' 쿨타임')) continue;
        const [control] = label.split(' ');
        const skill = record.skills.find(skill => !['기본', '고대'].includes(skill.stage)
          && controls[control].includes(skill.trigger || skill.input));
        assert.equal(skill.cooldown, Number.parseFloat(to), `${record.name} ${label}`);
      }
    }
  }
  assert.equal(spells['relics:ercanis'].r.status.ms, 1250);
});

test('the sword applies the Leap velocities at 0 and 10 ticks and damages on the scripted twentieth tick', () => {
  const spell = spells['weapons:beryndia-sword'].ss;
  const world = createArenaWorld([{ input: 'ss', name: '베르디아의 검', cooldown: 3, spell }]);
  world.use('ss');
  world.advance(.5, idle);
  assert.ok(world.frame.player.groundY > 10);
  assert.ok(world.frame.plunging);
  assert.equal(world.frame.totalDamage, 0);
  const height = world.frame.player.groundY;
  world.advance(.05, idle);
  assert.ok(Math.abs(height - world.frame.player.groundY - 1) < .001);
  world.advance(.42, idle);
  assert.equal(world.frame.player.groundY, 0);
  assert.equal(world.frame.totalDamage, 0);
  assert.ok(world.frame.effects.some(effect => effect.style === 'slam'));
  world.advance(.05, idle);
  assert.equal(world.frame.player.groundY, 0);
  assert.equal(world.frame.totalDamage, 15000);
  assert.ok(world.frame.effects.some(effect => effect.style === 'slam'));
});

test('sound cues play at their own scheduled time and a connected phase fires once per cast', () => {
  const sequence = [
    { delay: 50, damage: 1, shape: 'area', range: 6 },
    { delay: 100, damage: 1, shape: 'area', range: 6 },
  ];
  const sounds = [
    { phase: 'cast', delay: 0, sound: 'cast', pitch: 1, volume: 1 },
    { phase: 'cast', delay: 150, sound: 'late', pitch: .7, volume: 2 },
    { phase: 'impact', delay: 0, sound: 'hit', pitch: 1, volume: 1 },
  ];
  const played = [];
  const world = createArenaWorld([{ input: 'r', name: '연습 주문', spell: { hits: sequence }, sounds }], event => {
    if (event.type === 'sound') played.push(event.cue.sound);
  });
  world.use('r');
  assert.deepEqual(played, ['cast']);
  world.advance(.12, idle);
  assert.deepEqual(played, ['cast', 'hit']);
  world.advance(.08, idle);
  assert.deepEqual(played, ['cast', 'hit', 'late']);
});

test('sound-only geometry plays the matching cue without recording damage', () => {
  function soundWorld(key, input, events) {
    return createArenaWorld([{ input, spell: spells[key][input], sounds: soundBank[key][input] }], event => events.push(event));
  }
  const targetEvents = [];
  const targeted = soundWorld('classes:세리스', 'ss', targetEvents);
  targeted.look(Math.PI, 0);
  targeted.use('ss');
  assert.deepEqual(targetEvents.map(event => event.type), ['aim-needed']);
  targeted.look(Math.PI, 0);
  targeted.use('ss');
  assert.ok(targetEvents.some(event => event.cue?.sound === 'entity.wither.spawn'));
  assert.equal(targeted.frame.totalDamage, 0);

  for (const yaw of [0, Math.PI / 2]) {
    const projectileEvents = [];
    const projectile = soundWorld('classes:에티델', 'l', projectileEvents);
    projectile.look(yaw, 0);
    projectile.use('l');
    assert.ok(!projectileEvents.some(event => event.cue?.sound === 'entity.firework.blast_far'));
    projectile.advance(.5, idle);
    assert.equal(projectileEvents.filter(event => event.cue?.sound === 'entity.firework.blast_far').length, 1);
    assert.equal(projectile.frame.totalDamage, 0);
  }
});

test('presentation interpolates fractional movement without stepping the combat clock', () => {
  const world = trainingWorld([]);
  const walking = { ...idle, forward: 1 };
  const start = world.frame.player.z;
  world.advance(.014, walking);
  const first = world.presentationPlayer({}).z;
  assert.ok(first > start && first < world.frame.player.z);
  world.advance(.004, walking);
  assert.equal(world.frame.now, .01);
  assert.ok(world.presentationPlayer({}).z > first);
  assert.ok(world.presentationPlayer({}).z < world.frame.player.z);
});
