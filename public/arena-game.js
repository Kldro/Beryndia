const dummyHealth = 100000;
const dummyRadius = 0.56;
const eyeHeight = 1.62;
const ticksPerSecond = 20;
const protectionTicks = 10;
const maximumStep = .01;
const timeTolerance = 1e-7;
const meleeReach = 3;
const gravityPerTick = .08;
const verticalDrag = .98;
const jumpVelocity = .42;
const footstepDistance = 1.55;
const groundMovementDrag = .546;
const airMovementDrag = .91;
const velocityPacketLimit = 3.9;
const minimumHorizontalVelocity = .003;
const degrees = Math.PI / 180;
const movementBounds = { courtyard: [10.65, -4.65, 20.65], nightmare: [20, -11, 32] };
const terminalLeapVelocity = -gravityPerTick * verticalDrag / (1 - verticalDrag);
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
export const arenaMovementSounds = { step: 'block.stone.step', landing: 'entity.player.small_fall' };
export const arenaHitSounds = {
  normal: 'arena.melee.normal', critical: 'arena.melee.critical', blocked: 'arena.melee.blocked', hurt: 'entity.generic.hurt',
};

function direction(yaw, pitch = 0) {
  return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
}

function unitVector(vector, fallback) {
  const length = Math.hypot(...vector);
  return length > timeTolerance ? vector.map(component => component / length) : fallback;
}

function inAim(origin, target, radius, range, vector) {
  const offset = [target.x - origin.x, target.y - origin.y, target.z - origin.z];
  const along = offset[0] * vector[0] + offset[1] * vector[1] + offset[2] * vector[2];
  if (along < -radius || along > range + radius) return false;
  const closest = clamp(along, 0, range);
  return Math.hypot(...offset.map((value, index) => value - vector[index] * closest)) <= radius;
}

function segmentEntry(origin, vector, reach, bounds) {
  const position = [origin.x, origin.y, origin.z];
  let enter = 0;
  let exit = reach;
  for (let axis = 0; axis < 3; axis++) {
    const [low, high] = bounds[axis];
    const coordinate = position[axis];
    const component = vector[axis];
    if (Math.abs(component) < timeTolerance) {
      if (coordinate < low || coordinate > high) return;
      continue;
    }
    const front = (low - coordinate) / component;
    const back = (high - coordinate) / component;
    enter = Math.max(enter, Math.min(front, back));
    exit = Math.min(exit, Math.max(front, back));
    if (enter > exit + timeTolerance) return;
  }
  return enter;
}

function meleeContact(origin, dummy, vector) {
  const bounds = [[dummy.x - .37, dummy.x + .37], [dummy.y + .08, dummy.y + 1.8], [dummy.z - .32, dummy.z + .32]];
  const enter = segmentEntry(origin, vector, meleeReach, bounds);
  if (enter === undefined) return;
  return { x: origin.x + enter * vector[0], y: origin.y + enter * vector[1], z: origin.z + enter * vector[2] };
}

const courtyardSpellSurfaces = [
  [[-12.1, 12.1], [-1, 0], [-6.03, 22.5]],
  [[-13, -12.1], [0, 2.46], [-6.5, 22.5]],
  [[12.1, 13], [0, 2.46], [-6.5, 22.5]],
  [[-12.88, 12.88], [0, 2.3], [-6.58, -6.03]],
  [[-6.6, -2.38], [0, 4.92], [21.6, 22.8]],
  [[2.38, 6.6], [0, 4.92], [21.6, 22.8]],
  [[-6.67, 6.67], [5.02, 5.84], [21.46, 22.92]],
];

function aimAtCourtyard(origin, vector, range) {
  let nearest = Infinity;
  for (const bounds of courtyardSpellSurfaces) {
    const contact = segmentEntry(origin, vector, range, bounds);
    if (contact !== undefined && contact < nearest) nearest = contact;
  }
  if (!Number.isFinite(nearest)) return;
  return {
    x: origin.x + vector[0] * nearest,
    y: Math.max(0, origin.y + vector[1] * nearest),
    z: origin.z + vector[2] * nearest,
  };
}

function leapPosition(leap, now) {
  const ticks = Math.max(0, (now - leap.at) * ticksPerSecond);
  const whole = Math.floor(ticks + timeTolerance);
  const partial = Math.max(0, ticks - whole);
  const drag = verticalDrag ** whole;
  const lift = leap.velocity - terminalLeapVelocity;
  const velocity = terminalLeapVelocity + lift * drag;
  return {
    height: leap.height + terminalLeapVelocity * whole + lift * (1 - drag) / (1 - verticalDrag) + velocity * partial,
    speed: velocity * ticksPerSecond,
  };
}

export function hasArenaDamage(spell) {
  const damaging = hit => hit.damage > 0 || hit.statDamage || hit.landing?.hits?.some(damaging)
    || hit.flight?.hits?.some(damaging) || hit.followUp?.hits?.some(damaging)
    || hit.launchAtTarget?.damage > 0 || hit.nightmare?.damage > 0;
  return Boolean(spell?.hits?.some(damaging) || spell?.onLandingHits?.some(damaging) || spell?.recall?.damageByStack.length
    || spell?.combo?.some(stage => stage.hits?.some(damaging)));
}

function heldWeapon({ key, slots, meleeProfile }) {
  const maxEnergy = slots.find(slot => slot.spell?.energyLimit)?.spell.energyLimit || 0;
  const speed = meleeProfile?.speed;
  return {
    passives: slots.find(slot => slot.input === 'l')?.spell,
    key, commands: new Map(slots.map(slot => [slot.input, slot])), readyAt: new Map(), combos: new Map(),
    canHeal: slots.some(slot => slot.spell?.healMode), energy: maxEnergy, maxEnergy,
    meleeSpeed: Number.isFinite(speed) && speed > 0 ? speed : 4,
  };
}

export function createArenaWorld(slots, onEvent = () => {}, meleeProfile, initialKey = '', options) {
  const item = { key: initialKey, slots, meleeProfile };
  return options?.opponent ? createArenaDuel(item, onEvent, options) : buildArenaWorld(item, onEvent);
}

function buildArenaWorld({ key: initialKey, slots, meleeProfile }, onEvent, battle) {
  let held = heldWeapon({ key: initialKey, slots, meleeProfile });
  const weapons = new Map([[held.key, held]]);
  const defaultStatusKey = Symbol();
  const personalStatuses = new Map();
  const incomingStatuses = new Map();
  const dummyMarks = new Map();
  const dummyStatuses = new Map();
  const startingPose = {
    x: 0, y: eyeHeight, z: -1.5, yaw: 0, pitch: 0, groundY: 0, gait: 0,
    moving: false, crouch: false, sprinting: false, grounded: true, horizontalSpeed: 0, verticalSpeed: 0, landingStrength: 0,
  };
  Object.assign(startingPose, battle?.spawn);
  const player = { ...startingPose };
  const oldPose = { ...player };
  const dummyStart = { x: 0, y: 0, z: 3.1, yaw: 0, pitch: 0 };
  const targetHp = battle?.targetStats.maxHp ?? dummyHealth;
  const startingHealth = battle?.stats.maxHp ?? (held.canHeal ? 70000 : dummyHealth);
  const dummy = { ...dummyStart, hp: targetHp, maxHp: targetHp, hit: 0, visible: true, stunned: false, suspended: false };
  const melee = { strength: 1, inReach: false, canCrit: false, hits: 0 };
  const frame = { player, dummy, melee, effects: [], swing: 0, now: 0, totalDamage: 0, strikes: 0, blocked: 0, protection: 0,
    status: '', playerStatus: '', marks: 0, view: 'first', plunging: false, swingStyle: 'sweep',
    realm: 'courtyard', nightmareStacks: 0, nightmareRemaining: 0,
    mode: 'combat', healing: 0, playerHealth: startingHealth, energy: held.maxEnergy, weaponKey: held.key };
  const hits = [];
  const motions = [];
  const selfStatuses = [];
  const pendingWarps = [];
  const effects = [];
  const emitters = [];
  const pendingEmitters = [];
  const projectiles = [];
  const pendingSounds = [];
  const realmTransfers = [];
  let playerReturn;
  let dummyReturn;
  let combatHealth = dummyHealth;
  let combatRespawnAt = 0;
  let allyHealth = 40000;
  let modeReadyAt = 0;
  let height = 0;
  let jumpSpeed = 0;
  let velocityX = 0;
  let velocityZ = 0;
  let dummyMovement;
  let dummyLeap;
  let suspendedUntil = 0;
  let distanceToStep = footstepDistance;
  let swingAt = -1;
  let spellMovement;
  let landing;
  let targetReturnsAt = 0;
  let recall;
  const spellProtection = { until: 0, damage: 0 };
  const meleeProtection = { until: 0, damage: 0 };
  let lastMeleeTick = -Infinity;
  let lastDummyHurtTick = -Infinity;
  let stepDebt = 0;
  let pendingJump = false;
  let leap;

  function equip(item) {
    if (!item?.key || !Array.isArray(item.slots)) return false;
    if (held.key === item.key) return true;
    if (frame.mode === 'healing') changeMode('combat');
    held.energy = frame.energy;
    if (!weapons.has(item.key)) weapons.set(item.key, heldWeapon(item));
    held = weapons.get(item.key);
    frame.energy = held.energy;
    frame.weaponKey = held.key;
    updateMelee();
    return true;
  }

  function reset() {
    Object.assign(player, startingPose);
    Object.assign(oldPose, startingPose);
    Object.assign(melee, { strength: 1, inReach: false, canCrit: false, hits: 0 });
    Object.assign(dummy, dummyStart, { hp: targetHp, hit: 0, visible: true });
    Object.assign(frame, { now: 0, swing: 0, totalDamage: 0, strikes: 0, blocked: 0, protection: 0,
      status: '', playerStatus: '', marks: 0, plunging: false, swingStyle: 'sweep',
      realm: 'courtyard', nightmareStacks: 0, nightmareRemaining: 0,
      mode: 'combat', healing: 0, playerHealth: battle ? startingHealth : held.canHeal ? 70000 : dummyHealth, energy: held.maxEnergy });
    frame.effects.length = 0;
    for (const weapon of weapons.values()) {
      weapon.readyAt.clear();
      weapon.combos.clear();
      weapon.energy = weapon.maxEnergy;
    }
    personalStatuses.clear();
    incomingStatuses.clear();
    updatePlayerStatus();
    dummyMarks.clear();
    dummyStatuses.clear();
    hits.length = motions.length = selfStatuses.length = projectiles.length = effects.length = pendingSounds.length = 0;
    pendingWarps.length = emitters.length = pendingEmitters.length = realmTransfers.length = 0;
    playerReturn = dummyReturn = undefined;
    combatHealth = dummyHealth;
    combatRespawnAt = 0;
    allyHealth = 40000;
    modeReadyAt = 0;
    height = jumpSpeed = velocityX = velocityZ = targetReturnsAt = 0;
    clearHitProtection();
    dummyMovement = dummyLeap = undefined;
    suspendedUntil = 0;
    dummy.stunned = dummy.suspended = false;
    distanceToStep = footstepDistance;
    stepDebt = 0;
    pendingJump = false;
    lastMeleeTick = -Infinity;
    swingAt = -1;
    spellMovement = landing = recall = leap = undefined;
    updateMelee();
  }

  function move(x, z) {
    const [edge, near, far] = movementBounds[frame.realm];
    player.x = clamp(x, -edge, edge);
    player.z = clamp(z, near, far);
  }

  function relocate(destination, variant = 'blink') {
    const from = { ...player };
    if (Number.isFinite(destination.y)) {
      const eyeOffset = player.y - player.groundY;
      height = player.groundY = Math.max(0, destination.y);
      jumpSpeed = player.verticalSpeed = 0;
      player.y = height + eyeOffset;
      player.grounded = height === 0;
      leap = height > 0 ? { height, velocity: 0, at: frame.now } : undefined;
      landing = undefined;
      frame.plunging = false;
    }
    move(destination.x, destination.z);
    player.yaw = (destination.yaw ?? player.yaw) % (2 * Math.PI);
    player.pitch = clamp(destination.pitch ?? player.pitch, -1.42, 1.42);
    velocityX = velocityZ = player.horizontalSpeed = 0;
    player.moving = false;
    spellMovement = undefined;
    distanceToStep = footstepDistance;
    Object.assign(oldPose, player);
    updateMelee();
    const moved = Math.hypot(player.x - from.x, player.y - from.y, player.z - from.z) > timeTolerance;
    if (moved && variant !== 'realm') {
      for (const [phase, pose] of [['departure', from], ['arrival', player]]) {
        if (effects.length >= 30) effects.shift();
        effects.push({ kind: 'warp-echo', realm: frame.realm, phase, variant, x: pose.x, y: pose.groundY + .04, z: pose.z, yaw: pose.yaw,
          duration: .36, life: 1, expires: frame.now + .36 });
      }
      if (destination.traceColor) {
        if (effects.length >= 30) effects.shift();
        effects.push({ kind: 'warp-path', realm: frame.realm, x: from.x, y: from.groundY + 1, z: from.z,
          end: { x: player.x, y: player.groundY + 1, z: player.z }, color: destination.traceColor,
          duration: .23, life: 1, expires: frame.now + .23 });
      }
    }
    if (moved || player.yaw !== from.yaw || player.pitch !== from.pitch || variant === 'realm') {
      onEvent({ type: 'warp', variant, from, to: { ...player } });
    }
  }

  function sideOfTarget(destination) {
    const front = (destination.x - dummy.x) * Math.sin(dummy.yaw) + (destination.z - dummy.z) * Math.cos(dummy.yaw);
    return front < -.01 ? 'behind' : front > .01 ? 'front' : 'blink';
  }

  function targetedDestination(rule) {
    const facingTarget = rule.kind === 'shadowstep';
    const [forward, up, left] = rule.offset ?? (facingTarget ? [-1, 0, 0] : [0, .1, 0]);
    const yaw = facingTarget ? dummy.yaw : player.yaw;
    const [dx, dy, dz] = direction(yaw, facingTarget ? 0 : player.pitch);
    return {
      x: dummy.x + dx * forward - Math.cos(yaw) * left,
      y: dummy.y + dy * forward + up,
      z: dummy.z + dz * forward + Math.sin(yaw) * left,
      yaw: yaw - (rule.yaw || 0) * degrees,
      pitch: (facingTarget ? 0 : player.pitch) + (rule.pitch || 0) * degrees * (facingTarget ? -1 : 1),
      traceColor: rule.traceColor,
    };
  }

  function destinationIsOpen({ x, y, z }) {
    const [edge, near, far] = movementBounds[frame.realm];
    return y >= 0 && Math.abs(x) <= edge && z >= near && z <= far;
  }

  function performWarp(rule, slot, cast) {
    if ((cast.realm && cast.realm !== frame.realm) || (cast.mode && cast.mode !== frame.mode)) return;
    if (rule.point) {
      relocate(rule.point, rule.variant);
    } else {
      if (!dummy.visible || dummy.hp <= 0) return;
      if (rule.reacquireRange && !aimAtDummy(player, dummyRadius, rule.reacquireRange, direction(player.yaw, player.pitch))) return;
      if (rule.kind === 'swap') {
        const { x, y, z, yaw, pitch } = dummy;
        moveTargetTo({ x: player.x, y: player.groundY, z: player.z, yaw: player.yaw, pitch: player.pitch }, frame.realm);
        dummyMovement = undefined;
        dummyLeap = dummy.y > 0 ? { height: dummy.y, velocity: 0, at: frame.now } : undefined;
        relocate({ x, y, z, yaw, pitch }, 'swap');
        playPhase(slot, cast, 'impact');
      } else {
        const destination = targetedDestination(rule);
        if (!destinationIsOpen(destination)) {
          onEvent({ type: 'warp-blocked', name: slot.name });
          return;
        }
        relocate(destination, sideOfTarget(destination));
      }
    }
    cast.yaw = player.yaw;
    cast.pitch = player.pitch;
    playPhase(slot, cast, 'blink', player);
  }

  function queueWarp(rule, slot, cast) {
    if (rule.delay > 0) {
      pendingWarps.push({ rule, slot, cast, at: frame.now + rule.delay / 1000 });
      pendingWarps.sort((first, second) => first.at - second.at);
    } else performWarp(rule, slot, cast);
  }

  function targetPoint() {
    return { x: dummy.x, y: dummy.y + 1.04, z: dummy.z };
  }

  function aimAtDummy(origin, radius, range, vector) {
    return dummy.visible && [.48, 1.04, 1.56].some(y => inAim(origin, { x: dummy.x, y: dummy.y + y, z: dummy.z }, radius, range, vector));
  }

  function fx(kind, position, radius, color, duration, yaw = player.yaw, theme) {
    if (effects.length >= 30) effects.shift();
    const lifetime = theme?.duration ? clamp(theme.duration, duration, 1.45) : duration;
    effects.push({ kind, ...position, realm: frame.realm, yaw, radius: theme?.radius ?? radius, color: theme?.color || color,
      secondary: theme?.secondary, style: theme?.style, duration: lifetime, expires: frame.now + lifetime, life: 1 });
  }

  function positionEmitter(effect, anchor, yaw, pitch) {
    const [dx, dy, dz] = direction(yaw, effect.flatAim ? 0 : pitch);
    const { side, forward, height, ground } = effect;
    Object.assign(effect, {
      x: anchor.x + dx * forward + Math.cos(yaw) * side,
      z: anchor.z + dz * forward - Math.sin(yaw) * side,
      y: ground ? height : (anchor === player ? anchor.groundY : anchor.y) + height + dy * forward,
      yaw, pitch,
    });
  }

  function emit(particle, cast, status) {
    if (cast.realm && cast.realm !== frame.realm) return;
    if (particle.buff) {
      status = activePersonalStatus(particle.buff);
      if (!status) return;
    }
    if (status && personalStatuses.get(status.key) !== status) return;
    const fixed = particle.center === 'field';
    const base = fixed ? cast.field : particle.center === 'cast' ? cast.feet
      : particle.center === 'target' ? dummy : cast.origin || player;
    if (!base || !(particle.duration > 0)) return;
    const duration = particle.duration / 1000;
    const facing = fixed && Number.isFinite(base.yaw) ? base : cast;
    const { yaw, pitch } = !fixed && particle.liveAim ? player : facing;
    const effect = { kind: 'particles', realm: cast.realm || frame.realm, pattern: particle.pattern,
      vanillaParticle: particle.vanillaParticle, curves: particle.curves, image: particle.image, mirrored: particle.mirrored,
      source: particle.source, follow: !fixed && particle.follow, followTarget: particle.follow && particle.center === 'target',
      forward: particle.forwardOffset || 0, side: particle.sideOffset || 0, height: particle.height || 0,
      ground: particle.ground, flatAim: particle.flatAim, duration, expires: frame.now + duration, life: 1, status };
    positionEmitter(effect, base, yaw + (particle.yawOffset || 0) * degrees, pitch);
    if (emitters.length >= 40) emitters.shift();
    emitters.push(effect);
  }

  function scheduleEmitters(particles, cast, initialDelay = 0, status) {
    for (const particle of particles || []) {
      const count = particle.repeat?.count || 1;
      for (let turn = 0; turn < count; turn++) {
        const delay = initialDelay + (particle.delay || 0) + turn * (particle.repeat?.interval || 0);
        for (const yawOffset of particle.yawOffsets || [particle.yawOffset]) {
          const pulse = particle.yawOffsets || particle.heightStep
            ? { ...particle, yawOffset, height: (particle.height || 0) + turn * (particle.heightStep || 0) }
            : particle;
          if (delay > 0) pendingEmitters.push({ particle: pulse, cast, status, at: frame.now + delay / 1000 });
          else emit(pulse, cast, status);
        }
      }
    }
    pendingEmitters.sort((first, second) => first.at - second.at);
  }

  function tickAt(time) {
    return Math.floor((time + timeTolerance) * ticksPerSecond);
  }

  function playCue(sound, volume = .8, pitch = 1, position) {
    let pan = 0;
    if (position) {
      const dx = position.x - player.x;
      const dz = position.z - player.z;
      pan = (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / Math.max(2, Math.hypot(dx, dz));
    }
    const cue = { sound, volume, pitch, pan };
    onEvent(battle ? { type: 'sound', cue, position: { ...(position || player) } } : { type: 'sound', cue });
  }

  function playPhase(slot, cast, phase, position = phase === 'impact' ? dummy : undefined) {
    if (!slot.sounds?.length) return;
    cast.soundPhases ??= new Set();
    if (cast.soundPhases.has(phase)) return;
    cast.soundPhases.add(phase);
    for (const cue of slot.sounds) {
      if (cue.phase !== phase) continue;
      const fieldCast = cue.center === 'field' ? cast : undefined;
      if (cue.delay > 0) pendingSounds.push({ cue, position, fieldCast, at: frame.now + cue.delay / 1000 });
      else playCue(cue.sound, cue.volume, cue.pitch, fieldCast ? fieldCast.field : position);
    }
    pendingSounds.sort((first, second) => first.at - second.at);
  }

  function clearHitProtection() {
    spellProtection.until = spellProtection.damage = meleeProtection.until = meleeProtection.damage = 0;
    lastDummyHurtTick = -Infinity;
  }

  // Passive cooldowns belong to the equipped item and survive inventory swaps.
  function triggerPassive(spell, fromDamage = false) {
    if (!spell || frame.mode !== 'combat' || held.readyAt.get(spell) > frame.now + timeTolerance) return;
    if (spell.deniesBuff?.some(activePersonalStatus)) return;
    if (spell.chance !== undefined && Math.random() >= spell.chance) return;
    const source = { name: spell.name, spell, passive: true, fromDamage };
    castSpell('passive', { key: spell, source });
  }

  function damage(hitspec, slot, time = frame.now) {
    if (dummy.hp <= 0) return;
    // Stat-only Pain spells still submit a server damage event. The dummy uses one unit for that hit.
    let incoming = hitspec.statDamage ? (hitspec.damage || 0) + 1 : hitspec.damage;
    if (battle && !hitspec.melee && incoming > 0) {
      incoming += battle.stats.attack;
      if (battle.random() < battle.stats.criticalChance) incoming *= 1.5;
    }
    if (battle && incoming > 0) incoming *= battle.targetDefense(hitspec.melee);
    const tick = tickAt(time);
    const protection = hitspec.melee ? meleeProtection : spellProtection;
    const protectedHit = tick < protection.until;
    // Melee and spells each have their own hurt timer, which only accepts an increase for the first 10 ticks.
    const amount = protectedHit ? Math.max(0, incoming - protection.damage) : incoming;
    if (amount > 0) {
      if (!protectedHit) protection.until = tick + protectionTicks;
      protection.damage = incoming;
      const dealt = battle ? Math.min(dummy.hp, amount) : amount;
      dummy.hp = Math.max(0, dummy.hp - dealt);
      if (!protectedHit) {
        dummy.hit = 1;
        if (tick !== lastDummyHurtTick) {
          lastDummyHurtTick = tick;
          playCue(arenaHitSounds.hurt, .75, 1, dummy);
        }
      }
      frame.totalDamage += dealt;
      frame.strikes += 1;
      if (hitspec.melee) melee.hits += 1;
      for (const [key, status] of personalStatuses) {
        if (status.endsOnDamageDealt) clearPersonalStatus(key);
        if (!status.onDamage || status.expires <= frame.now || !dummy.hp) continue;
        clearPersonalStatus(key);
        const origin = { x: dummy.x, y: dummy.y, z: dummy.z };
        scheduleHits(status.onDamage, { name: status.label }, { yaw: player.yaw, pitch: player.pitch,
          origin, feet: origin, field: origin, connected: new Set([0]) });
      }
      if (hitspec.visual !== false && !hitspec.particleTrail && !hitspec.vanillaParticle) {
        fx('ring', { x: dummy.x, y: .09, z: dummy.z }, .82, '#ffb77c', .33);
      }
      if (recall && frame.now >= recall.nextMark) {
        frame.marks = Math.min(frame.marks + 1, recall.rule.damageByStack.length);
        recall.nextMark = frame.now + recall.rule.stackLock / 1000;
      }
      if (!dummy.hp) {
        if (!battle) targetReturnsAt = frame.now + 2.5;
        frame.marks = 0;
      }
      onEvent({ type: 'hit', name: slot.name, amount: dealt, hp: dummy.hp, partial: protectedHit,
        melee: hitspec.melee, critical: hitspec.critical });
      if (hitspec.melee) playCue(hitspec.critical ? arenaHitSounds.critical : arenaHitSounds.normal);
      if (!slot.passive) {
        const killed = !dummy.hp;
        triggerPassive(held.passives?.onDamagePassive, true);
        if (killed) triggerPassive(held.passives?.onKillPassive, true);
      }
    } else if (incoming > 0) {
      frame.blocked += 1;
      onEvent({ type: 'blocked', name: slot.name, remainingTicks: protection.until - tick, melee: hitspec.melee });
      if (hitspec.melee) playCue(arenaHitSounds.blocked, .5);
    }
  }

  function applyDummyStatus(status) {
    if (!status?.label || !(status.ms > 0) || status.target === 'self' || dummy.hp <= 0) return;
    const expires = frame.now + status.ms / 1000;
    dummyStatuses.set(status.label, { ...status, expires: Math.max(dummyStatuses.get(status.label)?.expires || 0, expires) });
    battle?.targetImpact(status);
    if (status.suspend) {
      suspendedUntil = Math.max(suspendedUntil, expires);
      dummy.suspended = true;
      dummyLeap = undefined;
    }
    updateDummyStatus();
  }

  function updateDummyStatus() {
    for (const [label, status] of dummyStatuses) if (status.expires <= frame.now + timeTolerance) dummyStatuses.delete(label);
    frame.status = [...dummyStatuses.keys()].join(' · ');
    dummy.stunned = [...dummyStatuses.values()].some(status => status.stun || status.label.includes('기절'));
  }

  function updateMelee() {
    melee.strength = clamp((tickAt(frame.now) - lastMeleeTick + .5) * held.meleeSpeed / ticksPerSecond, 0, 1);
    const vector = direction(player.yaw, player.pitch);
    const contact = dummy.visible && dummy.hp > 0 ? meleeContact(player, dummy, vector) : undefined;
    melee.inReach = Boolean(contact);
    melee.canCrit = melee.inReach && height > .02 && jumpSpeed < 0 && !player.sprinting && melee.strength > .9;
    return contact;
  }

  function useMelee() {
    const contact = updateMelee();
    if (!contact) return false;
    const critical = melee.canCrit;
    const tick = tickAt(frame.now);
    lastMeleeTick = tick;
    swing('sweep');
    const hit = { damage: 1, melee: true, critical };
    const slot = { name: critical ? '점프 크리티컬' : '일반 평타' };
    const cast = { contact, yaw: player.yaw, mode: frame.mode, realm: frame.realm };
    if (critical) fire(hit, slot, cast, 0);
    else {
      hits.push({ hit, slot, cast, index: 0, at: (tick + 1) / ticksPerSecond });
      hits.sort((first, second) => first.at - second.at);
    }
    updateMelee();
    return true;
  }

  function swing(style) {
    swingAt = frame.now;
    frame.swingStyle = style;
  }

  function setDummyVelocity(x, z, vertical) {
    const vx = clamp(x, -velocityPacketLimit, velocityPacketLimit);
    const vz = clamp(z, -velocityPacketLimit, velocityPacketLimit);
    if (battle) {
      battle.targetForce(vx, vz, vertical);
      return;
    }
    dummyMovement = vx || vz ? { x: vx, z: vz, ticks: 0 } : undefined;
    if (Number.isFinite(vertical)) {
      const velocity = clamp(vertical, -velocityPacketLimit, velocityPacketLimit);
      dummyLeap = dummy.y > 0 || velocity > 0 ? { height: dummy.y, velocity, at: frame.now } : undefined;
    }
  }

  function applyForce(origin, { radius, speed, yScale = 0, maxVertical = Infinity, vertical }) {
    const dx = dummy.x - origin.x;
    const dz = dummy.z - origin.z;
    const dy = dummy.y - origin.y;
    const distance = Math.hypot(dx, dy, dz);
    if (!dummy.visible || dummy.hp <= 0 || distance > radius) return;
    const scale = distance > timeTolerance ? speed / ticksPerSecond / distance : 0;
    const lift = Math.min(maxVertical, vertical ?? dy * scale * yScale);
    setDummyVelocity(dx * scale, dz * scale, lift);
  }

  function tossDummy({ horizontal = 0, vertical }, origin = player) {
    const dx = dummy.x - origin.x;
    const dz = dummy.z - origin.z;
    const scale = horizontal / (Math.hypot(dx, dz) || 1);
    setDummyVelocity(dx * scale, dz * scale, vertical);
  }

  function forceAfterContact(rule, slot, cast) {
    if (!rule || dummy.hp <= 0) return;
    if (rule.delay > 0) {
      const impact = { delay: rule.delay, targetFromHit: 0, damage: 0, status: null, forceOnly: true,
        onHitForce: { ...rule, delay: 0 } };
      scheduleHits([impact], slot, { ...cast, connected: new Set([0]) });
    } else tossDummy(rule, rule.fromField ? cast.field : undefined);
  }

  function connectHit(hitspec, slot, cast, index, time = frame.now) {
    cast.connected.add(index);
    if (!hitspec.forceOnly) playPhase(slot, cast, 'impact');
    for (const cue of hitspec.onHitSounds || []) playCue(cue.sound, cue.volume, cue.pitch, dummy);
    if (hitspec.healPercent || hitspec.healSelfPercent) {
      if (!battle) heal(hitspec, slot);
      return;
    }
    if (hitspec.onHitDestination) queueWarp(hitspec.onHitDestination, slot, cast);
    if (hitspec.onHitLink) {
      const { height, spacing, color, duration } = hitspec.onHitLink;
      const end = { x: dummy.x, y: dummy.y + height, z: dummy.z };
      fx('hit-link', { x: player.x, y: player.groundY + height, z: player.z, end, spacing }, 0, color, duration / 1000);
    }
    if (hitspec.followUp || hitspec.onHitParticles?.length) {
      const followCast = targetCast(cast);
      scheduleEmitters(hitspec.onHitParticles, followCast);
      if (hitspec.followUp) {
        followCast.connected.add(-1);
        const { delay, hits: followingHits, particles } = hitspec.followUp;
        scheduleHits(followingHits, slot, followCast, delay);
        scheduleEmitters(particles, followCast, delay);
      }
    }
    if (!hitspec.forceOnly) {
      if (!hitspec.soundOnly) damage(hitspec, slot, time);
      applyDummyStatus(hitspec.status ?? slot.spell?.status);
      for (const status of hitspec.statuses || []) applyDummyStatus(status);
    }
    forceAfterContact(hitspec.onHitForce, slot, cast);
    if (hitspec.onHitShadowstep && dummy.hp > 0) {
      queueWarp({ kind: 'shadowstep', offset: [-hitspec.onHitShadowstep, 0, 0] }, slot, cast);
    }
    if (hitspec.mark && dummy.hp > 0) {
      const { name, ms, label } = hitspec.mark;
      if (!(dummyMarks.get(name) > time)) {
        dummyMarks.set(name, time + ms / 1000);
        if (label) applyDummyStatus({ label, ms });
      }
    }
    if (hitspec.nightmare && dummy.hp > 0) queueNightmare(hitspec.nightmare, true, slot, cast.weapon);
  }

  function fire(hitspec, slot, cast, index, time = frame.now) {
    if (cast.mode && (cast.mode !== frame.mode || cast.realm !== frame.realm)) return;
    if (hitspec.requiresBuff && !activePersonalStatus(hitspec.requiresBuff)) return;
    if (hitspec.effectParticles?.length) scheduleEmitters(hitspec.effectParticles, cast);
    if (hitspec.shape === 'self') {
      heal(hitspec, slot);
      return;
    }
    if (hitspec.melee) {
      if (dummy.hp <= 0 || !dummy.visible) return;
      const { critical } = hitspec;
      fx(critical ? 'ring' : 'slash', cast.contact, critical ? .79 : .62, critical ? '#ffd48a' : '#d9eee2',
        critical ? .5 : .27, cast.yaw, { style: critical ? 'critical' : 'slash', secondary: critical ? '#f08c43' : '#8eaf9e' });
      damage(hitspec, slot, time);
      return;
    }
    if (hitspec.requiresMark && !(dummyMarks.get(hitspec.requiresMark) > time)) return;
    if (hitspec.deniesMark && dummyMarks.get(hitspec.deniesMark) > time) return;
    if (hitspec.choices?.length) {
      const weights = cast.choices ??= hitspec.choices.map(() => 1);
      let roll = Math.floor(Math.random() * weights.reduce((sum, weight) => sum + weight, 0));
      const selected = weights.findIndex(weight => (roll -= weight) < 0);
      for (let choice = 0; choice < weights.length; choice++) weights[choice] = choice === selected ? 0 : weights[choice] + 1;
      hitspec = { ...hitspec, ...hitspec.choices[selected] };
    }
    if (hitspec.snapshotLead > 0) {
      const forward = hitspec.forwardOffset || 0;
      const side = hitspec.sideOffset || 0;
      const sin = Math.sin(player.yaw);
      const cos = Math.cos(player.yaw);
      const [dx, dy, dz] = direction(player.yaw, player.pitch);
      const origin = { x: player.x + dx * forward + cos * side, y: player.groundY + dy * forward + (hitspec.originHeight || 0),
        z: player.z + dz * forward - sin * side };
      const launch = { ...cast, origin, yaw: player.yaw, pitch: player.pitch, connected: new Set() };
      scheduleEmitters(hitspec.markerParticles, launch);
      scheduleHits([{ ...hitspec, choices: undefined, repeat: undefined, snapshotLead: 0, delay: hitspec.snapshotLead,
        forwardOffset: 0, sideOffset: 0, originHeight: undefined }], slot, launch);
      return;
    }
    const { shape, range, radius, arc, speed, center, offset, verticalRadius, targetFromHit, soundOnly, visual = true } = hitspec;
    if (Number.isInteger(targetFromHit)) {
      if (cast.connected.has(targetFromHit) && dummy.visible && dummy.hp > 0) {
        connectHit(hitspec, slot, cast, index, time);
      }
      return;
    }
    if (center === 'target' && (!(cast.aimed || cast.connected.size) || !dummy.visible || dummy.hp <= 0)) return;
    const centerPoint = hitspec.groundTarget ? aimAtCourtyard(player, direction(player.yaw, player.pitch), hitspec.groundTarget.range)
      : center === 'cast' ? cast.start : center === 'feet' ? cast.feet : center === 'target' ? dummy
      : center === 'field' ? cast.field : center === 'player' ? attackOrigin()
      : center === 'landing-target' && cast.landingTarget ? dummy : cast.origin || attackOrigin();
    if (!centerPoint) return;
    const origin = { ...centerPoint };
    if (Number.isFinite(hitspec.originHeight)) {
      const followsAnchor = ['feet', 'field', 'target', 'landing-target'].includes(center);
      const groundY = center === 'floor' ? 0 : center === 'cast' ? cast.feet?.y : followsAnchor ? centerPoint.y
        : cast.launchGround ?? player.groundY;
      origin.y = (groundY ?? player.groundY) + hitspec.originHeight;
    }
    const facing = center === 'field' && Number.isFinite(cast.field?.yaw) ? cast.field : cast;
    const aim = hitspec.liveAim ? player : facing;
    const yaw = aim.yaw + (hitspec.yawOffset || 0) * Math.PI / 180;
    let vector = direction(yaw, hitspec.flatAim ? 0 : aim.pitch);
    if (hitspec.groundOffset) {
      const forward = hitspec.forwardOffset || 0;
      const side = hitspec.sideOffset || 0;
      origin.x += vector[0] * forward + Math.cos(yaw) * side;
      origin.z += vector[2] * forward - Math.sin(yaw) * side;
      origin.y = hitspec.originHeight || 0;
    }
    if (center === 'forward' && Number.isFinite(offset)) {
      origin.x += Math.sin(cast.yaw) * offset;
      origin.z += Math.cos(cast.yaw) * offset;
    }
    if (hitspec.placeField) cast.field = { ...origin, yaw, pitch: aim.pitch };
    if (hitspec.atOriginParticles?.length) {
      scheduleEmitters(hitspec.atOriginParticles, { ...cast, origin, yaw, pitch: aim.pitch });
    }
    for (const cue of hitspec.atOriginSounds || []) playCue(cue.sound, cue.volume, cue.pitch, origin);
    if (hitspec.force) {
      applyForce(origin, hitspec.force);
      return;
    }
    const theme = cast.effect || slot.effect;
    const tint = theme?.color || slot.color || '#98e2d4';
    if (shape === 'projectile') {
      if (hitspec.forwardOffset) {
        const forward = direction(aim.yaw, hitspec.flatAim ? 0 : aim.pitch);
        origin.x += forward[0] * hitspec.forwardOffset;
        origin.y += forward[1] * hitspec.forwardOffset;
        origin.z += forward[2] * hitspec.forwardOffset;
      }
      if (hitspec.sideOffset) {
        origin.x += Math.cos(aim.yaw) * hitspec.sideOffset;
        origin.z -= Math.sin(aim.yaw) * hitspec.sideOffset;
      }
      if (hitspec.verticalOffset) {
        vector[1] += hitspec.verticalOffset;
        vector = unitVector(vector, direction(yaw, hitspec.flatAim ? 0 : aim.pitch));
      }
      if (hitspec.travelOffset) {
        origin.x += vector[0] * hitspec.travelOffset;
        origin.y += vector[1] * hitspec.travelOffset;
        origin.z += vector[2] * hitspec.travelOffset;
      }
      if (hitspec.homing && hitspec.projectileTickMs) {
        vector = unitVector([dummy.x - origin.x, dummy.y - origin.y, dummy.z - origin.z], vector);
        origin.y += hitspec.homingHeight ?? .6;
      }
      const sampleInterval = (hitspec.projectileTickMs || 0) / 1000;
      const startsOnContact = sampleInterval && hitspec.homing;
      const firstSample = hitspec.projectileStartMs === undefined ? sampleInterval : hitspec.projectileStartMs / 1000;
      const projectile = {
        ...origin, vector, speed: speed > 0 ? speed : 22, remaining: range,
        radius: radius || .27, kind: 'projectile', realm: cast.realm || frame.realm, yaw, color: tint, secondary: theme?.secondary,
        style: theme?.style, particleTrail: hitspec.particleTrail, particleColor: hitspec.particleColor,
        vanillaParticle: hitspec.vanillaParticle, life: 1, hitspec, slot, cast, index,
        sampleInterval, nextSample: frame.now + (startsOnContact ? 0 : firstSample), launchedAt: frame.now,
        nextPulse: frame.now + (hitspec.flight?.delay ?? hitspec.flight?.interval ?? 0) / 1000,
      };
      if (!startsOnContact || !advanceSampledProjectile(projectile)) {
        if (projectiles.length >= 24) projectiles.shift();
        projectiles.push(projectile);
      }
      return;
    }

    const target = targetPoint();
    const offsetX = target.x - origin.x;
    const offsetZ = target.z - origin.z;
    const horizontal = Math.hypot(offsetX, offsetZ);
    // Give the first visible strike its complete pattern and keep closely spaced pulses short.
    const detailed = cast.visualAt === undefined || frame.now - cast.visualAt >= .48;
    const visualTheme = detailed && theme?.style === 'arc' && slot.input !== 'l' ? { ...theme, style: 'slash' }
      : detailed ? theme : undefined;
    cast.visualAt = frame.now;
    let connected;
    if (shape === 'area') {
      if (visual && !soundOnly) fx('ring', { x: origin.x, y: Math.max(.08, origin.y - 1.42), z: origin.z }, radius || range, tint, .38, cast.yaw, visualTheme);
      const scope = radius || range;
      connected = hitspec.areaBox
        ? Math.max(Math.abs(offsetX), Math.abs(offsetZ)) <= scope && Math.abs(dummy.y - origin.y) <= (verticalRadius ?? 2)
        : horizontal <= scope + dummyRadius && Math.abs(target.y - origin.y) <= (verticalRadius ?? 2);
    } else if (shape === 'target') {
      connected = aimAtDummy(origin, dummyRadius + (radius || 0), range, vector);
      if (visual && !soundOnly) fx('ring', { x: connected ? target.x : origin.x, y: .08, z: connected ? target.z : origin.z }, .95, tint, .34, cast.yaw, visualTheme);
    } else {
      fx('slash', { x: origin.x, y: height + 1.05, z: origin.z }, Math.min(range * .58, 3.4), tint, .29, cast.yaw, visualTheme);
      const spread = (arc || 90) * Math.PI / 360;
      const alignment = (offsetX * Math.sin(cast.yaw) + offsetZ * Math.cos(cast.yaw)) / (horizontal || 1);
      const targetPitch = Math.atan2(target.y - origin.y, horizontal);
      connected = horizontal <= range + dummyRadius && (horizontal < dummyRadius || alignment >= Math.cos(spread)) &&
        Math.abs(targetPitch - cast.pitch) <= .72;
    }
    if (connected && dummy.visible && dummy.hp > 0) {
      connectHit(hitspec, slot, cast, index, time);
      if (hitspec.launchAtTarget) fire(hitspec.launchAtTarget, slot, { ...cast, origin }, index, time);
    }
    else if (visual && !soundOnly) onEvent({ type: 'miss', name: slot.name });
  }

  function targetCast(cast) {
    const { x, y, z } = dummy;
    const anchor = { x, y, z };
    return { ...cast, origin: anchor, start: anchor, feet: anchor, field: anchor, connected: new Set() };
  }

  function attackOrigin() { return { x: player.x, y: player.y - .12, z: player.z }; }

  function setSpellMovement(x, z) {
    velocityX = velocityZ = 0;
    spellMovement = x || z ? { x: clamp(x, -velocityPacketLimit, velocityPacketLimit),
      z: clamp(z, -velocityPacketLimit, velocityPacketLimit), ticks: 0, drag: groundMovementDrag } : undefined;
  }

  function applyMotion(motion, slot, cast) {
    if (cast.realm && cast.realm !== frame.realm) return;
    const usesLookVector = motion.type === 'velocity';
    const yaw = player.yaw + (motion.rotation ?? 0) * Math.PI / 180;
    const [x, y, z] = direction(yaw, usesLookVector ? player.pitch : 0);
    const forward = usesLookVector ? motion.speed : motion.forwardVelocity;
    const upward = usesLookVector ? y * (motion.speed ?? 0) : motion.upwardVelocity;
    setSpellMovement(x * (forward ?? 0), z * (forward ?? 0));
    const velocity = clamp(upward ?? 0, -velocityPacketLimit, velocityPacketLimit);
    leap = height > 0 || velocity > 0 ? { height, velocity, at: frame.now } : undefined;
    jumpSpeed = leap ? velocity * ticksPerSecond : 0;
    frame.plunging = Boolean(motion.drop && height > 0);
    if (jumpSpeed > 0 && (slot.spell?.onLandingHits?.length || slot.spell?.onLandingParticles?.length || slot.spell?.groundImpact)) {
      landing = { slot, cast };
      fx('ring', { x: player.x, y: .05, z: player.z }, 1.65, slot.color, .47, cast.yaw,
        { style: 'pillar', color: slot.effect?.color, secondary: slot.effect?.secondary });
    }
  }

  function activePersonalStatus(key) {
    const status = personalStatuses.get(key);
    if (status?.expires > frame.now + timeTolerance) return status;
  }

  function clearPersonalStatus(key) {
    if (!personalStatuses.delete(key)) return;
    updatePlayerStatus();
  }

  function heal({ healPercent = 0, healSelfPercent = 0 }, slot) {
    if (battle) {
      const hp = battle.stats.maxHp;
      const self = Math.min(hp - frame.playerHealth, hp * healSelfPercent / 100);
      frame.playerHealth += self;
      frame.healing += self;
      if (self) onEvent({ type: 'heal', name: slot.name, ally: 0, self });
      return;
    }
    const ally = frame.mode === 'healing' ? Math.min(dummy.maxHp - dummy.hp, dummy.maxHp * healPercent / 100) : 0;
    const self = Math.min(dummyHealth - frame.playerHealth, dummyHealth * healSelfPercent / 100);
    dummy.hp += ally;
    frame.playerHealth += self;
    frame.healing += ally + self;
    if (ally || self) onEvent({ type: 'heal', name: slot.name, ally, self });
  }

  function toggleMode() {
    if (!held.canHeal || frame.now + timeTolerance < modeReadyAt) return;
    changeMode(frame.mode === 'combat' ? 'healing' : 'combat');
  }

  function changeMode(mode) {
    if (battle) {
      frame.mode = mode;
      modeReadyAt = frame.now + 1;
      onEvent({ type: 'mode', mode });
      return;
    }
    if (mode === 'healing') {
      combatHealth = dummy.hp;
      combatRespawnAt = targetReturnsAt;
      dummy.hp = allyHealth;
      targetReturnsAt = 0;
    } else {
      allyHealth = dummy.hp;
      dummy.hp = combatHealth;
      targetReturnsAt = combatRespawnAt;
    }
    frame.mode = mode;
    modeReadyAt = frame.now + 1;
    clearHitProtection();
    dummyMarks.clear();
    dummyStatuses.clear();
    dummy.stunned = dummy.suspended = false;
    if (dummy.y > 0) dummyLeap = { height: dummy.y, velocity: 0, at: frame.now };
    frame.status = '';
    onEvent({ type: 'mode', mode: frame.mode });
  }

  function queueNightmare(rule, bringsDummy, slot, weapon = held) {
    realmTransfers.push({ rule, bringsDummy, slot, weapon, at: frame.now + rule.delay / 1000 });
    realmTransfers.sort((first, second) => first.at - second.at);
  }

  function moveTargetTo(position, realm) {
    Object.assign(dummy, position);
    battle?.targetRelocate(position, realm);
  }

  function updateTargetVisibility() {
    dummy.visible = battle ? battle.targetRealm() === frame.realm
      : Boolean(dummyReturn) === (frame.realm === 'nightmare');
  }

  function moveBetweenRealms(realm, pose, weapon) {
    frame.realm = realm;
    updateTargetVisibility();
    relocate({ x: pose.x, y: pose.groundY ?? 0, z: pose.z, yaw: pose.yaw ?? 0, pitch: pose.pitch ?? 0 }, 'realm');
    weapon.readyAt.delete('r');
    weapon.readyAt.delete('sl');
    frame.nightmareStacks = 3;
    onEvent({ type: 'realm', realm });
  }

  function updateNightmare() {
    while (realmTransfers[0]?.at <= frame.now + timeTolerance) {
      const { rule, bringsDummy, slot, weapon } = realmTransfers.shift();
      const until = frame.now + rule.duration / 1000;
      if (bringsDummy && dummy.hp > 0 && !dummyReturn) {
        dummyReturn = { x: dummy.x, y: dummy.y, z: dummy.z, until };
        moveTargetTo({ x: 0, y: 0, z: 5 }, 'nightmare');
        dummyMovement = dummyLeap = undefined;
        dummy.suspended = false;
      }
      if (!playerReturn) {
        playerReturn = { ...player, until, weapon };
        moveBetweenRealms('nightmare', { x: 0, z: -3 }, weapon);
      } else {
        playerReturn.until = Math.max(playerReturn.until, until);
      }
      updateTargetVisibility();
      if (bringsDummy && dummyReturn) {
        dummyReturn.until = until;
        applyDummyStatus({ label: '악몽 · 침묵', ms: rule.duration });
        damage({ damage: rule.damage }, slot);
      }
      playCue('entity.wither.ambient', .65, .6);
    }
    if (dummyReturn && dummyReturn.until <= frame.now + timeTolerance) {
      const { x, y, z } = dummyReturn;
      moveTargetTo({ x, y, z }, 'courtyard');
      dummyMovement = undefined;
      dummyLeap = y > 0 ? { height: y, velocity: 0, at: frame.now } : undefined;
      dummyReturn = undefined;
    }
    if (playerReturn && playerReturn.until <= frame.now + timeTolerance) {
      const destination = playerReturn;
      playerReturn = undefined;
      moveBetweenRealms('courtyard', destination, destination.weapon);
    }
    updateTargetVisibility();
    frame.nightmareRemaining = playerReturn ? Math.max(0, playerReturn.until - frame.now) : 0;
  }

  function setPersonalStatus(status, cast) {
    const key = status.buff || status.key || defaultStatusKey;
    if (status.toggle && activePersonalStatus(key)) {
      clearPersonalStatus(key);
      return;
    }
    const active = { ...status, key, expires: frame.now + status.ms / 1000 };
    personalStatuses.delete(key);
    personalStatuses.set(key, active);
    updatePlayerStatus();
    if (status.speedMultiplier === 0) {
      velocityX = velocityZ = 0;
      spellMovement = undefined;
    }
    scheduleEmitters(status.particles, cast, 0, active);
  }

  function updatePlayerStatus() {
    const statuses = [...personalStatuses.values()];
    frame.playerStatus = [statuses.at(-1)?.label, ...incomingStatuses.keys()].filter(Boolean).join(' · ');
    player.invisible = statuses.some(status => status.invisible);
    player.stunned = statuses.some(status => status.stun);
  }

  function receiveImpact(status) {
    if (activePersonalStatus('naeling-cleanse-immunity')) return;
    const current = incomingStatuses.get(status.label);
    const expires = frame.now + status.ms / 1000;
    incomingStatuses.set(status.label, { ...status, expires: Math.max(current?.expires ?? 0, expires) });
    if (status.stun || status.suspend || status.label.includes('기절')) velocityX = velocityZ = 0;
    updatePlayerStatus();
  }

  function incomingControl() {
    let stun = false;
    let silence = false;
    let suspend = false;
    let slow = 1;
    let changed = false;
    for (const [label, status] of incomingStatuses) {
      if (status.expires <= frame.now + timeTolerance) {
        incomingStatuses.delete(label);
        changed = true;
        continue;
      }
      stun ||= Boolean(status.stun || status.suspend || label.includes('기절'));
      silence ||= Boolean(status.silence || label.includes('침묵'));
      suspend ||= Boolean(status.suspend);
      slow = Math.min(slow, status.speedMultiplier ?? (label.includes('구속') ? .35 : 1));
    }
    if (changed) updatePlayerStatus();
    return { stun, silence, suspend, slow };
  }

  function receiveForce(x, z, vertical) {
    setSpellMovement(x, z);
    if (!Number.isFinite(vertical)) return;
    const velocity = clamp(vertical, -velocityPacketLimit, velocityPacketLimit);
    leap = height > 0 || velocity > 0 ? { height, velocity, at: frame.now } : undefined;
    jumpSpeed = leap ? velocity * ticksPerSecond : 0;
  }

  function damageVulnerability(melee) {
    if ([...personalStatuses.values()].some(status => status.expires > frame.now + timeTolerance && status.label?.includes('무적'))) return 0;
    if (activePersonalStatus('naeling-cleanse')) {
      clearPersonalStatus('naeling-cleanse');
      incomingStatuses.clear();
      setPersonalStatus({ buff: 'naeling-cleanse-immunity', label: '정화 · 군중 제어 면역', ms: 8000 }, {});
      setPersonalStatus({ buff: 'naeling-cleanse-block', label: '정화 · 무적', ms: 200 }, {});
      return 0;
    }
    if (melee) return 1;
    let vulnerability = 1;
    for (const status of personalStatuses.values()) {
      if (status.expires <= frame.now + timeTolerance) continue;
      const level = status.label?.match(/저항 (IV|III|II|I)\b/u)?.[1];
      const reduction = { I: .2, II: .4, III: .6, IV: .8 }[level];
      if (reduction) vulnerability = Math.min(vulnerability, 1 - reduction);
    }
    return vulnerability;
  }

  function activateMatchItem(item, oathSlot) {
    const control = incomingControl();
    if (!frame.playerHealth || player.stunned || control.stun || control.silence) return;
    if (item === 'potion') {
      const maxHp = battle.stats.maxHp;
      const amount = Math.min(maxHp - frame.playerHealth, maxHp / 2);
      if (!(amount > 0)) return;
      frame.playerHealth += amount;
      frame.healing += amount;
      playCue('item.bottle.empty', .85, 2);
      fx('ring', { x: player.x, y: player.groundY + .08, z: player.z }, 1.1, '#c97cd9', .48);
      return amount;
    }
    const cast = { yaw: player.yaw, pitch: player.pitch, realm: frame.realm };
    setPersonalStatus({ buff: 'duel-oath', label: '맹세 · 무적', ms: duelItemRules.oath.duration * 1000 }, cast);
    if (oathSlot) {
      playPhase(oathSlot, cast, 'cast');
      scheduleEmitters(oathSlot.spell?.particles, cast);
    } else {
      playCue('block.anvil.land', 1, 1.5);
      fx('ring', { x: player.x, y: player.groundY + .08, z: player.z }, 2.1, '#dc6857', .72);
    }
    return 0;
  }

  function receiveRelocation(position, realm) {
    const otherRealm = frame.realm !== realm;
    frame.realm = realm;
    relocate(position, otherRealm ? 'realm' : 'swap');
    if (otherRealm) onEvent({ type: 'realm', realm });
  }

  function receiveTargetPose(target) {
    const pose = target.player;
    const { x, groundY: y, z, yaw, pitch, moving, sprinting, gait, grounded, invisible } = pose;
    Object.assign(dummy, { x, y, z, yaw, pitch, moving, sprinting, gait, grounded, invisible,
      hp: target.playerHealth, swing: target.swing, swingStyle: target.swingStyle,
      key: target.weaponKey, visible: target.realm === frame.realm });
  }

  function personalMovementScale() {
    let speed = 1;
    let slow = 1;
    for (const status of personalStatuses.values()) {
      if (status.expires <= frame.now + timeTolerance) continue;
      speed = Math.max(speed, status.speedMultiplier ?? 1);
      slow = Math.min(slow, status.speedMultiplier ?? 1);
    }
    return speed * slow;
  }

  function spellVariants(spell) {
    if (!spell?.buffed) return [];
    return Array.isArray(spell.buffed) ? spell.buffed : [spell.buffed];
  }

  function castChoices(command) {
    if (frame.mode === 'healing') {
      return command.spell?.healMode ? [{ key: `healing:${command.input}`, variant: command.spell.healMode, source: command }] : [];
    }
    const choices = [];
    for (const rule of spellVariants(command.spell)) {
      if (!activePersonalStatus(rule.requires)) continue;
      const source = rule.route ? held.commands.get(rule.route) : command;
      if (!source) continue;
      const inherited = rule.route ? spellVariants(source.spell).find(variant => variant.requires === rule.requires) : undefined;
      const variant = { ...inherited, ...rule };
      const key = variant.cooldown === undefined ? source.input : inherited || rule;
      choices.push({ key, variant, source });
      if (variant.exclusive) break;
    }
    if (!choices.length || choices.some(choice => choice.variant.alsoBase)) choices.push({ key: command.input, source: command });
    return choices;
  }

  function use(input) {
    const control = battle && incomingControl();
    if (player.stunned || control?.stun) return;
    if (input === 'mode') { if (!control?.silence) toggleMode(); return; }
    const leftClick = input === 'l' || input === 'sl';
    const meleeUsed = frame.mode === 'combat' && leftClick && useMelee();
    if (leftClick && !meleeUsed) swing('sweep');
    if (control?.silence) return;
    const command = held.commands.get(input);
    if (!command) return;
    const choices = castChoices(command);
    if (!choices.length) {
      onEvent({ type: 'mode-unavailable', name: command.name });
      return;
    }
    const ready = choices.filter(choice => choiceCooldown(choice) === 0);
    if (!ready.length) {
      if (!meleeUsed) onEvent({ type: 'cooldown', name: command.name, remaining: Math.min(...choices.map(choiceCooldown)) });
    } else {
      for (const choice of ready) castSpell(input, choice, meleeUsed);
    }
  }

  function castSpell(input, { key, variant, source }, meleeUsed) {
    const weapon = held;
    const alternate = variant || source.spell?.nightmareStages?.[frame.nightmareStacks];
    const stages = alternate?.combo || source.spell?.combo;
    const comboKey = variant?.combo ? key : source.input;
    const previousCombo = weapon.combos.get(comboKey);
    const stage = stages?.length && previousCombo?.expires > frame.now ? previousCombo.next % stages.length : 0;
    const override = alternate?.combo ? { ...alternate, ...stages[stage] } : alternate || stages?.[stage];
    const slot = override || source.spell?.sounds ? { ...source, spell: { ...source.spell, ...override },
      sounds: override?.sounds || source.spell?.sounds || source.sounds } : source;
    const spell = slot.spell;
    const feet = { x: player.x, y: player.groundY, z: player.z };
    const cast = { yaw: player.yaw, pitch: player.pitch, start: attackOrigin(), feet,
      field: spell?.field ? { ...feet, yaw: player.yaw, pitch: player.pitch } : undefined,
      connected: new Set(source.fromDamage ? [0] : []), mode: frame.mode, realm: frame.realm, weapon };
    const aim = direction(cast.yaw, cast.pitch);
    const groundTarget = spell?.groundTarget;
    if (groundTarget) {
      const point = aimAtCourtyard(player, aim, groundTarget.range);
      if (!point) {
        if (!meleeUsed) onEvent({ type: 'aim-needed', name: slot.name, target: 'ground' });
        return;
      }
      cast.field = { ...point, yaw: cast.yaw, pitch: cast.pitch };
    }
    const targetRange = spell?.destination?.range || spell?.targetRange || spell?.teleport;
    const aimed = dummy.hp > 0 && targetRange > 0 && aimAtDummy(player, dummyRadius, targetRange, aim);
    cast.aimed = aimed;
    if ((spell?.requireTarget || spell?.destination) && !aimed) {
      if (!meleeUsed) onEvent({ type: 'aim-needed', name: slot.name });
      return;
    }
    if (spell?.deniesBuff?.some(activePersonalStatus)) {
      onEvent({ type: 'buff-unavailable', name: slot.name });
      return;
    }
    if (spell?.energyDelta < 0 && frame.energy < -spell.energyDelta) {
      onEvent({ type: 'energy-needed', name: slot.name, amount: -spell.energyDelta });
      return;
    }
    const duration = variant?.cooldown ?? spell?.cooldown ?? Math.max(slot.cooldown || 0, spell?.nextCooldown || 0, .15);
    if (duration > 0) weapon.readyAt.set(key, frame.now + duration);
    if (variant?.baseCooldown && key !== source.input && source.cooldown > 0) {
      weapon.readyAt.set(source.input, frame.now + source.cooldown);
    }
    if (variant?.consume) clearPersonalStatus(variant.requires);
    if (stages?.length && !variant?.preserveCombo) {
      const expires = spell.comboResetMs > 0 ? frame.now + spell.comboResetMs / 1000 : Infinity;
      weapon.combos.set(comboKey, { next: (stage + 1) % stages.length, expires });
    }
    for (const control of spell?.resetCombo || []) weapon.combos.delete(control);
    if (!source.passive) {
      swing(input === 'l' || input === 'sl' ? 'sweep' : spell?.hits?.[0]?.shape === 'projectile' ? 'thrust' : 'cast');
      onEvent({
        type: 'cast', name: slot.name, input, sourceInput: source.input,
        recorded: hasArenaDamage(spell),
      });
    }
    playPhase(slot, cast, 'cast');
    if (!spell) return;
    if (spell.energyDelta) frame.energy = clamp(frame.energy + spell.energyDelta, 0, weapon.maxEnergy);
    if (spell.nightmareCharge) {
      frame.nightmareStacks = frame.realm === 'nightmare' ? 3 : (frame.nightmareStacks + 1) % 4;
    }
    if (spell.enterNightmare) queueNightmare(spell.enterNightmare, false, slot, weapon);
    if (Number.isFinite(groundTarget?.blinkAfter)) {
      queueWarp({ point: cast.field, delay: groundTarget.blinkAfter }, slot, cast);
    }
    if (spell.visual !== false && !spell.particles?.length && slot.effect && !spell.hits?.some(hit => !hit.soundOnly)) {
      fx('ring', { x: player.x, y: .08, z: player.z }, 1.5, slot.color, .42, cast.yaw, slot.effect);
    }
    if (aimed && spell.destination) {
      queueWarp(spell.destination, slot, cast);
    } else if (aimed && spell.swapTarget) {
      queueWarp({ kind: 'swap' }, slot, cast);
    } else if (aimed && spell.teleport > 0 && (targetRange === spell.teleport || aimAtDummy(player, dummyRadius, spell.teleport, aim))) {
      const side = spell.teleportMode === 'to-target' ? -1 : 1;
      const distance = (spell.teleportOffset || 1.13) * side;
      const x = dummy.x + Math.sin(cast.yaw) * distance;
      const z = dummy.z + Math.cos(cast.yaw) * distance;
      const destination = { x, y: dummy.y, z, yaw: Math.atan2(dummy.x - x, dummy.z - z) };
      queueWarp({ point: destination, variant: sideOfTarget(destination) }, slot, cast);
    }
    for (const status of [spell.status, ...(spell.statuses || [])]) {
      if (status?.target !== 'self') continue;
      if (status.delay > 0) selfStatuses.push({ status, cast, at: frame.now + status.delay / 1000 });
      else setPersonalStatus(status, cast);
    }
    selfStatuses.sort((first, second) => first.at - second.at);
    if (spell.recall) {
      recall = { rule: spell.recall, slot, cast, saved: { ...player }, at: frame.now + spell.recall.duration / 1000, nextMark: 0 };
      frame.marks = 0;
      fx('ring', { x: player.x, y: .08, z: player.z }, 1.25, slot.color, .9);
    }
    if (spell.dash > 0) {
      const speed = spell.dash * (1 - groundMovementDrag);
      setSpellMovement(Math.sin(cast.yaw) * speed, Math.cos(cast.yaw) * speed);
    }
    scheduleEmitters(spell.particles, cast);
    scheduleHits(spell.hits, slot, cast);
    for (const motion of spell.motion || []) {
      for (let turn = 0; turn < (motion.repeat?.count || 1); turn++) {
        const delay = (motion.delay || 0) + turn * (motion.repeat?.interval || 0);
        if (delay > 0) motions.push({ motion, slot, cast, at: frame.now + delay / 1000 });
        else applyMotion(motion, slot, cast);
      }
    }
    motions.sort((first, second) => first.at - second.at);
  }

  function scheduleHits(sequence, slot, cast, initialDelay = 0) {
    (sequence || []).forEach((hit, index) => {
      const repeat = hit.repeat;
      const count = repeat?.count || 1;
      for (let turn = 0; turn < count; turn++) {
        const delay = Math.max(0, initialDelay + (hit.delay || 0) + turn * (repeat?.interval || 0) - (hit.snapshotLead || 0));
        if (delay > 0) hits.push({ hit, slot, cast, index, at: frame.now + delay / 1000 });
        else fire(hit, slot, cast, index);
      }
    });
    hits.sort((first, second) => first.at - second.at);
  }

  function projectileCast(projectile, origin) {
    return { yaw: projectile.yaw, pitch: player.pitch, origin, field: origin, start: origin, feet: origin,
      connected: new Set(), soundPhases: projectile.cast.soundPhases, mode: projectile.cast.mode, realm: projectile.cast.realm,
      weapon: projectile.cast.weapon };
  }

  function landProjectile(projectile, connected, ended = true, ground = false) {
    const { hitspec, slot } = projectile;
    if (connected) connectHit(hitspec, slot, projectile.cast, projectile.index);
    if (!ended && !hitspec.landing?.onPierce) return;
    if (ground && hitspec.landing?.hitGround === false) return;
    if (!connected && !ground && hitspec.landing?.hitAirAtEnd === false) return;
    if (hitspec.landing && (connected || !hitspec.landing.contactOnly)) {
      const { blink, impact, atTarget, hits: landingHits, particles, sound } = hitspec.landing;
      playPhase(slot, projectile.cast, 'landing', projectile);
      if (blink) {
        const destination = connected && atTarget ? dummy : projectile;
        queueWarp({ point: { x: destination.x, y: destination.y, z: destination.z } }, slot, projectile.cast);
      }
      const origin = connected && atTarget ? { x: dummy.x, y: dummy.y, z: dummy.z }
        : impact ? { x: projectile.x, y: projectile.y, z: projectile.z } : attackOrigin();
      const effect = slot.effect?.style === 'orb' ? {
        style: 'halo', color: slot.effect.color, secondary: slot.effect.secondary, duration: .42,
      } : slot.effect;
      const cast = { ...projectileCast(projectile, origin), effect, landingTarget: connected && atTarget };
      if (sound) playCue(sound.sound, sound.volume, sound.pitch, origin);
      scheduleEmitters(particles, cast);
      scheduleHits(landingHits, slot, cast);
    } else if (!connected && projectile.hitAt === undefined && !hitspec.soundOnly && hitspec.visual !== false) {
      onEvent({ type: 'miss', name: slot.name });
    }
  }

  function projectileContact(projectile, distance) {
    if (!dummy.visible || dummy.hp <= 0 || projectile.hitspec.hitEntities === false ||
      (projectile.cast.mode && projectile.cast.mode !== frame.mode) ||
      (projectile.cast.realm && projectile.cast.realm !== frame.realm) ||
      frame.now < (projectile.hitAt ?? -Infinity) + 2) return;
    const vertical = projectile.hitspec.verticalRadius;
    if (vertical === undefined) {
      if (aimAtDummy(projectile, dummyRadius + projectile.radius, distance, projectile.vector)) return 0;
      return;
    }
    const radius = projectile.radius;
    const targetHeight = dummy.y + (projectile.hitspec.homingHeight ?? .6);
    return segmentEntry(projectile, projectile.vector, distance, [[dummy.x - radius, dummy.x + radius],
      [targetHeight - vertical, targetHeight + vertical], [dummy.z - radius, dummy.z + radius]]);
  }

  function projectileBounds() {
    return frame.realm === 'nightmare' ? [21, -12, 33] : [11.7, -5.7, 21.7];
  }

  function projectileInSolid({ x, y, z }) {
    const [edge, near, far] = projectileBounds();
    return y < .02 || Math.abs(x) > edge || z < near || z > far;
  }

  function releaseProjectilePulse(projectile) {
    const flight = projectile.hitspec.flight;
    if (!flight || projectile.nextPulse > frame.now + timeTolerance) return;
    projectile.nextPulse += flight.interval / 1000;
    const { x, y, z } = projectile;
    const origin = { x, y, z };
    for (const sound of flight.sounds || []) playCue(sound.sound, sound.volume, sound.pitch, origin);
    const cast = projectileCast(projectile, origin);
    if (flight.particles?.length) {
      const [dx, dy, dz] = projectile.vector;
      scheduleEmitters(flight.particles, { ...cast, pitch: Math.atan2(dy, Math.hypot(dx, dz)) });
    }
    scheduleHits(flight.hits, projectile.slot, cast);
  }

  function advanceSampledProjectile(projectile) {
    const { hitspec, sampleInterval } = projectile;
    if (hitspec.homing && (!dummy.visible || dummy.hp <= 0)) return true;
    if (frame.now < projectile.nextSample - timeTolerance) return false;
    if (hitspec.maxFlightMs > 0 && frame.now - projectile.launchedAt > hitspec.maxFlightMs / 1000 + timeTolerance) return true;
    projectile.nextSample += sampleInterval;
    const stepLength = projectile.speed * sampleInterval;
    const distance = hitspec.stopAtRange ? Math.min(stepLength, projectile.remaining) : stepLength;
    const previous = { x: projectile.x, y: projectile.y, z: projectile.z };
    projectile.x += projectile.vector[0] * distance;
    projectile.y += projectile.vector[1] * distance;
    projectile.z += projectile.vector[2] * distance;
    projectile.remaining -= distance;
    if (hitspec.gravity) projectile.vector[1] -= hitspec.gravity / projectile.speed;
    releaseProjectilePulse(projectile);
    const solid = projectileInSolid(projectile);

    if (solid && hitspec.stopOnGround !== false) {
      Object.assign(projectile, previous);
      landProjectile(projectile, false, true, true);
      return true;
    }
    const showsTrail = projectile.vanillaParticle || (projectile.particleTrail && projectile.particleTrail !== 'hidden');
    if ((!solid || hitspec.homing) && showsTrail) {
      const duration = .20;
      const { x, y, z, vector, particleTrail, particleColor, vanillaParticle, remaining } = projectile;
      if (effects.length >= 30) effects.shift();
      effects.push({ kind: 'projectile-trail', realm: projectile.realm, x, y, z, vector, particleTrail, particleColor, vanillaParticle, remaining,
        hitspec, life: 1, duration, expires: frame.now + duration });
    }
    if (!hitspec.homing && projectile.remaining <= timeTolerance) {
      if (!solid) landProjectile(projectile, false);
      return true;
    }
    if (hitspec.homing) {
      // MagicSpells 3.5 blends the previous step's velocity with the new target direction.
      const upward = hitspec.homingHeight ?? .6;
      const direct = unitVector([dummy.x - projectile.x, dummy.y + upward - projectile.y, dummy.z - projectile.z], projectile.vector);
      const inertia = (hitspec.homingInertia ?? 1.5) * distance;
      projectile.vector = unitVector(direct.map((component, axis) => component + projectile.vector[axis] * inertia), direct);
    }
    if ((!solid || hitspec.homing) && projectileContact(projectile, 0) !== undefined) {
      projectile.hitAt = frame.now;
      const endsOnContact = !hitspec.pierce;
      landProjectile(projectile, true, endsOnContact);
      return endsOnContact;
    }
    return false;
  }

  function advanceProjectiles(delta) {
    for (let index = projectiles.length - 1; index >= 0; index--) {
      const projectile = projectiles[index];
      if (projectile.cast.mode && (projectile.cast.mode !== frame.mode || projectile.cast.realm !== frame.realm)) {
        projectiles.splice(index, 1);
        continue;
      }
      if (projectile.sampleInterval) {
        if (advanceSampledProjectile(projectile)) projectiles.splice(index, 1);
        continue;
      }
      if (projectile.hitspec.homing && dummy.visible) {
        const target = targetPoint();
        const vector = [target.x - projectile.x, target.y - projectile.y, target.z - projectile.z];
        const length = Math.hypot(...vector);
        if (length > timeTolerance) projectile.vector = vector.map(component => component / length);
      }
      const distance = Math.min(projectile.speed * delta, projectile.remaining);
      const contact = projectileContact(projectile, distance);
      const endsOnContact = contact !== undefined && !projectile.hitspec.pierce;
      const travel = endsOnContact ? contact : distance;
      projectile.x += projectile.vector[0] * travel;
      projectile.y += projectile.vector[1] * travel;
      projectile.z += projectile.vector[2] * travel;
      projectile.remaining -= distance;
      if (contact !== undefined) {
        projectile.hitAt = frame.now;
        landProjectile(projectile, true, endsOnContact);
        if (endsOnContact) {
          projectiles.splice(index, 1);
          continue;
        }
      }
      releaseProjectilePulse(projectile);
      const [edge, near, far] = projectileBounds();
      const wall = Math.abs(projectile.x) > edge || projectile.z < near || projectile.z > far;
      if (projectile.remaining <= 0 || projectile.y < .02 || wall) {
        if (wall) {
          projectile.x = clamp(projectile.x, -edge, edge);
          projectile.z = clamp(projectile.z, near, far);
        }
        projectiles.splice(index, 1);
        landProjectile(projectile, false, true, wall || projectile.y < .02);
      }
    }
  }

  function look(yaw, pitch) {
    player.yaw = (player.yaw + yaw) % (2 * Math.PI);
    player.pitch = clamp(player.pitch + pitch, -1.42, 1.42);
  }

  function step(delta, input, jump) {
    Object.assign(oldPose, player);
    frame.now += delta;
    if (realmTransfers.length || playerReturn || dummyReturn) updateNightmare();
    if (dummy.suspended && frame.now + timeTolerance >= suspendedUntil) {
      dummy.suspended = false;
      dummyLeap = dummy.y > 0 ? { height: dummy.y, velocity: 0, at: frame.now } : undefined;
    }
    if (dummyMovement) {
      const [edge, near, far] = movementBounds[dummyReturn ? 'nightmare' : 'courtyard'];
      const ticks = delta * ticksPerSecond;
      if (dummyMovement.ticks === 0) dummyMovement.drag = dummy.y > 0 ? airMovementDrag : groundMovementDrag;
      const nextX = dummy.x + dummyMovement.x * ticks;
      const nextZ = dummy.z + dummyMovement.z * ticks;
      dummy.x = clamp(nextX, -edge, edge);
      dummy.z = clamp(nextZ, near, far);
      if (nextX !== dummy.x) dummyMovement.x = 0;
      if (nextZ !== dummy.z) dummyMovement.z = 0;
      dummyMovement.ticks += ticks;
      if (dummyMovement.ticks >= 1 - timeTolerance) {
        dummyMovement.ticks = 0;
        dummyMovement.x *= dummyMovement.drag;
        dummyMovement.z *= dummyMovement.drag;
        if (Math.abs(dummyMovement.x) < minimumHorizontalVelocity) dummyMovement.x = 0;
        if (Math.abs(dummyMovement.z) < minimumHorizontalVelocity) dummyMovement.z = 0;
      }
      if (!dummyMovement.x && !dummyMovement.z) dummyMovement = undefined;
    }
    if (dummyLeap && !dummy.suspended) {
      const position = leapPosition(dummyLeap, frame.now);
      dummy.y = Math.max(0, position.height);
      if (dummy.y === 0 && position.speed <= 0) dummyLeap = undefined;
    }
    const control = battle && incomingControl();
    if (control?.stun) {
      input = { ...input, forward: 0, strafe: 0, sprint: false };
      jump = false;
    }
    const beforeX = player.x;
    const beforeZ = player.z;
    const wasGrounded = height === 0;
    const length = Math.max(1, Math.hypot(input.forward, input.strafe));
    player.crouch = Boolean(input.crouch);
    player.sprinting = Boolean(input.sprint && input.forward > 0 && !player.crouch);
    const walkingSpeed = player.crouch ? 1.3 : player.sprinting ? 5.612 : 4.317;
    const speed = walkingSpeed * (recall ? 1.4 : 1) * personalMovementScale() *
      (battle ? battle.stats.movement * control.slow : 1);
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const drag = (wasGrounded ? groundMovementDrag : airMovementDrag) ** (delta * ticksPerSecond);
    velocityX = velocityX * drag + (sin * input.forward + cos * input.strafe) * speed * (1 - drag) / length;
    velocityZ = velocityZ * drag + (cos * input.forward - sin * input.strafe) * speed * (1 - drag) / length;
    const momentum = Math.hypot(velocityX, velocityZ);
    if (momentum < .01) velocityX = velocityZ = 0;
    else if (player.crouch && wasGrounded && momentum > speed) {
      velocityX *= speed / momentum;
      velocityZ *= speed / momentum;
    }
    if (jump && speed > 0 && !leap && wasGrounded) {
      leap = { height, velocity: jumpVelocity, at: frame.now - delta };
      if (player.sprinting) {
        velocityX += sin * 4;
        velocityZ += cos * 4;
      }
    }

    const ticks = delta * ticksPerSecond;
    const dashing = Boolean(spellMovement);
    const dx = velocityX * delta + (spellMovement?.x ?? 0) * ticks;
    const dz = velocityZ * delta + (spellMovement?.z ?? 0) * ticks;
    player.landingStrength *= Math.exp(-delta * 14);
    if (player.landingStrength < .005) player.landingStrength = 0;
    if (leap && control?.suspend && jumpSpeed <= 0) {
      leap.at += delta;
    } else if (leap) {
      const position = leapPosition(leap, frame.now);
      height = Math.max(0, position.height);
      jumpSpeed = position.speed;
      if (height <= timeTolerance && jumpSpeed < 0) {
        if (!wasGrounded) {
          player.landingStrength = clamp(Math.abs(jumpSpeed) / 18, .18, 1);
          distanceToStep = Math.max(distanceToStep, .6);
          if (jumpSpeed < -14) playCue(arenaMovementSounds.landing, .56);
          else playCue(arenaMovementSounds.step, .33, .85);
        }
        leap = undefined;
        frame.plunging = false;
        height = jumpSpeed = 0;
      }
    }
    const stance = player.crouch ? eyeHeight - .08 : eyeHeight;
    const eyeOffset = player.y - player.groundY;
    player.groundY = height;
    player.grounded = height === 0;
    player.verticalSpeed = jumpSpeed;
    const newOffset = eyeOffset + (stance - eyeOffset) * Math.min(1, delta * 19);
    player.y = height + (Math.abs(newOffset - stance) < timeTolerance ? stance : newOffset);
    const wantedX = beforeX + dx;
    const wantedZ = beforeZ + dz;
    move(wantedX, wantedZ);
    if ((wantedX - player.x) * velocityX > timeTolerance) velocityX = 0;
    if ((wantedZ - player.z) * velocityZ > timeTolerance) velocityZ = 0;
    if (spellMovement) {
      if ((wantedX - player.x) * spellMovement.x > timeTolerance) spellMovement.x = 0;
      if ((wantedZ - player.z) * spellMovement.z > timeTolerance) spellMovement.z = 0;
      // Minecraft moves first and applies the friction of the tick's starting surface afterward.
      if (spellMovement.ticks === 0) spellMovement.drag = wasGrounded ? groundMovementDrag : airMovementDrag;
      spellMovement.ticks += ticks;
      if (spellMovement.ticks >= 1 - timeTolerance) {
        spellMovement.ticks = 0;
        spellMovement.x *= spellMovement.drag;
        spellMovement.z *= spellMovement.drag;
        if (Math.abs(spellMovement.x) < minimumHorizontalVelocity) spellMovement.x = 0;
        if (Math.abs(spellMovement.z) < minimumHorizontalVelocity) spellMovement.z = 0;
      }
      if (!spellMovement.x && !spellMovement.z) spellMovement = undefined;
    }
    const movement = Math.hypot(player.x - beforeX, player.z - beforeZ);
    player.moving = movement > timeTolerance;
    player.horizontalSpeed = movement / delta;
    if (player.grounded && player.moving && !dashing) {
      player.gait = (player.gait + movement * Math.PI / footstepDistance) % (Math.PI * 2);
      distanceToStep -= movement;
      if (distanceToStep <= 0) {
        distanceToStep += footstepDistance;
        playCue(arenaMovementSounds.step, player.crouch ? .15 : player.sprinting ? .5 : .39, player.sprinting ? 1.1 : 1);
      }
    }

    if (targetReturnsAt && frame.now >= targetReturnsAt) {
      targetReturnsAt = 0;
      dummy.hp = dummyHealth;
      dummyMarks.clear();
      clearHitProtection();
      onEvent({ type: 'restored' });
    }
    if (dummyStatuses.size) updateDummyStatus();
    for (const [key, status] of personalStatuses) {
      if (status.expires <= frame.now + timeTolerance) clearPersonalStatus(key);
    }
    while (selfStatuses[0]?.at <= frame.now + timeTolerance) {
      const { status, cast } = selfStatuses.shift();
      setPersonalStatus(status, cast);
    }
    const passive = held.passives?.tickPassive;
    if (passive && tickAt(frame.now) !== tickAt(frame.now - delta) && dummy.visible && dummy.hp > 0 &&
        Math.max(Math.abs(dummy.x - player.x), Math.abs(dummy.z - player.z)) <= passive.radius &&
        Math.abs(dummy.y - player.groundY) <= passive.verticalRadius) {
      triggerPassive(passive);
    }
    while (pendingWarps[0]?.at <= frame.now + timeTolerance) {
      const { rule, slot, cast } = pendingWarps.shift();
      performWarp(rule, slot, cast);
    }
    if (recall && frame.now + timeTolerance >= recall.at) {
      const { saved, rule, slot, cast } = recall;
      const markedDamage = rule.damageByStack[frame.marks - 1];
      recall = undefined;
      frame.marks = 0;
      relocate({ x: saved.x, y: saved.groundY, z: saved.z, yaw: saved.yaw, pitch: saved.pitch });
      fx('ring', { x: player.x, y: .08, z: player.z }, 1.25, slot.color, .55);
      playPhase(slot, cast, 'recall');
      if (markedDamage) {
        scheduleHits([{ damage: markedDamage, delay: rule.delay, targetFromHit: 0 }], slot, {
          start: attackOrigin(), yaw: player.yaw, pitch: player.pitch, connected: new Set([0]), soundPhases: cast.soundPhases,
        });
      }
      onEvent({ type: 'recall' });
    }
    if (landing && !height && jumpSpeed === 0) {
      const { slot, cast } = landing;
      landing = undefined;
      swing('slam');
      playPhase(slot, cast, 'landing');
      if (slot.spell.onLandingParticles?.length) scheduleEmitters(slot.spell.onLandingParticles, cast);
      else fx('ring', { x: player.x, y: .075, z: player.z }, Math.min(8, slot.spell.groundImpact?.radius || slot.spell.onLandingHits?.[0]?.range || 4),
        slot.color, .72, cast.yaw, { style: 'slam', color: slot.effect?.color, secondary: slot.effect?.secondary });
      scheduleHits(slot.spell.onLandingHits, slot, cast);
    }
    while (hits[0]?.at <= frame.now + timeTolerance) {
      const { hit, slot, cast, index, at } = hits.shift();
      fire(hit, slot, cast, index, at);
    }
    while (motions[0]?.at <= frame.now + timeTolerance) {
      const { motion, slot, cast } = motions.shift();
      applyMotion(motion, slot, cast);
    }
    while (pendingSounds[0]?.at <= frame.now + timeTolerance) {
      const { cue, position, fieldCast } = pendingSounds.shift();
      playCue(cue.sound, cue.volume, cue.pitch, fieldCast ? fieldCast.field : position);
    }
    while (pendingEmitters[0]?.at <= frame.now + timeTolerance) {
      const { particle, cast, status } = pendingEmitters.shift();
      emit(particle, cast, status);
    }
    advanceProjectiles(delta);
    dummy.hit = Math.max(0, dummy.hit - delta * 4);
  }

  function advance(delta, input) {
    look(input.yaw, input.pitch);
    stepDebt += Math.max(0, delta);
    pendingJump ||= Boolean(input.jump);
    while (stepDebt + timeTolerance >= maximumStep) {
      step(maximumStep, input, pendingJump || input.jumpHeld);
      pendingJump = false;
      stepDebt = Math.max(0, stepDebt - maximumStep);
    }
    updateMelee();
    frame.swing = Math.max(0, 1 - (frame.now - swingAt) / .23);
    frame.protection = Math.max(0, spellProtection.until - tickAt(frame.now));
    frame.effects.length = 0;
    let live = 0;
    for (const effect of effects) {
      if (effect.expires <= frame.now) continue;
      effect.life = (effect.expires - frame.now) / effect.duration;
      frame.effects.push(effect);
      effects[live++] = effect;
    }
    effects.length = live;
    live = 0;
    for (const effect of emitters) {
      if (effect.expires <= frame.now || (effect.status && personalStatuses.get(effect.status.key) !== effect.status)) continue;
      effect.life = (effect.expires - frame.now) / effect.duration;
      if (effect.follow) {
        const anchor = effect.followTarget ? dummy : player;
        positionEmitter(effect, anchor, anchor.yaw, anchor.pitch);
      }
      frame.effects.push(effect);
      emitters[live++] = effect;
    }
    emitters.length = live;
    frame.effects.push(...projectiles);
  }

  function presentationPlayer(output, alpha = clamp(stepDebt / maximumStep, 0, 1)) {
    Object.assign(output, player);
    for (const axis of ['x', 'y', 'z', 'groundY', 'horizontalSpeed', 'verticalSpeed', 'landingStrength']) {
      output[axis] = oldPose[axis] + (player[axis] - oldPose[axis]) * alpha;
    }
    const stride = (player.gait - oldPose.gait + Math.PI * 2) % (Math.PI * 2);
    output.gait = (oldPose.gait + stride * alpha) % (Math.PI * 2);
    return output;
  }

  function cooldown(input) {
    const command = held.commands.get(input);
    const choices = command ? castChoices(command).filter(choice => choice.source === command) : [];
    return choices.length ? Math.min(...choices.map(choiceCooldown)) : 0;
  }

  function remainingCooldown(key) {
    const remaining = (held.readyAt.get(key) || 0) - frame.now;
    return remaining > timeTolerance ? remaining : 0;
  }

  function cooldownFor(key, input) {
    return key === held.key ? cooldown(input) : Math.max(0, (weapons.get(key)?.readyAt.get(input) ?? 0) - frame.now);
  }

  function choiceCooldown({ key, variant, source }) {
    return Math.max(remainingCooldown(key), variant?.baseCooldown ? remainingCooldown(source.input) : 0);
  }

  function isEmpowered(input) {
    const command = held.commands.get(input);
    if (frame.mode !== 'combat' || !command) return false;
    if (castChoices(command).some(choice => choice.source === command && choice.variant)) return true;
    if (frame.nightmareStacks > 0 && command.spell?.nightmareStages?.[frame.nightmareStacks]) return true;
    const combo = held.combos.get(input);
    const stage = combo && combo.expires > frame.now ? combo.next : 0;
    const hits = command.spell?.combo?.[stage]?.hits || command.spell?.hits;
    return Boolean(hits?.some(hit => hit.requiresBuff && activePersonalStatus(hit.requiresBuff)));
  }

  return { frame, advance, look, use, reset, equip, cooldown, isEmpowered, presentationPlayer,
    ...(battle && { receiveTargetPose, receiveImpact, receiveForce, receiveRelocation, cooldownFor, damageVulnerability, activateMatchItem }),
    get canHeal() { return held.canHeal; } };
}

const duelCountdown = 5;
const duelDuration = 300;
const duelIdleMovement = Object.freeze({ forward: 0, strafe: 0, yaw: 0, pitch: 0 });
const duelItemRules = {
  potion: { name: '상급 포션', count: 10, cooldown: 10, duration: 0, consume: true },
  oath: { name: '베르디아의 맹세', count: 1, cooldown: 300, duration: 3, consume: false },
};

function newDuelItems() {
  return Object.fromEntries(Object.entries(duelItemRules).map(([id, rules]) =>
    [id, { count: rules.count, cooldown: 0, active: 0, usedAt: -Infinity }]));
}
const duelObservationInterval = .12;

function duelHitHasDamage(hit) {
  return hit.damage > 0 || hit.statDamage || hit.nightmare?.damage || hit.launchAtTarget?.damage
    || [hit.landing, hit.followUp, hit.flight].some(phase => phase?.hits?.some(duelHitHasDamage));
}

function duelCombatStats({ strength = 100, agility = 100, adventure = 100 } = {}) {
  return {
    maxHp: 15020 + strength * 85 + agility * 10 + adventure * 130,
    attack: strength * 12 + agility * 6 + adventure * 5,
    movement: 1 + agility * .0011 / .2,
    criticalChance: agility * .001,
  };
}

function duelAttackOptions(items) {
  return items.flatMap(item => item.slots.flatMap(slot => {
    const spell = slot.spell;
    if (!spell || spell.enterNightmare) return [];
    const hits = [...(spell.hits ?? []), ...(spell.onLandingHits ?? []), ...(spell.combo ?? []).flatMap(stage => stage.hits ?? [])];
    const damaging = hits.filter(hit => !hit.soundOnly && !hit.forceOnly && !hit.healPercent && duelHitHasDamage(hit));
    const controlling = hits.filter(hit => hit.forceOnly || hit.force || hit.status || hit.statuses?.length);
    const self = [spell.status, ...(spell.statuses ?? [])].filter(status => status?.target === 'self');
    const guard = self.some(status => /무적|정화|저항/.test(status.label || ''));
    const setup = slot.input !== 'l' && (spell.recall || spell.nightmareCharge || self.some(status => status.buff || status.speedMultiplier > 1));
    const refill = spell.energyDelta > 0 && slot.input !== 'l';
    if (!damaging.length && !controlling.length && !guard && !setup && !refill && slot.input !== 'l') return [];
    const reaches = [...damaging, ...controlling];
    const moves = spell.motion?.some(motion => (motion.speed ?? motion.forwardVelocity) > .1);
    const range = Math.max(slot.input === 'l' ? meleeReach : 0, ...reaches.map(hit => {
      if (spell.groundTarget) return spell.groundTarget.range;
      return (hit.range ?? hit.radius ?? spell.targetRange ?? 5) + (hit.shape !== 'projectile' && moves ? 1.25 : 0);
    }));
    const projectile = reaches.find(hit => hit.shape === 'projectile' && !hit.homing);
    const target = Boolean(spell.requireTarget || spell.destination || reaches.some(hit => hit.shape === 'target'));
    return [{ item, slot, range: clamp(range || (guard || setup || refill ? 10 : 7), 1.5, 24),
      ground: Boolean(spell.groundTarget), target, projectileSpeed: projectile?.speed || 0,
      damaging: damaging.length > 0, controlling: controlling.length > 0, guard, setup, refill,
      mixedRange: !!projectile && damaging.some(hit => hit.shape !== 'projectile' && (hit.range ?? hit.radius ?? 5) <= 8),
      power: Math.max(0, ...damaging.map(hit => hit.damage || hit.nightmare?.damage || hit.launchAtTarget?.damage || 0)),
    }];
  }));
}

function shortestTurn(current, target) {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

function duelWallClearance(fighter, yaw, realm, side) {
  const [edge, near, far] = movementBounds[realm];
  const x = fighter.x + Math.cos(yaw) * side * 2.2;
  const z = fighter.z - Math.sin(yaw) * side * 2.2;
  return Math.min(edge - Math.abs(x), z - near, far - z);
}

function createArenaDuel(item, onEvent, options) {
  const { opponent, opponentSupport, difficulty, stats, opponentStats, duration = duelDuration, random = Math.random } = options;
  const adaptive = difficulty === 'adaptive';
  const veteran = difficulty === 'veteran';
  const playerStats = duelCombatStats(stats);
  const rivalStats = duelCombatStats(opponentStats);
  const kit = [opponent, opponentSupport].filter(Boolean);
  const attacks = duelAttackOptions(kit);
  const primaryAttack = attacks.find(({ item, slot }) => item === opponent && slot.input === 'l');
  const ranged = primaryAttack?.range > 8 && (!adaptive || !primaryAttack.mixedRange);
  const duel = { phase: 'ready', result: null, remaining: duration, countdown: duelCountdown,
    playerMaxHp: playerStats.maxHp, opponentName: opponent.name, telegraph: '', adaptation: '' };
  let stepDebt = 0;
  let pendingJump = false;
  let planned;
  let decideAt = 0;
  let nextStrafeAt = 0;
  let strafeSide = 1;
  let observation;
  let nextObservationAt = 0;
  let threat;
  let recoveryUntil = 0;
  let guardUntil = 0;
  const observedCasts = new Map();

  function sideOptions(ownStats, targetStats, spawn, target) {
    return { stats: ownStats, targetStats, spawn, random,
      targetRealm: () => target().frame.realm,
      targetDefense: melee => target().damageVulnerability(melee),
      targetImpact: status => target().receiveImpact(status),
      targetForce: (x, z, vertical) => target().receiveForce(x, z, vertical),
      targetRelocate: (position, realm) => target().receiveRelocation(position, realm),
    };
  }

  const own = buildArenaWorld(item, event => {
    if (event.type === 'hit') rival.frame.playerHealth = event.hp;
    if (adaptive && event.type === 'cast') observeCast(event);
    onEvent(event);
  }, sideOptions(playerStats, rivalStats, { x: 0, z: -1.5, yaw: 0 }, () => rival));

  const rival = buildArenaWorld(opponent, event => {
    if (event.type === 'hit') {
      own.frame.playerHealth = event.hp;
      onEvent({ ...event, type: 'duel-hit' });
    } else if (event.type === 'sound') {
      const { player } = own.frame;
      const dx = event.position.x - player.x;
      const dz = event.position.z - player.z;
      const distance = Math.hypot(dx, dz);
      const pan = (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / Math.max(2, distance);
      onEvent({ type: 'sound', cue: { ...event.cue, pan, volume: event.cue.volume * 8 / Math.max(8, distance) } });
    }
  }, sideOptions(rivalStats, playerStats, { x: 0, z: 9, yaw: Math.PI }, () => own));

  const frame = own.frame;
  frame.duel = duel;

  function sync() {
    own.receiveTargetPose(rival.frame);
    rival.receiveTargetPose(frame);
  }

  function updateDuelItems() {
    for (const [items, now] of [[duel.items, frame.now], [duel.rivalItems, rival.frame.now]]) {
      for (const [id, state] of Object.entries(items)) {
        const rules = duelItemRules[id];
        state.cooldown = Math.max(0, state.usedAt + rules.cooldown - now);
        state.active = Math.max(0, state.usedAt + rules.duration - now);
      }
    }
  }

  function useDuelItem(side, item) {
    if (duel.phase !== 'fighting' || !Object.hasOwn(duelItemRules, item)) return false;
    const fighter = side === 'rival' ? rival : own;
    const state = (side === 'rival' ? duel.rivalItems : duel.items)[item];
    const rules = duelItemRules[item];
    if (!state.count || fighter.frame.now < state.usedAt + rules.cooldown - timeTolerance) return false;
    const amount = fighter.activateMatchItem(item, options.oathSlot);
    if (amount === undefined) return false;
    if (rules.consume) state.count--;
    state.usedAt = fighter.frame.now;
    updateDuelItems();
    sync();
    onEvent({ type: 'duel-item', item, side: side === 'rival' ? 'opponent' : 'player', amount, name: rules.name });
    return true;
  }

  function reset() {
    own.reset();
    rival.equip(opponent);
    rival.reset();
    duel.items = newDuelItems();
    duel.rivalItems = newDuelItems();
    Object.assign(duel, { phase: 'ready', result: null,
      remaining: duration, countdown: duelCountdown, telegraph: '', adaptation: '' });
    planned = undefined;
    decideAt = .35;
    nextStrafeAt = 0;
    strafeSide = random() < .5 ? -1 : 1;
    observation = threat = undefined;
    nextObservationAt = recoveryUntil = guardUntil = 0;
    observedCasts.clear();
    pendingJump = false;
    stepDebt = 0;
    sync();
  }

  function startDuel() {
    if (duel.phase !== 'ready') return false;
    duel.phase = 'countdown';
    return true;
  }

  function finish() {
    if (duel.phase !== 'fighting' || (frame.playerHealth > 0 && frame.dummy.hp > 0 && duel.remaining > timeTolerance)) return;
    const result = frame.playerHealth <= 0 && frame.dummy.hp > 0 ? 'loss'
      : frame.playerHealth > 0 && frame.dummy.hp <= 0 ? 'win' : 'draw';
    Object.assign(duel, { phase: 'finished', result, telegraph: '' });
    frame.player.moving = frame.player.sprinting = frame.dummy.moving = frame.dummy.sprinting = false;
    onEvent({ type: 'duel-finished', result });
  }

  function observeCast({ input, sourceInput, recorded }) {
    if (!rival.frame.dummy.visible || rival.frame.dummy.invisible || sourceInput !== input) return;
    const { player, now, weaponKey } = frame;
    const fighter = rival.frame.player;
    const distance = Math.hypot(player.x - fighter.x, player.z - fighter.z);
    const key = `${weaponKey}/${input}`;
    const previous = observedCasts.get(key);
    const interval = previous && now - previous.at > .12 ? now - previous.at : previous?.interval;
    const count = (previous?.count ?? 0) + 1;
    const far = (previous?.far ?? 0) * .65 + Number(distance > 7.5);
    const rhythm = input !== 'l' && count >= 3 && interval >= .6 && interval <= 12
      && Math.abs(interval - previous.interval) < interval * .24;
    observedCasts.set(key, { at: now, count, far, interval, rhythm });
    if (input !== 'l' && (recorded || input === 'sr' || input === 'sl')) {
      threat = { reactsAt: now + .15, until: now + (input === 'sr' ? .66 : .43), dodge: distance < 8.4 };
      if (count >= 2) recoveryUntil = now + clamp((interval ?? 2) * .45, .8, 1.5);
    }
  }

  function observeOpponent(now, distance, dx, dz) {
    if (now < nextObservationAt) return;
    nextObservationAt = now + duelObservationInterval;
    const { x, z } = frame.player;
    const previous = observation;
    if (!previous || now - previous.at > .3) {
      observation = { x, z, at: now, vx: 0, vz: 0, rush: 0, retreat: 0, lateral: 0 };
      return;
    }
    const delta = Math.max(duelObservationInterval, now - previous.at);
    const moveX = clamp((x - previous.x) / delta, -12, 12);
    const moveZ = clamp((z - previous.z) / delta, -12, 12);
    const radial = (dx * moveX + dz * moveZ) / Math.max(distance, .1);
    const lateral = (dz * moveX - dx * moveZ) / Math.max(distance, .1);
    observation = { x, z, at: now, vx: previous.vx * .55 + moveX * .45, vz: previous.vz * .55 + moveZ * .45,
      rush: previous.rush * .78 + Number(radial < -1.55) * .22,
      retreat: previous.retreat * .8 + Number(radial > 1.5 && distance > 5.5) * .2,
      lateral: previous.lateral * .78 + Number(Math.abs(lateral) > 2.1 && Math.abs(lateral) > Math.abs(radial)) * .22,
    };
  }

  function readOpponent(now) {
    if (!observation) return '';
    if (now < recoveryUntil && now > (threat?.until ?? 0)) return 'punish';
    if (observation.rush > .44) return 'rush';
    if (observation.lateral > .46 && observation.lateral > observation.retreat) return 'strafe';
    if (observation.retreat > .45) return 'ranged';
    for (const cast of observedCasts.values()) {
      if (now - cast.at < 5 && cast.count >= 2 && cast.far > 1.45) return 'ranged';
    }
    return '';
  }

  function expectsAttack(now, distance) {
    if (distance >= 8.4) return false;
    for (const cast of observedCasts.values()) {
      if (cast.rhythm && now >= cast.at + cast.interval - .24 && now <= cast.at + cast.interval + .14) return true;
    }
    return false;
  }

  function chooseAttack(distance, now) {
    let selected;
    let best = 0;
    const opponentGuarded = adaptive && frame.playerStatus.includes('무적');
    const incoming = adaptive && threat?.reactsAt <= now && threat.until > now;
    for (const choice of attacks) {
      const { item, slot, range, damaging, controlling, guard, setup, refill, power } = choice;
      if (distance > range - .2 || rival.cooldownFor(item.key, slot.input) > timeTolerance) continue;
      const { energyDelta = 0 } = slot.spell;
      if (energyDelta < 0 && rival.frame.weaponKey === item.key && rival.frame.energy < -energyDelta) continue;
      if (refill && !damaging && rival.frame.weaponKey === item.key && rival.frame.energy >= 15) continue;
      if (slot.input === 'sr' && now < (adaptive ? 2.5 : veteran ? 4 : 7)) continue;
      if (slot.spell.nightmareCharge && rival.frame.nightmareStacks >= 3) continue;
      if (opponentGuarded && damaging && slot.input !== 'l') continue;
      if (!damaging && guard && !incoming && (rival.frame.playerHealth > rivalStats.maxHp * .67 || now < guardUntil)) continue;
      const empowered = item.key === rival.frame.weaponKey && rival.isEmpowered(slot.input);
      let priority = slot.input === 'l' ? .45 : slot.input === 'sr' ? 1.48 : 1.05;
      if (adaptive || veteran) {
        priority += Math.min(.95, power / 14000);
        if (slot.input === 'l' && empowered) priority += 1.45;
        if (!damaging && setup && distance < (ranged ? 11 : 6)) priority += .25;
        if (controlling && distance < 6.5 && !frame.playerStatus.includes('기절')) priority += .40;
        if (guard && incoming && now >= guardUntil) priority += 1.7;
        if (adaptive && duel.adaptation === 'punish' && damaging) priority += .35;
        if (adaptive && duel.adaptation === 'strafe' && (choice.target || controlling)) priority += .30;
      }
      const rating = priority * (adaptive ? .89 + random() * .22 : .62 + random() * .76) * (item === opponent ? 1 : .90);
      if (rating > best) {
        selected = choice;
        best = rating;
      }
    }
    if (!selected && distance < 2.9) {
      selected = { item: opponent, slot: { input: 'l', name: '기본 공격' }, range: meleeReach };
    }
    return selected;
  }

  function rivalTurn() {
    const now = rival.frame.now;
    if (rival.frame.realm !== frame.realm || rival.frame.playerHealth <= 0 || rival.frame.dummy.invisible) {
      planned = undefined;
      duel.telegraph = '';
      duel.adaptation = '';
      observation = undefined;
      rival.advance(maximumStep, duelIdleMovement);
      return;
    }
    const fighter = rival.frame.player;
    const dx = frame.player.x - fighter.x;
    const dz = frame.player.z - fighter.z;
    const distance = Math.hypot(dx, dz);
    if (adaptive) {
      observeOpponent(now, distance, dx, dz);
      duel.adaptation = readOpponent(now);
    }
    const lead = adaptive && observation && planned?.projectileSpeed && !planned.target && !planned.ground
      ? Math.min(.34, distance / planned.projectileSpeed * .78) : 0;
    const aimedX = dx + (observation?.vx ?? 0) * lead;
    const aimedZ = dz + (observation?.vz ?? 0) * lead;
    const targetYaw = Math.atan2(aimedX, aimedZ);
    const aimHeight = planned?.ground ? 0 : frame.player.groundY + 1.1;
    const targetPitch = Math.atan2(aimHeight - fighter.y, Math.max(Math.hypot(aimedX, aimedZ), .01));
    const yawError = shortestTurn(fighter.yaw, targetYaw);
    const pitchError = targetPitch - fighter.pitch;
    const yawSpeed = (adaptive ? 11 : veteran ? 9 : 6) * maximumStep;
    const pitchSpeed = (adaptive ? 9 : veteran ? 7 : 5) * maximumStep;
    const yaw = clamp(yawError, -yawSpeed, yawSpeed);
    const pitch = clamp(pitchError, -pitchSpeed, pitchSpeed);
    if (now >= nextStrafeAt) {
      nextStrafeAt = now + (adaptive ? .37 : .65) + random() * .9;
      if (random() < .75) strafeSide = -strafeSide;
    }
    const stance = duel.adaptation;
    const dodging = adaptive && (expectsAttack(now, distance) || threat?.dodge && threat.reactsAt <= now && threat.until >= now);
    let preferredRange = ranged ? 7.5 : 2.8;
    if (stance === 'rush') preferredRange = ranged ? 10 : 4.5;
    if (stance === 'ranged' || stance === 'punish') preferredRange = ranged && stance === 'ranged' ? 5.2 : 2.4;
    let forward = distance > preferredRange + .85 ? 1 : distance < preferredRange - 1.2 ? -.66 : distance > preferredRange ? .24 : 0;
    let strafe = distance > preferredRange + 4 ? 0 : strafeSide * (adaptive ? .85 : veteran ? .8 : .44);
    if (adaptive && (strafe || dodging)) {
      if (duelWallClearance(fighter, targetYaw, frame.realm, strafeSide) < .25
          && duelWallClearance(fighter, targetYaw, frame.realm, -strafeSide) > .25) strafeSide *= -1;
      strafe = strafeSide * (dodging ? 1 : .85);
    }
    if (dodging) forward = distance < 6 ? -.85 : 0;
    else if (planned?.damaging && distance > planned.range - .55) forward = Math.max(forward, .7);
    rival.advance(maximumStep, { forward, strafe, yaw, pitch, sprint: !planned && distance > preferredRange + 1.6 });

    if (planned && now >= planned.at) {
      const aimTolerance = planned.target ? Math.atan2(.55, Math.max(distance, .1)) : adaptive && planned.projectileSpeed ? .17 : .45;
      const ready = distance <= planned.range + .5 && Math.abs(yawError) <= aimTolerance && Math.abs(pitchError) <= (planned.ground ? .08 : aimTolerance);
      if (planned.consume) {
        useDuelItem('rival', planned.consume);
      } else if (ready) {
        rival.equip(planned.item);
        rival.use(planned.slot.input);
        if (planned.guard) guardUntil = now + 5;
      } else if (adaptive && now < planned.at + .18 && distance <= planned.range + .5) {
        return;
      }
      planned = undefined;
      duel.telegraph = '';
      decideAt = now + (adaptive ? .12 + random() * .13 : (veteran ? .21 : .43) + random() * .27);
    }
    if (!planned && now >= decideAt && Math.abs(yawError) < .65) {
      const health = rival.frame.playerHealth / rivalStats.maxHp;
      const items = duel.rivalItems;
      const ready = id => items[id].count > 0 && now + timeTolerance >= items[id].usedAt + duelItemRules[id].cooldown;
      const oath = adaptive && ready('oath') && health < .26 && dodging;
      const potion = ready('potion') && now > 5
        && health < (adaptive ? .43 : veteran ? .34 : .27) && (adaptive || distance > 5.5);
      if (oath || potion) {
        planned = { consume: oath ? 'oath' : 'potion', at: now + (adaptive ? .38 : .58) };
        duel.telegraph = oath ? '베르디아 맹세' : '상급 포션';
        return;
      }
      const choice = chooseAttack(distance, now);
      if (choice) {
        const duration = choice.slot.input === 'l' ? (adaptive ? .14 : .18) : adaptive ? .24 : veteran ? .29 : .46;
        planned = { ...choice, at: now + duration };
        duel.telegraph = choice.slot.name;
      } else decideAt = now + .15;
    }
  }

  function advance(delta, input) {
    if (duel.phase === 'finished') return;
    own.look(input.yaw || 0, input.pitch || 0);
    if (duel.phase === 'ready') return;
    stepDebt += Math.max(0, delta);
    if (duel.phase === 'fighting') pendingJump ||= Boolean(input.jump);
    const movement = { ...input, yaw: 0, pitch: 0 };
    let advanced = false;
    while (stepDebt + timeTolerance >= maximumStep && duel.phase !== 'finished') {
      stepDebt = Math.max(0, stepDebt - maximumStep);
      if (duel.phase === 'countdown') {
        duel.countdown = Math.max(0, duel.countdown - maximumStep);
        if (duel.countdown <= timeTolerance) {
          duel.countdown = 0;
          duel.phase = 'fighting';
        }
        continue;
      }
      movement.jump = pendingJump;
      pendingJump = false;
      own.advance(maximumStep, movement);
      sync();
      rivalTurn();
      sync();
      advanced = true;
      duel.remaining = Math.max(0, duel.remaining - maximumStep);
      finish();
    }
    if (advanced) {
      frame.effects.push(...rival.frame.effects);
      updateDuelItems();
    }
  }

  function use(input) {
    if (duel.phase !== 'fighting') return;
    own.use(input);
    sync();
    finish();
  }

  reset();
  return { frame, advance, use, reset, startDuel, useDuelItem: item => useDuelItem('player', item),
    look: own.look, equip: own.equip, cooldown: own.cooldown,
    isEmpowered: own.isEmpowered, presentationPlayer: output => own.presentationPlayer(output, clamp(stepDebt / maximumStep, 0, 1)),
    get canHeal() { return own.canHeal; } };
}
