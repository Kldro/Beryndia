import assert from 'node:assert/strict';
import test from 'node:test';
import { arenaHitSounds, arenaMovementSounds, createArenaWorld, hasArenaDamage } from '../public/arena-game.js';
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

function duelWorld({ damage = 100, duration, difficulty, events = [] } = {}) {
  const skill = (input, amount, range) => ({ input, name: input, color: '#efc885', cooldown: .7,
    spell: { hits: [{ damage: amount, shape: 'area', range }] } });
  const opponent = { name: '대련 상대', key: 'classes:duel-rival', slots: [skill('l', 100, 6), skill('r', 100, 6)] };
  return createArenaWorld([skill('r', damage, 20)], event => events.push(event), undefined, 'classes:duel-player', {
    opponent, duration, difficulty, random: () => .5,
  });
}

test('duel locks casts and movement until the five-second countdown, then ends on a valid defeat', () => {
  const events = [];
  const world = duelWorld({ damage: 50000, events });
  assert.equal(world.frame.duel.phase, 'ready');
  assert.equal(world.frame.playerHealth, 37520);
  assert.equal(world.startDuel(), true);
  world.advance(4.99, { ...idle, forward: 1 });
  world.use('r');
  assert.equal(world.frame.duel.phase, 'countdown');
  assert.equal(world.frame.player.z, -1.5);
  assert.equal(world.cooldown('r'), 0);
  world.advance(.01, idle);
  assert.equal(world.frame.duel.phase, 'fighting');
  world.use('r');
  assert.equal(world.frame.dummy.hp, 0);
  assert.equal(world.frame.duel.phase, 'finished');
  assert.equal(world.frame.duel.result, 'win');
  assert.deepEqual(events.at(-1), { type: 'duel-finished', result: 'win' });
});

test('the rival moves into its real spell range, damages the player and resets for a new duel', () => {
  const events = [];
  const world = duelWorld({ events });
  world.startDuel();
  world.advance(5, idle);
  const start = world.frame.dummy.z;
  world.advance(5, idle);
  assert.ok(world.frame.dummy.z < start);
  assert.ok(events.some(event => event.type === 'duel-hit' && event.amount > 1));
  assert.ok(world.frame.playerHealth < 37520);
  world.advance(30, idle);
  assert.equal(world.frame.duel.result, 'loss');
  assert.equal(events.filter(event => event.type === 'duel-finished').length, 1);
  world.reset();
  assert.equal(world.frame.duel.phase, 'ready');
  assert.equal(world.frame.duel.remaining, 300);
  assert.equal(world.frame.playerHealth, 37520);
  assert.equal(world.frame.dummy.hp, 37520);
  assert.equal(world.frame.dummy.z, start);
});

test('the time limit awards a draw and later inputs cannot change the outcome', () => {
  const world = duelWorld({ duration: .3 });
  world.startDuel();
  world.advance(5.4, idle);
  assert.equal(world.frame.duel.phase, 'finished');
  assert.equal(world.frame.duel.result, 'draw');
  world.use('r');
  assert.equal(world.cooldown('r'), 0);
  assert.equal(world.frame.dummy.hp, world.frame.dummy.maxHp);
});

test('adaptive difficulty observes a rush and maintains more separation with the same starting health', () => {
  const normal = duelWorld();
  const adaptive = duelWorld({ difficulty: 'adaptive' });
  for (const world of [normal, adaptive]) {
    assert.equal(world.frame.dummy.hp, 37520);
    world.startDuel();
    world.advance(5, idle);
    assert.equal(world.frame.duel.adaptation, '');
    world.advance(.84, { ...idle, forward: 1 });
  }
  const gap = ({ frame: { player, dummy } }) => Math.hypot(player.x - dummy.x, player.z - dummy.z);
  assert.equal(adaptive.frame.duel.adaptation, 'rush');
  assert.ok(gap(adaptive) > gap(normal) + 1);
  adaptive.reset();
  assert.equal(adaptive.frame.duel.adaptation, '');
});

test('adaptive difficulty only plans a counter after observing repeated successful casts', () => {
  const world = duelWorld({ difficulty: 'adaptive' });
  world.startDuel();
  world.advance(5, idle);
  world.use('r');
  world.advance(.48, idle);
  world.use('r'); // Still cooling down; the AI should not learn from the input alone.
  world.advance(.10, idle);
  assert.notEqual(world.frame.duel.adaptation, 'punish');
  world.advance(.17, idle);
  world.use('r');
  world.advance(.46, idle);
  assert.equal(world.frame.duel.adaptation, 'punish');
});

test('duel presentation uses elapsed fractional movement without changing the combat clock', () => {
  const world = duelWorld();
  world.startDuel();
  world.advance(5, idle);
  world.advance(.01, { ...idle, forward: 1 });
  const tickStart = world.presentationPlayer({}).z;
  const simulated = world.frame.player.z;
  world.advance(.005, { ...idle, forward: 1 });
  assert.ok(world.presentationPlayer({}).z > tickStart);
  assert.ok(world.presentationPlayer({}).z < simulated);
  assert.equal(world.frame.now, .01);
});

test('duel consumables cap potion healing, enforce cooldowns, and reset to their match inventory', () => {
  const opponent = { name: '대련 상대', key: 'classes:duel-rival', slots: [] };
  const world = createArenaWorld([], () => {}, undefined, 'classes:duel-player', { opponent, random: () => .5 });
  const { frame } = world;
  assert.equal(frame.duel.items.potion.count, 10);
  assert.equal(world.useDuelItem('potion'), false);
  world.startDuel();
  world.advance(5, idle);
  const max = frame.duel.playerMaxHp;
  frame.playerHealth = 8000;
  assert.equal(world.useDuelItem('potion'), true);
  assert.equal(frame.playerHealth, 8000 + max / 2);
  assert.equal(frame.duel.items.potion.count, 9);
  assert.equal(world.useDuelItem('potion'), false);
  assert.equal(frame.duel.items.potion.count, 9);
  assert.equal(world.useDuelItem('oath'), true);
  assert.equal(frame.duel.items.oath.count, 1);
  assert.match(frame.playerStatus, /무적/);
  world.advance(2.99, idle);
  assert.ok(frame.duel.items.oath.active > 0);
  world.advance(.02, idle);
  assert.equal(frame.duel.items.oath.active, 0);
  assert.doesNotMatch(frame.playerStatus, /무적/);
  world.advance(7, idle);
  frame.playerHealth = max - 20;
  assert.equal(world.useDuelItem('potion'), true);
  assert.equal(frame.playerHealth, max);
  world.reset();
  assert.equal(frame.duel.items.potion.count, 10);
  assert.equal(frame.duel.items.potion.cooldown, 0);
  assert.equal(frame.duel.items.oath.cooldown, 0);
});

test('swapping the held weapon preserves the duel and keeps separate skill cooldowns and combo stages', () => {
  const area = damage => ({ shape: 'area', range: 8, damage });
  const starting = [
    { input: 'l', name: '첫 무기 연격', cooldown: .6, spell: { combo: [{ hits: [area(100)] }, { hits: [area(200)] }] } },
    { input: 'r', name: '지연 공격', cooldown: 4, spell: { hits: [{ ...area(300), delay: 700 }] } },
  ];
  const second = { key: 'relics:second', slots: [{ input: 'r', name: '다른 무기', cooldown: 6, spell: { hits: [area(500)] } }] };
  const first = { key: 'classes:first', slots: starting };
  const world = createArenaWorld(starting, () => {}, undefined, first.key);
  world.frame.player.x = 1.4;
  world.use('l');
  world.use('r');
  const { dummy } = world.frame;

  assert.equal(world.equip(second), true);
  assert.equal(world.frame.player.x, 1.4);
  assert.equal(world.frame.dummy, dummy);
  assert.equal(dummy.hp, dummy.maxHp - 100);
  assert.equal(world.cooldown('r'), 0);
  world.advance(.71, idle);
  assert.equal(dummy.hp, dummy.maxHp - 400);
  world.use('r');
  assert.equal(world.cooldown('r'), 6);

  assert.equal(world.equip(first), true);
  assert.ok(world.cooldown('r') > 3);
  world.advance(.51, idle);
  world.use('l');
  assert.equal(world.frame.totalDamage, 800);
  world.equip(second);
  assert.ok(world.cooldown('r') > 5);
});

test('a weapon swap keeps its resource pool and leaves recovery mode without replacing combat health', () => {
  const dryad = { key: 'classes:dryad', slots: [{ input: 'r', name: '생명의 기운', cooldown: 2,
    spell: { energyLimit: 30, energyDelta: -5, hits: [{ shape: 'area', range: 8, damage: 100 }] } }] };
  const ceris = { key: 'classes:ceris', slots: [{ input: 'r', name: '회복', spell: { healMode: { hits: [] } } }] };
  const world = createArenaWorld(dryad.slots, () => {}, undefined, dryad.key);
  world.use('r');
  assert.equal(world.frame.energy, 25);
  world.equip(ceris);
  assert.equal(world.frame.energy, 0);
  assert.equal(world.canHeal, true);
  world.use('mode');
  assert.equal(world.frame.mode, 'healing');
  const allyHp = world.frame.dummy.hp;
  assert.ok(allyHp < world.frame.dummy.maxHp - 100);
  world.equip(dryad);
  assert.equal(world.frame.mode, 'combat');
  assert.equal(world.frame.dummy.hp, world.frame.dummy.maxHp - 100);
  assert.equal(world.frame.energy, 25);
  assert.equal(world.canHeal, false);
  world.reset();
  assert.equal(world.frame.energy, 30);
  assert.equal(world.cooldown('r'), 0);
});

test('Brionac Shift double changes the next available left click into the six-second lance variant', () => {
  const events = [];
  const world = classWorld('브류나크', event => events.push(event));
  world.use('l');
  world.use('ss');
  assert.ok(world.isEmpowered('l'));
  world.use('l');
  assert.equal(events.filter(event => event.type === 'cast' && event.input === 'l').length, 1);
  world.advance(.71, idle);
  world.use('l');
  assert.ok(Math.abs(world.cooldown('l') - .9) < 1e-6);
  world.advance(.05, idle);
  assert.ok(world.frame.player.z > 1);
  assert.ok(world.frame.effects.some(effect => effect.kind === 'projectile'));
  assert.ok(world.frame.totalDamage > 1000);
  world.advance(5.3, idle);
  assert.equal(world.isEmpowered('l'), false);
});

test('Verdelin uses the wider empowered combo and a stacked Kaelic selects the charged cast first', () => {
  const verdelin = classWorld('베르데린');
  verdelin.frame.dummy.z = 5.1;
  verdelin.use('l');
  assert.equal(verdelin.frame.totalDamage, 0);
  verdelin.advance(.71, idle);
  verdelin.use('ss');
  verdelin.use('l');
  assert.equal(verdelin.frame.totalDamage, 1000);
  assert.ok(verdelin.isEmpowered('l'));

  const events = [];
  const kaelic = classWorld('카엘릭', event => events.push(event));
  kaelic.use('ss');
  kaelic.use('r');
  kaelic.use('l');
  assert.equal(events.filter(event => event.type === 'cast' && event.input === 'l').length, 1);
  kaelic.use('l');
  assert.equal(events.filter(event => event.type === 'cast' && event.input === 'l').length, 2);
  assert.equal(kaelic.frame.playerStatus, '신속 IV');
});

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

test('Eigengarde left-click records stat-only hits and plays each of the four distinct attacks', () => {
  const spell = spells['weapons:eigengarde'].l;
  const world = createArenaWorld([{ name: '쌍두룡 4연격', input: 'l', cooldown: .6, spell }]);
  assert.equal(hasArenaDamage(spell), true);
  assert.deepEqual(spell.combo.map(stage => stage.hits.length), [1, 1, 4, 4]);

  const openingPatterns = ['eigengarde-sweep-front', 'eigengarde-sweep-back', 'eigengarde-sweep-low', 'eigengarde-finish-flat'];
  for (const [stage, wait] of [.61, .61, 1.56, 1.06].entries()) {
    world.use('l');
    assert.ok(Math.abs(world.cooldown('l') - (stage === 3 ? 1 : .6)) < 1e-6);
    const openingDelay = stage === 3 ? .26 : .01;
    world.advance(openingDelay, idle);
    assert.ok(world.frame.effects.some(effect => effect.pattern === openingPatterns[stage]));
    world.advance(wait - openingDelay, idle);
  }
  assert.equal(world.frame.totalDamage, 8);
  assert.equal(world.frame.blocked, 2);
});

test('Origin shift-left places ten separate arrows on the ground before spawning the sword', () => {
  const spell = spells['weapons:origin'].sl;
  const world = createArenaWorld([{ name: '화살과 검 소환', input: 'sl', cooldown: 40, spell }]);
  world.frame.dummy.z = -.4; // Within all eighteen candidate arrow areas.
  world.use('sl');
  for (let shot = 0; shot < 10; shot++) {
    world.advance(shot === 0 ? .01 : .15, idle);
    const arrow = world.frame.effects.filter(effect => effect.pattern === 'origin-arrow').at(-1);
    assert.ok(Math.abs(arrow.expires - (shot * .15 + .5)) < 1e-6);
    assert.equal(arrow.y, .8);
    assert.ok(spell.hits[0].choices.some(({ forwardOffset, sideOffset }) => (
      arrow.x === sideOffset && arrow.z === world.frame.player.z + forwardOffset
    )));
  }
  assert.equal(world.frame.melee.hits, 1);
  assert.equal(world.frame.totalDamage, 9001);
  assert.equal(world.frame.blocked, 7);
  world.advance(.58, idle);
  assert.equal(world.frame.totalDamage, 9001);
  world.advance(.01, idle);
  assert.equal(world.frame.totalDamage, 19001);
  const sword = world.frame.effects.find(effect => effect.pattern === 'origin-sword');
  assert.deepEqual([sword.x, sword.y, sword.z], [world.frame.player.x, 0, world.frame.player.z]);
});

test('walking and spell charges pass through the dummy without a change in speed', () => {
  const world = trainingWorld([], [], { dash: 8 });
  world.use('l');
  world.advance(.22, idle);
  assert.ok(world.frame.player.z > world.frame.dummy.z);
  assert.equal(world.frame.dummy.z, 3.1);

  const training = createArenaWorld([]);
  const empty = createArenaWorld([]);
  empty.frame.dummy.visible = false;
  const walking = { ...idle, forward: 1 };
  for (let step = 0; step < 145; step++) {
    training.advance(.01, walking);
    empty.advance(.01, walking);
    assert.equal(training.frame.player.z, empty.frame.player.z);
    assert.equal(training.frame.player.horizontalSpeed, empty.frame.player.horizontalSpeed);
  }
  assert.ok(training.frame.player.z > training.frame.dummy.z + 1);
  training.look(Math.PI, 0);
  training.use('l');
  training.advance(.06, idle);
  assert.equal(training.frame.totalDamage, 1);
});

test('spell movement retains Minecraft drag after the cast and travels farther while jumping', () => {
  const spell = { motion: [{ forwardVelocity: .8, upwardVelocity: 0 }] };
  const grounded = trainingWorld([], [], spell);
  const airborne = trainingWorld([], [], spell);
  airborne.advance(.1, { ...idle, jump: true });
  for (const world of [grounded, airborne]) {
    world.look(Math.PI / 2, 0);
    world.use('l');
    world.advance(.05, { ...idle, crouch: true });
    assert.ok(Math.abs(world.frame.player.x - .8) < .0001);
    world.advance(.2, idle);
  }
  const distance = drag => .8 * (1 - drag ** 5) / (1 - drag);
  assert.ok(Math.abs(grounded.frame.player.x - distance(.546)) < .0001);
  assert.ok(Math.abs(airborne.frame.player.x - distance(.91)) < .0001);
  const airborneX = airborne.frame.player.x;
  airborne.advance(.2, idle);
  assert.ok(airborne.frame.player.x > airborneX + .8);
});

test('delayed Velocity uses the live three-dimensional aim while Leap uses a flat yaw', () => {
  const angled = trainingWorld([], [], { motion: [{ delay: 100, type: 'velocity', speed: 1 }] });
  const leap = trainingWorld([], [], { motion: [{ delay: 100, forwardVelocity: 1, upwardVelocity: .2 }] });
  for (const world of [angled, leap]) {
    world.use('l');
    world.advance(.09, idle);
    assert.equal(world.frame.player.x, 0);
    world.look(Math.PI / 2, Math.PI / 6);
    world.advance(.06, idle);
    assert.ok(Math.abs(world.frame.player.z + 1.5) < .0001);
  }
  assert.ok(Math.abs(angled.frame.player.x - Math.sqrt(3) / 2) < .0001);
  assert.ok(Math.abs(angled.frame.player.groundY - .5) < .0001);
  assert.ok(Math.abs(leap.frame.player.x - 1) < .0001);
  assert.ok(Math.abs(leap.frame.player.groundY - .2) < .0001);
});

test('an explicit zero Leap replaces horizontal and vertical velocity before gravity resumes', () => {
  const spell = { motion: [{ forwardVelocity: 1, upwardVelocity: .7 }, { delay: 100, forwardVelocity: 0, upwardVelocity: 0 }] };
  const world = trainingWorld([], [], spell);
  world.look(Math.PI / 2, 0);
  world.use('l');
  world.advance(.1, idle);
  const { x, groundY } = world.frame.player;
  world.advance(.05, idle);
  assert.equal(world.frame.player.x, x);
  assert.equal(world.frame.player.groundY, groundY);
  world.advance(.05, idle);
  assert.ok(world.frame.player.groundY < groundY);
  assert.equal(world.frame.player.x, x);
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
  world.advance(.12, idle);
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

test('a single click deals full melee and spell damage in either impact order', () => {
  for (const delay of [0, 150]) {
    const events = [];
    const world = trainingWorld([[delay, 100]], events);
    world.frame.player.z = world.frame.dummy.z - 1.6;
    world.use('l');
    world.advance(.2, idle);
    const hitAmounts = events.filter(event => event.type === 'hit').map(event => [event.amount, Boolean(event.melee), event.partial]);
    const normal = [1, true, false];
    const spell = [100, false, false];
    assert.deepEqual(hitAmounts, delay ? [normal, spell] : [spell, normal]);
    assert.equal(world.frame.totalDamage, 101);
    assert.equal(world.frame.blocked, 0);
  }
});

test('a falling critical and a ready spell both hit on the same tick', () => {
  const events = [];
  const world = trainingWorld([[0, 100]], events);
  world.frame.player.z = world.frame.dummy.z - 1.6;
  world.advance(.01, { ...idle, jump: true });
  world.advance(.48, idle);
  world.look(0, -.55);
  world.use('l');
  assert.deepEqual(events.filter(event => event.type === 'hit').map(({ amount, critical }) => [amount, critical]), [[1, true], [100, undefined]]);
  assert.equal(world.frame.totalDamage, 101);
});

test('the melee timer still blocks another melee hit and leaves an early spell intact', () => {
  const events = [];
  const world = trainingWorld([[0, 100]], events);
  world.frame.player.z = world.frame.dummy.z - 1.6;
  world.use('l');
  world.advance(.16, idle);
  world.use('l');
  world.advance(.05, idle);
  assert.equal(world.frame.totalDamage, 101);
  assert.deepEqual(events.filter(event => event.type === 'blocked').map(event => Boolean(event.melee)), [false, true]);
  world.advance(.32, idle);
  world.use('l');
  world.advance(.03, idle);
  assert.equal(world.frame.totalDamage, 202);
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

test('a deployed field keeps its damage and delayed sounds at the placement point', () => {
  const spell = { hits: [
    { shape: 'area', range: .5, delay: 100, placeField: true, damage: 0 },
    { shape: 'area', range: 5, delay: 400, center: 'field', damage: 50 },
  ] };
  const sounds = [{ phase: 'cast', center: 'field', delay: 400, sound: 'entity.generic.explode' }];
  const cues = [];
  const world = createArenaWorld([{ input: 'r', name: '설치기', spell, sounds }], event => {
    if (event.type === 'sound') cues.push(event.cue);
  });
  world.use('r');
  world.advance(.15, idle);
  world.frame.player.x = 9;
  world.advance(.3, idle);
  assert.equal(world.frame.totalDamage, 50);
  assert.equal(cues.find(cue => cue.sound === 'entity.generic.explode').pan, -1);
});

test('Brionac plants his spear after the windup and stuns on five stationary pulses', () => {
  const strikeTimes = [];
  const world = classWorld('브류나크', event => {
    if (event.type === 'hit') strikeTimes.push(world.frame.now);
  });
  const { player, dummy } = world.frame;
  world.use('sr');
  world.advance(.49, idle);
  assert.equal(world.frame.totalDamage, 0);
  player.x = 2;
  world.advance(.01, { ...idle, yaw: .6 });
  const emitter = world.frame.effects.find(effect => effect.kind === 'particles' && effect.duration > 5);
  assert.ok(emitter);
  const anchor = { x: emitter.x, z: emitter.z, yaw: emitter.yaw };
  assert.equal(anchor.x, player.x);
  assert.equal(dummy.stunned, true);

  player.x = 16;
  world.advance(.51, idle);
  assert.equal(dummy.stunned, false);
  world.advance(.34, idle);
  assert.equal(dummy.stunned, true);
  world.advance(3, idle);
  assert.deepEqual(strikeTimes.map(time => Number(time.toFixed(2))), [.5, 1.35, 2.35, 3.35, 4.35]);
  assert.deepEqual({ x: emitter.x, z: emitter.z, yaw: emitter.yaw }, anchor);
  assert.equal(world.frame.totalDamage, 50000);
});

test('Brionac deals slam damage and a 1.5-second stun when the leap hits the ground', () => {
  const world = classWorld('브류나크');
  const { player, dummy } = world.frame;
  dummy.x = -30;
  world.use('sl');
  world.advance(2.21, idle);
  assert.ok(player.groundY > 1);
  Object.assign(dummy, { x: player.x + 1, z: player.z + 1 });
  world.advance(.07, idle);
  assert.equal(world.frame.totalDamage, 0);
  assert.equal(dummy.stunned, false);
  world.advance(.04, idle);
  assert.equal(player.groundY, 0);
  assert.equal(world.frame.totalDamage, 2000);
  assert.equal(dummy.stunned, true);
  world.advance(1.45, idle);
  assert.equal(dummy.stunned, true);
  world.advance(.05, idle);
  assert.equal(dummy.stunned, false);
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
  const powered = world.frame.effects.filter(effect => effect.particleTrail === 'david-powered-arrow');
  assert.equal(powered.length, 1);
  assert.deepEqual(powered[0].vector, [0, 0, 1]);
  world.advance(.2, idle);
  assert.equal(world.frame.totalDamage, 3000);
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

test('Altair tosses the dummy and uses the current look vector on tick ten', () => {
  const world = classWorld('알타이르');
  world.use('r');
  assert.equal(world.frame.totalDamage, 600);
  world.advance(.49, idle);
  assert.ok(world.frame.dummy.y > 4);
  assert.ok(world.frame.player.groundY > 4);
  world.look(Math.PI / 2, -.45);
  world.advance(.01, idle);
  const { x, z, groundY } = world.frame.player;
  world.advance(.1, idle);
  assert.ok(world.frame.player.x > x + 2);
  assert.ok(Math.abs(world.frame.player.z - z) < .01);
  assert.ok(world.frame.player.groundY < groundY);
});

test('Altair Shift double pulls an ordinary target and checks range on each pulse', () => {
  const world = classWorld('알타이르');
  const { player, dummy } = world.frame;
  dummy.x = 7.1;
  world.use('ss');
  world.advance(.09, idle);
  assert.equal(dummy.x, 7.1);
  player.x = 2;
  world.advance(.11, idle);
  assert.ok(dummy.x < 6.8);
  world.advance(2, idle);
  assert.ok(Math.hypot(dummy.x - player.x, dummy.z - player.z) < .4);
  assert.equal(dummy.y, 0);
  assert.equal(world.frame.totalDamage, 0);
});

test('a hit within the damage protection window still knocks the target back', () => {
  const spell = { hits: [
    { shape: 'area', range: 8, damage: 100 },
    { shape: 'area', range: 8, delay: 150, damage: 100, onHitForce: { horizontal: .8, vertical: .4 } },
  ] };
  const world = createArenaWorld([{ input: 'r', name: '밀어내기', spell }]);
  world.use('r');
  world.advance(.24, idle);
  assert.equal(world.frame.totalDamage, 100);
  assert.equal(world.frame.blocked, 1);
  assert.ok(world.frame.dummy.z > 4);
  assert.ok(world.frame.dummy.y > .5);
});

test('Origin Shift double knocks enemies away from the aimed ground and raises both defenses', () => {
  const { ss: spell } = spells['weapons:origin'];
  const world = createArenaWorld([{ input: 'ss', name: '반사', spell }]);
  const { dummy } = world.frame;
  world.use('ss');
  world.advance(.3, idle);
  assert.equal(dummy.z, 3.1);
  assert.equal(world.frame.playerStatus, '저항 II');
  world.advance(7.3, idle);
  assert.equal(world.frame.playerStatus, '반사');

  world.reset();
  world.look(0, -.45);
  world.use('ss');
  world.advance(.3, idle);
  assert.ok(dummy.z > 4.5);
  assert.equal(world.frame.totalDamage, 0);
});

test('Naeling charge consumes once and the regular three-stage attack resumes', () => {
  const world = classWorld('네일링');
  const patterns = () => world.frame.effects.map(effect => effect.pattern);
  world.use('l');
  world.advance(.01, idle);
  assert.ok(patterns().includes('naeling-cut-right'));
  world.use('r');
  world.advance(.01, idle);
  assert.ok(patterns().includes('naeling-ready'));
  assert.equal(world.isEmpowered('l'), true);
  assert.equal(world.isEmpowered('sl'), false);
  world.use('l');
  world.advance(.16, idle);
  assert.ok(patterns().includes('naeling-boost-cut-right'));
  assert.ok(patterns().includes('naeling-boost-cut-left'));
  assert.ok(!patterns().includes('naeling-ready'));
  assert.equal(world.isEmpowered('l'), false);
  world.advance(.55, idle);
  world.use('l');
  world.advance(.01, idle);
  assert.ok(patterns().includes('naeling-cut-left'));
  world.advance(.7, idle);
  world.use('l');
  world.advance(.01, idle);
  assert.ok(patterns().includes('naeling-thrust'));
});

test('a routed left-click boost keeps the Shift-left display on its own cooldown', () => {
  for (const name of ['네일링', '카엘릭']) {
    const events = [];
    const world = classWorld(name, event => events.push(event));
    world.use('sl');
    world.advance(.05, idle);
    const remaining = world.cooldown('sl');
    world.use('r');
    assert.equal(world.isEmpowered('l'), true);
    assert.equal(world.isEmpowered('sl'), false);
    assert.equal(world.cooldown('sl'), remaining);

    events.length = 0;
    world.use('sl');
    assert.deepEqual(events.filter(event => event.type === 'cast').map(({ input, sourceInput }) => [input, sourceInput]), [['sl', 'l']]);
    assert.equal(world.cooldown('sl'), remaining);
    assert.equal(world.isEmpowered('l'), false);
  }
});

test('Draphanon bleed adds two spaced hits only after the first connected attack', () => {
  const world = classWorld('드레파논');
  world.use('ss');
  world.advance(.5, idle);
  assert.equal(world.frame.totalDamage, 0);
  world.use('l');
  world.advance(.25, idle);
  assert.equal(world.frame.totalDamage, 1);
  world.advance(.5, idle);
  assert.equal(world.frame.totalDamage, 501);
  world.advance(.5, idle);
  assert.equal(world.frame.totalDamage, 1001);
  assert.notEqual(world.frame.playerStatus, '출혈 준비');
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

test('Shadowstep uses the target facing to land in front or behind without interpolating the pose', () => {
  for (const [offset, variant] of [[-1, 'behind'], [1.5, 'front']]) {
    const events = [];
    const destination = { kind: 'shadowstep', range: 15, offset: [offset, 0, 0], yaw: offset > 0 ? 180 : 0 };
    const world = createArenaWorld([{ input: 'r', name: '그림자 도약', spell: { destination } }], event => events.push(event));
    world.frame.dummy.yaw = Math.PI / 2;
    world.use('r');
    const warp = events.find(event => event.type === 'warp');
    assert.ok(warp);
    assert.equal(warp.variant, variant);
    assert.equal(warp.from.x, 0);
    assert.equal(warp.to.x, offset);
    assert.ok(Math.abs(warp.to.z - 3.1) < 1e-6);
    assert.equal(warp.to.yaw, offset > 0 ? -Math.PI / 2 : Math.PI / 2);
    world.advance(.006, idle);
    assert.equal(world.presentationPlayer({}).x, offset);
    assert.deepEqual(world.frame.effects.filter(effect => effect.kind === 'warp-echo').map(effect => [effect.phase, effect.x]),
      [['departure', 0], ['arrival', offset]]);
  }
});

test('TeleportSpell uses the caster facing and applies its offset from the target height', () => {
  const events = [];
  const destination = { kind: 'teleport', range: 15, offset: [1, .1, 0] };
  const world = createArenaWorld([{ input: 'r', name: '순간이동', spell: { destination } }], event => events.push(event));
  world.frame.dummy.yaw = Math.PI / 2;
  world.look(.05, .05);
  world.use('r');
  const warp = events.find(event => event.type === 'warp');
  assert.ok(warp);
  assert.equal(warp.to.yaw, .05);
  assert.equal(warp.to.pitch, .05);
  assert.ok(Math.abs(warp.to.z - (3.1 + Math.cos(.05) ** 2)) < 1e-6);
  assert.ok(Math.abs(warp.to.groundY - .1 - Math.sin(.05)) < 1e-6);
});

test('A delayed Shadowstep can miss its shorter re-acquisition range while leaving the following attack active', () => {
  const events = [];
  const destination = { kind: 'shadowstep', range: 15, delay: 100, reacquireRange: 2 };
  const spell = { destination, hits: [{ shape: 'area', range: 6, delay: 130, damage: 100 }] };
  const world = createArenaWorld([{ input: 'r', name: '그림자 습격', cooldown: 1, spell }], event => events.push(event));
  world.use('r');
  world.advance(.14, idle);
  assert.equal(world.frame.player.z, -1.5);
  assert.equal(world.frame.totalDamage, 100);
  assert.equal(events.some(event => event.type === 'warp'), false);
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
  assert.deepEqual(played, ['cast', 'hit', arenaHitSounds.hurt]);
  world.advance(.08, idle);
  assert.deepEqual(played, ['cast', 'hit', arenaHitSounds.hurt, 'late']);
});

test('the original player hurt cue plays at the dummy when a fresh hit lands', () => {
  const events = [];
  const world = trainingWorld([[0, 100], [100, 100], [150, 110], [500, 100]], events);
  world.frame.dummy.x = 2;
  world.use('l');
  world.advance(.51, idle);
  const hurt = events.filter(event => event.cue?.sound === arenaHitSounds.hurt);
  assert.equal(world.frame.totalDamage, 210);
  assert.equal(world.frame.blocked, 1);
  assert.equal(hurt.length, 2);
  assert.ok(hurt.every(event => event.cue.pan > 0));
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

test('Kaelic consumes the right-click charge during base cooldown and preserves the attack sequence', () => {
  const events = [];
  const world = classWorld('카엘릭', event => events.push(event));
  world.frame.player.x = 10.9;
  world.frame.dummy.x = 8.5;
  world.look(Math.PI / 2, 0);

  world.use('l');
  world.advance(.01, idle);
  world.use('r');
  world.advance(.01, idle);
  assert.ok(world.frame.effects.some(effect => effect.pattern === 'kaelic-charge'));
  world.use('l');
  world.advance(.46, idle);
  assert.ok(!world.frame.effects.some(effect => effect.pattern === 'kaelic-charge'));
  assert.equal(world.frame.totalDamage, 1500);
  assert.equal(events.filter(event => event.type === 'blocked').length, 8);
  assert.equal(events.filter(event => event.cue?.sound === 'entity.enderdragon.flap').length, 9);

  world.advance(.36, idle);
  world.use('l');
  assert.equal(world.frame.playerStatus, '신속 II');
});

test('Kaelic can cast the enhanced attack with the grounded crossing wave and lifts separately', () => {
  const cues = [];
  const world = classWorld('카엘릭', ({ cue }) => {
    if (cue) cues.push({ sound: cue.sound, tick: Math.round(world.frame.now * 20) });
  });
  world.frame.dummy.z = 17;
  world.look(Math.PI / 2, 1);
  world.use('ss');
  world.use('sl');
  world.advance(.02, idle);
  assert.ok(world.frame.effects.some(effect => effect.particleTrail === 'hidden'));
  assert.ok(world.frame.effects.some(effect => effect.pattern === 'kaelic-wings'));
  assert.equal(world.frame.playerStatus, '신속 IV');

  world.advance(.47, idle);
  world.look(-Math.PI / 2, 0);
  world.advance(.03, idle);
  const wave = world.frame.effects.find(effect => effect.kind === 'projectile' && effect.hitspec.flight?.particles);
  assert.ok(wave);
  assert.equal(wave.vector[1], 0);
  assert.ok(wave.vector[2] > .999);
  assert.equal(wave.speed, 50 / 3);
  assert.equal(wave.y, .6);
  const launchZ = wave.z;
  world.advance(.03, idle);
  const crossing = world.frame.effects.find(effect => effect.curves?.length === 8 && effect.y === .6);
  assert.ok(crossing);
  assert.equal(crossing.z, wave.z);
  assert.ok(Math.abs(wave.z - launchZ - 2.5) < 1e-6);
  world.advance(.47, idle);
  assert.deepEqual(cues.filter(cue => cue.sound === 'entity.generic.explode').map(cue => cue.tick), [11, 14, 17, 20]);

  world.reset();
  world.use('sr');
  world.advance(.5, idle);
  assert.ok(world.frame.dummy.y > 3);
  assert.ok(world.frame.dummy.z > 3.4);
  assert.equal(world.frame.totalDamage, 0);
  assert.equal(world.frame.playerStatus, '신속 IV');
});

test('Ceris suspends a lifted target for two seconds and gravity resumes afterward', () => {
  const world = classWorld('세리스');
  world.use('ss');
  world.advance(.34, idle);
  assert.ok(world.frame.dummy.y > 2);
  assert.equal(world.frame.dummy.suspended, false);
  world.advance(.01, idle);
  const heldAt = world.frame.dummy.y;
  assert.equal(world.frame.dummy.suspended, true);
  assert.equal(world.frame.dummy.stunned, true);
  assert.match(world.frame.status, /저주.*기절.*침묵/);
  world.advance(1.99, idle);
  assert.equal(world.frame.dummy.y, heldAt);
  world.advance(.8, idle);
  assert.equal(world.frame.dummy.y, 0);
  assert.equal(world.frame.dummy.stunned, false);
  assert.equal(world.frame.status, '저주');
});

test('Ceris uses different casts and native healing amounts in recovery mode', () => {
  const world = classWorld('세리스');
  world.use('mode');
  assert.equal(world.frame.mode, 'healing');
  assert.equal(world.frame.dummy.hp, 40000);
  world.use('sl');
  world.use('l');
  world.advance(.55, idle);
  assert.equal(world.frame.dummy.hp, 41000);
  assert.equal(world.frame.playerHealth, 70500);
  world.look(0, -.34);
  world.use('r');
  world.advance(.5, idle);
  assert.equal(world.frame.dummy.hp, 51000);
  world.use('ss');
  world.advance(3.01, idle);
  assert.equal(world.frame.playerHealth, 90500);
  assert.equal(world.frame.totalDamage, 0);
  world.use('mode');
  assert.equal(world.frame.mode, 'combat');
  assert.equal(world.frame.dummy.hp, 100000);
});

test('Ceris left-click pierces with a zero-damage carrier and launches an independent homing missile', () => {
  const world = classWorld('세리스');
  const shots = () => world.frame.effects.filter(effect => effect.kind === 'projectile');
  world.use('l');
  world.advance(.04, idle);
  assert.equal(shots().length, 1);
  assert.equal(shots()[0].z, -.5);
  world.advance(.01, idle);
  assert.equal(shots().length, 1);
  const carrier = shots().find(shot => shot.hitspec.pierce);
  assert.equal(carrier.z, 1);
  assert.equal(carrier.hitspec.damage, 0);
  const missile = world.frame.effects.find(effect => effect.kind === 'projectile-trail' && effect.hitspec.homing);
  assert.ok(missile.z > carrier.z + 1.5);
  assert.ok(missile.y < carrier.y + .6);
  assert.equal(world.frame.totalDamage, 1);
  world.advance(.1, idle);
  assert.ok(shots().includes(carrier));
});

test('Ceris endpoint acquires a lateral target beyond three blocks, but a solid impact cannot launch a missile', () => {
  const world = classWorld('세리스');
  world.frame.dummy.x = 4.5;
  world.frame.dummy.z = 11.5;
  world.use('l');
  world.advance(.4, idle);
  const missile = world.frame.effects.find(effect => effect.hitspec?.homing);
  assert.ok(missile);
  assert.equal(missile.z, 11.5);
  assert.ok(missile.x > 1.5 && missile.x < 2.1);
  assert.equal(world.frame.totalDamage, 0);
  world.advance(.1, idle);
  assert.equal(world.frame.totalDamage, 1);

  world.reset();
  world.look(0, -1.2);
  world.use('l');
  world.advance(.48, idle);
  assert.equal(world.frame.effects.some(effect => effect.hitspec?.homing), false);
  assert.equal(world.frame.totalDamage, 0);
});

test('Naeling uses two stationary cuts and dashes with the piercing third strike', () => {
  const world = classWorld('네일링');
  const start = world.frame.player.z;
  world.frame.dummy.z = 8;
  for (const pattern of ['naeling-cut-right', 'naeling-cut-left']) {
    world.use('l');
    world.advance(.01, idle);
    assert.ok(world.frame.effects.some(effect => effect.pattern === pattern));
    world.advance(.7, idle);
    assert.equal(world.frame.player.z, start);
    assert.equal(world.frame.totalDamage, 0);
  }
  world.use('l');
  world.advance(.1, idle);
  assert.ok(world.frame.effects.some(effect => effect.pattern === 'naeling-thrust'));
  assert.ok(world.frame.player.z > start + .2);
  world.advance(.5, idle);
  assert.ok(world.frame.totalDamage > 0);
});

test('Sephir weapon contact pulls without dragging a stationary player', () => {
  const world = classWorld('세피르');
  world.use('r');
  world.advance(.36, idle);
  assert.equal(world.frame.effects.filter(effect => effect.kind === 'projectile').length, 2);
  assert.ok(world.frame.effects.some(effect => effect.curves?.length > 5 && effect.y === 2));
  assert.ok(!world.frame.effects.some(effect => effect.kind === 'hit-link'));
  world.advance(.35, idle);
  assert.ok(world.frame.effects.some(effect => effect.kind === 'hit-link' && effect.spacing === .3));
  assert.ok(world.frame.dummy.z < 1);
  world.advance(1.8, idle);
  assert.equal(world.frame.player.z, -1.5);
  assert.equal(world.frame.totalDamage, 1000);
});

test('Sephir raises the skull before linking to the target marked by the ultimate', () => {
  const world = classWorld('세피르');
  world.use('sr');
  world.advance(.39, idle);
  assert.ok(!world.frame.effects.some(effect => effect.image));
  world.advance(.01, idle);
  const skull = world.frame.effects.find(effect => effect.image);
  assert.equal(skull.y, 7);
  assert.ok(skull.image.pixels.length > 2700);
  world.advance(.1, idle);
  assert.ok(world.frame.effects.some(effect => effect.kind === 'hit-link' && effect.color === '#000000' && effect.spacing === .5));
});

test('Bellamos left-click shows its flight before contact and launches three curved shots from the endpoint', () => {
  const spell = spells['weapons:bellamos'].l;
  const world = createArenaWorld([{ input: 'l', name: '이중 어둠 투사체', cooldown: .5, spell }]);
  world.use('l');
  world.advance(.06, idle);
  assert.ok(world.frame.effects.some(effect => effect.source === 'effectlib' && effect.curves?.length));
  world.advance(.1, idle);
  const followUps = world.frame.effects.filter(effect => effect.kind === 'projectile' && effect.hitspec.gravity);
  assert.equal(followUps.length, 3);
  assert.deepEqual(followUps.map(shot => shot.hitspec.yawOffset).sort((a, b) => a - b), [-35, 0, 35]);
  assert.ok(followUps.every(shot => shot.z === world.frame.player.z + 3));
  const before = followUps[0].vector[1];
  world.advance(.05, idle);
  assert.ok(followUps[0].vector[1] < before);
});

test('Harpe cycles distinct strike effects and only the third cut reaches 6.5 blocks', () => {
  const world = classWorld('하르페');
  world.frame.dummy.z = world.frame.player.z + 6.5;
  const effects = [];
  const totals = [];
  for (let beat = 0; beat < 4; beat++) {
    world.use('l');
    world.advance(.01, idle);
    effects.push(world.frame.effects.filter(effect => effect.curves).map(effect => effect.curves[0].points).join('|'));
    totals.push(world.frame.totalDamage);
    world.use('l');
    world.advance(.64, idle);
  }
  assert.deepEqual(totals, [0, 0, 1, 1]);
  assert.equal(new Set(effects.slice(0, 3)).size, 3);
  assert.equal(effects[3], effects[0]);
});

test('Herman continues his left-click chain when a charge changes the nightmare stack', () => {
  const world = classWorld('헤르만');
  const { nightmareStages } = spells['classes:헤르만'].l;
  for (const [stack, beat] of [[0, 0], [1, 1], [2, 2], [2, 0]]) {
    if (world.frame.nightmareStacks < stack) world.use('r');
    world.use('l');
    world.advance(.01, idle);
    const pattern = world.frame.effects.find(effect => effect.curves);
    assert.deepEqual(pattern?.curves, nightmareStages[stack].combo[beat].particles[0].curves);
    world.advance(1, idle);
  }
});

test('Herman charges and spends nightmare stacks, then transports the player and struck dummy', () => {
  const world = classWorld('헤르만');
  for (let stack = 1; stack <= 3; stack++) {
    world.use('r');
    assert.equal(world.frame.nightmareStacks, stack);
    world.advance(1.01, idle);
  }
  world.use('r');
  assert.equal(world.frame.nightmareStacks, 0);
  world.advance(.22, idle);
  assert.ok(world.frame.player.z > -1.5);
  world.reset();
  world.use('sr');
  world.advance(1.99, idle);
  assert.equal(world.frame.realm, 'courtyard');
  world.advance(.01, idle);
  assert.equal(world.frame.realm, 'nightmare');
  assert.equal(world.frame.dummy.visible, true);
  assert.equal(world.frame.dummy.z, 5);
  assert.equal(world.frame.nightmareStacks, 3);
  assert.equal(world.frame.totalDamage, 20000);
  assert.match(world.frame.status, /악몽.*침묵/);
  world.advance(8, idle);
  assert.equal(world.frame.realm, 'courtyard');
  assert.equal(world.frame.player.z, -1.5);
  assert.equal(world.frame.dummy.z, 3.1);
  assert.equal(world.frame.nightmareStacks, 3);
  world.use('ss');
  world.advance(2, idle);
  assert.equal(world.frame.realm, 'nightmare');
  assert.equal(world.frame.dummy.visible, false);
});
