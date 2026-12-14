import test from 'node:test';
import assert from 'node:assert/strict';
import { createArenaWorld } from '../public/arena-game.js';
import spells from '../public/arena-spells.json' with { type: 'json' };
import sounds from '../public/arena-sounds.json' with { type: 'json' };

const idle = { forward: 0, strafe: 0, crouch: false, jump: false, yaw: 0, pitch: 0 };

function sword(id, events = []) {
  const key = 'weapons:' + id;
  const slots = Object.entries(spells[key]).map(([input, spell]) => ({
    input, name: input, cooldown: .6, spell, sounds: sounds[key][input],
  }));
  return createArenaWorld(slots, event => events.push(event), undefined, key);
}

test('Beryndia shift-left stuns at cast, then rechecks the original area at tick ten', () => {
  const world = sword('beryndia-sword');
  Object.assign(world.frame.dummy, { x: 10, z: 11 });
  world.use('sl');
  world.advance(.49, { ...idle, forward: -1 });
  assert.ok(world.frame.dummy.stunned);
  assert.equal(world.frame.totalDamage, 0);
  assert.ok(world.frame.dummy.z - world.frame.player.z > 13);
  world.advance(.02, idle);
  assert.equal(world.frame.totalDamage, 30000);
  assert.ok(world.frame.effects.some(e => e.curves && e.x === 10 && e.z === 11));
  world.advance(.5, idle);
  assert.equal(world.frame.dummy.stunned, false);
});

test('Beryndia shift-right keeps Speed II for one second after invulnerability', () => {
  const world = sword('beryndia-sword');
  world.use('sr');
  world.advance(5.9, idle);
  assert.match(world.frame.playerStatus, /무적/);
  world.advance(.5, { ...idle, forward: 1 });
  assert.equal(world.frame.playerStatus, '신속 II');
  assert.ok(world.frame.player.horizontalSpeed > 5);
  world.advance(.61, idle);
  assert.equal(world.frame.playerStatus, '');
});

test('Beryndia dash starts with its trail and checks damage after five ticks', () => {
  const world = sword('beryndia-sword');
  world.use('r');
  world.advance(.24, idle);
  assert.ok(world.frame.effects.some(e => e.curves && e.z === -1.5));
  assert.equal(world.frame.totalDamage, 0);
  world.advance(.02, idle);
  assert.equal(world.frame.totalDamage, 8000);
  assert.ok(world.frame.player.z > world.frame.dummy.z);
  world.advance(.3, idle);
  assert.ok(world.frame.dummy.z > 3.1);
});

test('Solafides passive rolls on damage with a one-second cooldown and two timed cues', t => {
  const events = [];
  const world = sword('solafides', events);
  const roll = t.mock.method(Math, 'random', () => .2);
  world.use('l');
  world.advance(.61, idle);
  assert.equal(events.some(e => e.cue?.sound === 'entity.wither.shoot'), false);
  roll.mock.mockImplementation(() => .19);
  world.use('l');
  world.advance(.19, idle);
  assert.equal(world.frame.dummy.stunned, true);
  assert.equal(events.filter(e => e.cue?.sound === 'entity.wither.shoot').length, 1);
  world.advance(.22, idle);
  assert.equal(world.frame.dummy.stunned, false);
  assert.equal(events.filter(e => e.cue?.sound === 'entity.wither.shoot').length, 2);
  world.advance(.2, idle);
  world.use('l');
  world.advance(.36, idle);
  assert.equal(world.frame.totalDamage, 3);
  assert.equal(events.filter(e => e.cue?.sound === 'entity.wither.shoot').length, 3);
});

test('Solafides third strike delays both hit and sound by three ticks and shortens recovery', t => {
  t.mock.method(Math, 'random', () => .8);
  const events = [];
  const world = sword('solafides', events);
  for (let i = 0; i < 2; i++) {
    world.use('l');
    world.advance(.6, idle);
  }
  events.length = 0;
  world.use('l');
  assert.ok(Math.abs(world.cooldown('l') - .5) < .00001);
  world.advance(.14, idle);
  assert.equal(events.some(e => e.cue), false);
  assert.equal(world.frame.totalDamage, 2);
  world.advance(.02, idle);
  assert.ok(events.some(e => e.cue?.sound === 'block.end_portal.spawn'));
  assert.equal(world.frame.totalDamage, 3);
  assert.ok(world.frame.dummy.stunned);
});

test('Solafides shift-right strikes at tick 29 with a 36-direction cloud wave and stuns at tick 36', t => {
  t.mock.method(Math, 'random', () => .8);
  const world = sword('solafides');
  world.frame.dummy.hp = 400000;
  world.use('sr');
  world.advance(1.44, idle);
  assert.equal(world.frame.totalDamage, 0);
  world.advance(.02, idle);
  assert.equal(world.frame.totalDamage, 300000);
  assert.ok(world.frame.effects.some(e => e.curves?.some(c => c.perTick === 36 && c.emitDuration === 600)));
  assert.equal(world.frame.dummy.stunned, false);
  world.advance(.35, idle);
  assert.ok(world.frame.dummy.stunned);
});

test('Beryndia fourth slash clears the opener cooldown and explodes five ticks later', () => {
  const events = [];
  const world = sword('beryndia-sword', events);
  for (let n = 0; n < 3; n++) {
    world.use('l');
    world.advance(.6, idle);
  }
  world.use('l');
  assert.equal(world.cooldown('l'), 0);
  world.advance(.24, idle);
  assert.equal(events.some(e => e.cue?.sound === 'entity.generic.explode'), false);
  world.advance(.02, idle);
  assert.ok(events.some(e => e.cue?.sound === 'entity.generic.explode'));
});

test('Solafides right-click plants ten stat hits between the dash and retreat', t => {
  t.mock.method(Math, 'random', () => .8);
  const world = sword('solafides');
  const pulses = spells['weapons:solafides'].r.hits.filter(h => h.statDamage);
  assert.deepEqual(pulses.map(h => h.delay), [250, 300, 350, 400, 450, 500, 550, 600, 650, 700]);
  world.use('r');
  world.advance(.45, idle);
  const dashEnd = world.frame.player.z;
  assert.ok(dashEnd > world.frame.dummy.z);
  assert.equal(world.frame.totalDamage, 1);
  world.advance(.3, idle);
  assert.equal(world.frame.totalDamage, 2);
  assert.ok(world.frame.player.z < dashEnd);
});

test('Solafides shift-left follows a pushed target at tick 11 and attacks at tick 16', t => {
  t.mock.method(Math, 'random', () => .8);
  const world = sword('solafides');
  world.use('sl');
  world.advance(.54, idle);
  assert.equal(world.frame.player.z, -1.5);
  assert.ok(world.frame.dummy.z > 3.1);
  world.advance(.02, idle);
  assert.ok(Math.abs(world.frame.player.z - world.frame.dummy.z) <= 1.5);
  world.advance(.23, idle);
  assert.equal(world.frame.totalDamage, 0);
  world.advance(.02, idle);
  assert.equal(world.frame.totalDamage, 10000);
  assert.ok(world.frame.dummy.stunned);
});

test('Solafides double-sneak stuns the corners of a nine-block box for 30 ticks', () => {
  const world = sword('solafides');
  Object.assign(world.frame.dummy, { x: 9, z: 7.5 });
  world.use('ss');
  world.advance(1.49, idle);
  assert.equal(world.frame.totalDamage, 3000);
  assert.ok(world.frame.dummy.stunned);
  world.advance(.02, idle);
  assert.equal(world.frame.dummy.stunned, false);
});
