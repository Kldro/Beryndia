import assert from 'node:assert/strict';
import test from 'node:test';
import { createArenaWorld } from '../public/arena-game.js';

const idle = { forward: 0, strafe: 0, crouch: false, jump: false, yaw: 0, pitch: 0 };

function trainingWorld(sequence, events = [], spell = {}) {
  const hits = sequence.map(([delay, damage]) => ({ delay, damage, shape: 'area', range: 8 }));
  return createArenaWorld([{ input: 'l', name: '연습', cooldown: .15, spell: { hits, ...spell } }], event => events.push(event));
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
