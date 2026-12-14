import assert from 'node:assert/strict';
import test from 'node:test';
import { createArenaWorld } from '../public/arena-game.js';
import spells from '../public/arena-spells.json' with { type: 'json' };
import sounds from '../public/arena-sounds.json' with { type: 'json' };

const idle = { forward: 0, strafe: 0, crouch: false, jump: false, yaw: 0, pitch: 0 };

function eigengarde(events = []) {
  const key = 'weapons:eigengarde';
  const slots = Object.entries(spells[key]).map(([input, spell]) => ({
    name: input, input, spell, sounds: sounds[key][input], cooldown: .6,
  }));
  return createArenaWorld(slots, event => events.push(event), undefined, key);
}

test('Eigengarde gives a half-second stun on 10% of damage events, including ordinary melee', t => {
  const world = eigengarde();
  world.frame.dummy.z = 1;
  const roll = t.mock.method(Math, 'random', () => .1);
  world.use('l');
  world.advance(.06, idle);
  assert.equal(world.frame.dummy.stunned, false);
  roll.mock.mockImplementation(() => .099);
  world.advance(.45, idle);
  world.use('l'); // Combo still cooling down.
  world.advance(.53, idle); // Melee lands at tick 11.
  assert.equal(world.frame.melee.hits, 2);
  assert.equal(world.frame.totalDamage, 3);
  assert.equal(world.frame.dummy.stunned, true);
  world.advance(.02, idle);
  assert.equal(world.frame.dummy.stunned, false);
});

test('Eigengarde third and fourth attacks play the return sweep four ticks after the overhead cut', () => {
  const events = [];
  const world = eigengarde(events);
  for (let stage = 1; stage <= 4; stage++) {
    world.use('l');
    if (stage >= 3) {
      world.advance(.74, idle);
      events.length = 0;
      world.advance(.02, idle);
      assert.ok(world.frame.effects.some(effect => effect.pattern === 'eigengarde-sweep-front'));
      assert.ok(events.some(e => e.cue?.sound === 'entity.wither.shoot' && e.cue.pitch === 1));
    }
    world.advance(.61, idle);
  }
});

test('Eigengarde dash hits corners of the moving 4-block box and respects the spell hurt timer', () => {
  const world = eigengarde();
  Object.assign(world.frame.dummy, { x: 3.9, z: 7.4 });
  world.use('r');
  world.advance(.29, idle);
  assert.equal(world.frame.totalDamage, 0);
  world.advance(.68, idle);
  assert.equal(world.frame.totalDamage, 10000);
  assert.equal(world.frame.blocked, 4);
});

test('Eigengarde gains Speed II on the dive and lands the quake at tick 27', () => {
  const world = eigengarde();
  world.use('ss');
  world.advance(.89, idle);
  assert.equal(world.frame.playerStatus, '');
  world.advance(.02, idle);
  assert.equal(world.frame.playerStatus, '신속 II');
  world.advance(.43, idle);
  assert.equal(world.frame.totalDamage, 0);
  world.advance(.02, idle);
  assert.equal(world.frame.totalDamage, 7000);
  world.advance(1, { ...idle, forward: 1 });
  assert.ok(world.frame.player.horizontalSpeed > 5);
  world.advance(3.55, idle);
  assert.equal(world.frame.playerStatus, '');
});

test('Eigengarde steps in front of its target and keeps the ten slashes anchored there', () => {
  const world = eigengarde();
  const { player, dummy } = world.frame;
  world.use('sl');
  assert.equal(player.z, dummy.z + 1.5);
  assert.ok(Math.cos(player.yaw) < -.99);
  dummy.z += 12;
  world.advance(1.76, idle);
  assert.equal(world.frame.strikes + world.frame.blocked, 10);
  assert.equal(world.frame.totalDamage, 20000);
});

test('Eigengarde shift-right leaves ten one-second pulses at the original cast position', () => {
  const world = eigengarde();
  world.frame.dummy.z = world.frame.player.z + 17;
  world.use('sr');
  world.advance(.99, { ...idle, forward: -1 });
  assert.equal(world.frame.totalDamage, 0);
  world.advance(.02, idle);
  assert.equal(world.frame.totalDamage, 10000);
  world.advance(10, idle);
  assert.equal(world.frame.strikes, 10);
  assert.equal(world.frame.totalDamage, 100000);
});
