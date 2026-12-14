import assert from 'node:assert/strict';
import test from 'node:test';
import { createArenaWorld } from '../public/arena-game.js';
import spells from '../public/arena-spells.json' with { type: 'json' };
import sounds from '../public/arena-sounds.json' with { type: 'json' };

const idle = { forward: 0, strafe: 0, crouch: false, jump: false, yaw: 0, pitch: 0 };

function practice(id) {
  const key = 'weapons:' + id;
  const events = [];
  const slots = Object.entries(spells[key]).map(([input, spell]) => ({
    input, name: input, spell, sounds: sounds[key][input], cooldown: input === 'l' ? .5 : 10,
  }));
  const world = createArenaWorld(slots, event => events.push(event), undefined, key);
  return { ...world, events };
}

test('Silvanus grants five seconds of speed on damage, with a separate 15-second cooldown', () => {
  const world = practice('silvanus');
  world.use('r');
  assert.equal(world.frame.playerStatus, '신속 II');
  world.advance(5.01, idle);
  assert.equal(world.frame.totalDamage, 10000);
  assert.equal(world.frame.playerStatus, '');
  world.use('l');
  assert.equal(world.frame.playerStatus, '');
  world.advance(10, idle);
  world.use('l');
  assert.equal(world.frame.playerStatus, '신속 II');
});

test('Silvanus waits five ticks after Shadowstep for both slash damage and sound', () => {
  const world = practice('silvanus');
  world.use('l');
  world.advance(.55, idle);
  world.use('l');
  world.advance(.55, idle);
  world.events.length = 0;
  world.use('l');
  assert.equal(world.frame.player.z, world.frame.dummy.z + 1);
  world.advance(.24, idle);
  assert.equal(world.frame.totalDamage, 4000);
  assert.ok(!world.events.some(event => event.cue?.sound === 'entity.wither.shoot'));
  world.advance(.01, idle);
  assert.equal(world.frame.totalDamage, 6000);
  assert.ok(world.events.some(event => event.cue?.sound === 'entity.wither.shoot'));
});

test('Silvanus holds the caster for five seconds while guided bolts strike', () => {
  const world = practice('silvanus');
  world.use('ss');
  world.advance(.5, idle);
  assert.ok(world.frame.dummy.stunned);
  assert.ok(world.frame.player.stunned);
  world.use('l');
  assert.equal(world.frame.totalDamage, 1);
  world.advance(4.51, idle);
  assert.equal(world.frame.totalDamage, 3);
  assert.equal(world.frame.player.stunned, false);
});

test('Silvanus ends 19 pulls with a stationary meteor and seven seconds of invulnerability', () => {
  const world = practice('silvanus');
  world.use('sr');
  assert.deepEqual(world.events.filter(e => e.type === 'hit').map(e => e.amount), [7000, 3000]);
  world.advance(3.5, idle);
  assert.equal(world.frame.totalDamage, 70000);
  assert.equal(world.frame.playerStatus, '무적');
  const anchor = world.frame.player.z;
  world.advance(1, { ...idle, forward: 1 });
  assert.equal(world.frame.totalDamage, 77000);
  assert.ok(world.frame.effects.some(e => e.source === 'effectlib' && e.z === anchor));
  assert.ok(world.frame.player.z > anchor);
  world.advance(5.99, idle);
  assert.equal(world.frame.playerStatus, '무적');
  world.advance(.02, idle);
  assert.equal(world.frame.playerStatus, '');
});

test('Dokkaebi kills trigger the leaping slash and heal once', () => {
  const world = practice('furious-dokkaebi');
  world.frame.playerHealth = 50000;
  world.frame.dummy.hp = 1;
  world.use('l');
  world.advance(.1, idle);
  assert.equal(world.frame.playerHealth, 60000);
  assert.ok(world.frame.player.z > -1.5);
  assert.equal(world.events.filter(e => e.cue?.sound === 'entity.enderdragon.flap').length, 1);
});

test('Dokkaebi heals immediately and four more times, while pushing the target away', () => {
  const world = practice('furious-dokkaebi');
  world.frame.playerHealth = 0;
  world.use('ss');
  assert.equal(world.frame.playerHealth, 20000);
  world.advance(3.99, idle);
  assert.ok(world.frame.dummy.z > 3.1);
  assert.equal(world.frame.totalDamage, 1);
  assert.equal(world.frame.playerHealth, 80000);
  world.advance(.01, idle);
  assert.equal(world.frame.playerHealth, 100000);
});

test('Dokkaebi charges in the air then advances every tick during the shielded slashes', () => {
  const world = practice('furious-dokkaebi');
  world.use('sl');
  world.advance(.55, idle);
  assert.ok(world.frame.player.stunned);
  world.advance(1.7, idle);
  assert.equal(world.frame.playerStatus, '보호막 · 무적');
  const start = world.frame.player.z;
  world.advance(.5, idle);
  assert.ok(Math.abs(world.frame.player.z - start - 10) < .01);
});
