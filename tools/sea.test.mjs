import assert from 'node:assert/strict';
import test from 'node:test';
import { createArenaWorld } from '../public/arena-game.js';
import spells from '../public/arena-spells.json' with { type: 'json' };
import sounds from '../public/arena-sounds.json' with { type: 'json' };

const idle = { forward: 0, strafe: 0, crouch: false, jump: false, yaw: 0, pitch: 0 };

function arena(id, input) {
  const key = 'weapons:' + id;
  const events = [];
  const world = createArenaWorld([{
    input, name: input, spell: spells[key][input], sounds: sounds[key][input],
    cooldown: id === 'sea-axe' ? .6 : .5,
  }], event => events.push(event));
  return {
    frame: world.frame,
    cast: () => world.use(input),
    wait: seconds => world.advance(seconds, idle),
    cues: () => events.filter(e => e.type === 'sound').map(e => e.cue.sound),
    hits: () => events.filter(e => e.type === 'hit'),
  };
}

test('Sea Axe separates melee from the opening lift, fixes the water field at cast, then slams at tick 15', () => {
  const { frame, cast, wait, cues, hits } = arena('sea-axe', 'l');
  frame.player.z = frame.dummy.z - 2;
  cast();
  wait(.1);
  assert.deepEqual(hits().map(hit => [Boolean(hit.melee), hit.amount]), [[false, 1], [true, 1]]);
  assert.ok(frame.dummy.y > 0);
  wait(1.4);
  frame.player.z = -1.5;
  cast();
  wait(.05);
  const field = frame.player.z + 6;
  assert.ok(frame.effects.some(p => p.curves && p.z === field));
  assert.ok(cues().includes('entity.illusion_illager.prepare_blindness'));
  frame.player.z = -5;
  frame.dummy.z = field + 8.9;
  wait(.9);
  assert.equal(frame.totalDamage, 2);
  wait(.05);
  assert.equal(frame.totalDamage, 12);
  assert.ok(cues().includes('entity.endereye.death'));
  wait(1);
  assert.equal(frame.totalDamage, 32);
  wait(.6); // Let the last water pulse's hurt timer expire.
  frame.dummy.z = frame.player.z + 5.5;
  cast();
  assert.ok(cues().includes('entity.zombie.attack_iron_door'));
  wait(.7);
  assert.equal(frame.totalDamage, 32);
  wait(.05);
  assert.equal(frame.totalDamage, 33);
  assert.ok(cues().includes('entity.player.breath'));
});

test('Sea Axe sequences four claw strikes and sends pairs of homing shots after the pull', () => {
  const claws = arena('sea-axe', 'r');
  claws.cast();
  claws.wait(1.5);
  assert.deepEqual(claws.hits().map(hit => hit.amount), [10, 10, 10, 10]);
  const pull = arena('sea-axe', 'ss');
  pull.cast();
  pull.wait(.25);
  assert.ok(pull.frame.dummy.z < 3.1 && pull.frame.dummy.y > 0);
  assert.ok(pull.frame.effects.some(effect => effect.followTarget));
  pull.wait(1.5);
  assert.equal(pull.hits()[0].amount, 10);
  assert.ok(pull.hits().some(hit => hit.amount === 1));
  assert.equal(pull.cues().filter(sound => sound === 'entity.squid.hurt').length, 15);
  const miss = arena('sea-axe', 'ss');
  miss.cast();
  miss.frame.dummy.visible = false;
  miss.wait(1.7);
  assert.ok(!miss.cues().includes('entity.squid.hurt'));
});

test('Sea Axe whirl starts after one second, the fixed field deals eleven one-second pulses', () => {
  const whirl = arena('sea-axe', 'sl');
  whirl.cast();
  whirl.wait(.95);
  assert.equal(whirl.frame.totalDamage, 10);
  whirl.wait(.05);
  assert.equal(whirl.frame.totalDamage, 11);
  const field = arena('sea-axe', 'sr');
  field.frame.dummy.hp = field.frame.dummy.maxHp = 200000;
  field.cast();
  field.wait(11);
  assert.equal(field.frame.totalDamage, 110000);
  assert.equal(field.hits().length, 11);
});

test('Abyss Spear fourth swing dashes on nine ticks, then finishes with a separate strike and sound', () => {
  const { cast, wait, cues, frame } = arena('abyss-spear', 'l');
  for (let stage = 1; stage <= 3; stage++) {
    cast();
    wait(.55);
    assert.equal(frame.totalDamage, stage);
    assert.equal(frame.player.z, -1.5);
  }
  cast();
  wait(.4);
  assert.ok(Math.abs(frame.player.z - 14.5) < .001);
  assert.equal(cues().filter(sound => sound === 'entity.blaze.hurt').length, 3 + 9);
  assert.ok(!cues().includes('entity.wither.shoot'));
  frame.dummy.z = frame.player.z + 4;
  wait(.2);
  assert.equal(frame.totalDamage, 5);
  assert.ok(cues().includes('entity.wither.shoot'));
});

test('Abyss Spear thrust fans out in eight directions, jumps on tick 20, drops on tick 24 and hits on tick 26', () => {
  const { cast, wait, frame } = arena('abyss-spear', 'r');
  cast();
  assert.equal(frame.totalDamage, 3000);
  assert.equal(frame.dummy.stunned, true);
  wait(.5);
  assert.equal(frame.totalDamage, 6000);
  const angles = frame.effects.filter(p => p.image).map(p => Math.round(p.yaw * 180 / Math.PI));
  assert.deepEqual(angles, [0, -90, 90, 180, -125, -45, 45, 125]);
  wait(.7);
  assert.ok(frame.plunging);
  const peak = frame.player.groundY;
  assert.ok(peak > 0 && frame.player.z > -1.5);
  assert.equal(frame.dummy.stunned, false);
  wait(.05);
  assert.ok(frame.player.groundY < peak);
  assert.equal(frame.totalDamage, 6000);
  wait(.05);
  assert.equal(frame.totalDamage, 9000);
  assert.equal(frame.dummy.stunned, true);
  wait(1);
  assert.equal(frame.dummy.stunned, false);
});

test('Abyss Spear wave hits before dashing and lifting, double crouch blinds and silences for five seconds', () => {
  const wave = arena('abyss-spear', 'sl');
  wave.cast();
  assert.equal(wave.frame.totalDamage, 6000);
  wave.wait(.05);
  assert.equal(wave.frame.player.z, -1.5);
  assert.equal(wave.frame.dummy.y, 0);
  wave.wait(.05);
  assert.ok(wave.frame.player.z > 0 && wave.frame.dummy.y > 0);
  wave.wait(3);
  assert.equal(wave.cues().filter(sound => sound === 'entity.generic.swim').length, 13);
  const silence = arena('abyss-spear', 'ss');
  silence.cast();
  assert.equal(silence.frame.status, '침묵 · 실명');
  silence.wait(5);
  assert.equal(silence.frame.status, '');
});

test('Abyss Spear descends over the field and pulls toward its center before the twelve defined hits', () => {
  const { cast, wait, frame, hits } = arena('abyss-spear', 'sr');
  frame.dummy.hp = frame.dummy.maxHp = 200000;
  cast();
  wait(.1);
  const first = frame.effects.find(p => p.image);
  assert.equal(first.z, frame.player.z + 6);
  wait(.2);
  const second = frame.effects.filter(p => p.image).at(-1);
  assert.ok(Math.abs(first.y - second.y - .7) < .001);
  assert.ok(frame.dummy.z > 3.1);
  wait(.9);
  assert.equal(frame.totalDamage, 0);
  wait(.05);
  assert.equal(frame.totalDamage, 10000);
  wait(8.25);
  assert.equal(hits().length, 12);
  assert.equal(frame.totalDamage, 120000);
});
