import assert from 'node:assert/strict';
import test from 'node:test';
import { createArenaWorld, hasArenaDamage } from '../public/arena-game.js';
import spells from '../public/arena-spells.json' with { type: 'json' };
import sounds from '../public/arena-sounds.json' with { type: 'json' };

const key = 'weapons:bellamos';
const idle = { forward: 0, strafe: 0, yaw: 0, pitch: 0 };

function bellamos() {
  const events = [];
  const slots = Object.entries(spells[key]).map(([input, spell]) => ({
    input, name: input, spell, sounds: sounds[key][input], cooldown: input === 'l' ? .5 : 0,
  }));
  const world = createArenaWorld(slots, event => events.push(event), undefined, key);
  return {
    ...world, slots,
    wait: seconds => world.advance(seconds, idle),
    hits: () => events.filter(e => e.type === 'hit'),
    sounds: name => events.filter(e => e.cue?.sound === name).length,
  };
}

test('Bellamos stat-only left hit and Minecraft melee hit both land, even in the same tick', () => {
  const w = bellamos();
  w.frame.dummy.z = w.frame.player.z + 2;
  assert.ok(hasArenaDamage(spells[key].l));
  w.use('l');
  w.wait(.06);
  assert.deepEqual(w.hits().map(h => [!!h.melee, h.amount]), [[true, 1], [false, 1]]);
  assert.equal(w.frame.totalDamage, 2);
  assert.equal(w.sounds('entity.generic.explode'), 0);
  w.wait(.1);
  assert.equal(w.sounds('entity.generic.explode'), 1);
  assert.equal(w.sounds('entity.zombie.attack_door_wood'), 1);
});

test('Bellamos follow-up can hit beyond the direct shot; the other two projectiles do not bypass protection', () => {
  const w = bellamos();
  w.frame.dummy.z = w.frame.player.z + 8;
  w.use('l');
  w.wait(.16);
  assert.equal(w.frame.totalDamage, 0);
  w.wait(.16);
  assert.equal(w.frame.totalDamage, 1);
  assert.equal(w.hits()[0].name, 'l');
  assert.ok(w.frame.blocked > 0);
});

test('Bellamos right hit precedes knockback by one tick', () => {
  const w = bellamos();
  const start = w.frame.dummy.z;
  w.use('r');
  assert.equal(w.frame.totalDamage, 1);
  w.wait(.04);
  assert.equal(w.frame.dummy.z, start);
  assert.ok(w.frame.effects.some(e => e.height === 1.5));
  w.wait(.03);
  assert.ok(w.frame.dummy.z > start && w.frame.dummy.y > 0);
});

test('Bellamos acquires a target only when equipped and in range, homing independently of the aim', () => {
  const w = bellamos();
  w.frame.dummy.z = w.frame.player.z + 10.1;
  w.wait(.2);
  assert.equal(w.sounds('entity.spider.death'), 0);
  w.frame.dummy.z -= .2;
  w.advance(.15, { ...idle, yaw: Math.PI });
  assert.ok(w.frame.effects.some(e => e.hitspec?.homing && e.vector[2] > 0));
  assert.ok(w.frame.effects.some(e => e.vanillaParticle?.name === 'spell_witch'));
  w.frame.dummy.x += 2;
  w.wait(1.2);
  assert.equal(w.hits()[0].name, '어둠의 유도탄');
  assert.equal(w.sounds('entity.zombie_villager.cure'), 1);
  w.equip({ key: 'other', slots: [] });
  w.wait(5);
  assert.equal(w.frame.totalDamage, 1);
  w.equip({ key, slots: w.slots });
  w.wait(.05);
  assert.equal(w.sounds('entity.spider.death'), 2);
});

test('Bellamos invisibility survives attacks and stops at three seconds', () => {
  const w = bellamos();
  w.use('ss');
  w.use('l');
  w.wait(2.99);
  assert.equal(w.frame.player.invisible, true);
  w.wait(.01);
  assert.equal(w.frame.player.invisible, false);
});

test('Bellamos shift-left lifts and silences first, then deals one finishing hit', () => {
  const w = bellamos();
  w.use('sl');
  w.wait(1);
  assert.ok(w.frame.player.groundY > 0 && w.frame.dummy.y > 0);
  assert.equal(w.frame.status, '침묵');
  w.wait(.99);
  assert.equal(w.hits().filter(e => e.name === 'sl').length, 0);
  w.wait(.01);
  assert.deepEqual(w.hits().filter(e => e.name === 'sl').map(e => e.amount), [20000]);
});

test('Bellamos shift-right locks the caster, marks each victim for nine ticks, and pauses homing for five seconds', () => {
  const w = bellamos();
  w.use('sr');
  w.use('r');
  w.advance(.99, { ...idle, forward: 1, jump: true });
  assert.equal(w.frame.player.z, -1.5);
  assert.equal(w.frame.player.groundY, 0);
  assert.equal(w.hits().length, 1);
  w.wait(.01);
  assert.equal(w.frame.status, '침묵 · 구속');
  assert.equal(w.frame.player.stunned, false);
  w.wait(4.99);
  assert.deepEqual(w.hits().filter(h => h.name === 'sr').map(h => h.amount), Array(10).fill(5000));
  assert.equal(w.frame.blocked, 0);
  assert.equal(w.sounds('entity.spider.death'), 1);
  w.wait(.02);
  assert.equal(w.sounds('entity.spider.death'), 2);
});
