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
const terminalLeapVelocity = -gravityPerTick * verticalDrag / (1 - verticalDrag);
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
export const arenaMovementSounds = { step: 'block.stone.step', landing: 'entity.player.small_fall' };

function direction(yaw, pitch = 0) {
  return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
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
  const damaging = hit => hit.damage > 0 || hit.landing?.hits?.some(stage => stage.damage > 0)
    || hit.flight?.hits?.some(stage => stage.damage > 0);
  return Boolean(spell?.hits?.some(damaging) || spell?.onLandingHits?.some(damaging) || spell?.recall?.damageByStack.length
    || spell?.combo?.some(stage => stage.hits?.some(damaging)));
}

export function createArenaWorld(slots, onEvent = () => {}, meleeProfile) {
  const commands = new Map(slots.map(slot => [slot.input, slot]));
  const readyAt = new Map();
  const combos = new Map();
  const startingPose = {
    x: 0, y: eyeHeight, z: -1.5, yaw: 0, pitch: 0, groundY: 0, gait: 0,
    moving: false, crouch: false, sprinting: false, grounded: true, horizontalSpeed: 0, verticalSpeed: 0, landingStrength: 0,
  };
  const player = { ...startingPose };
  const oldPose = { ...player };
  const dummyStart = { x: 0, y: 0, z: 3.1 };
  const dummy = { ...dummyStart, hp: dummyHealth, maxHp: dummyHealth, hit: 0 };
  const melee = { strength: 1, inReach: false, canCrit: false, hits: 0 };
  const frame = { player, dummy, melee, effects: [], swing: 0, now: 0, totalDamage: 0, strikes: 0, blocked: 0, protection: 0,
    status: '', playerStatus: '', marks: 0, view: 'first', plunging: false, swingStyle: 'sweep' };
  const hits = [];
  const motions = [];
  const selfStatuses = [];
  const effects = [];
  const emitters = [];
  const pendingEmitters = [];
  const projectiles = [];
  const pendingSounds = [];
  let height = 0;
  let jumpSpeed = 0;
  let velocityX = 0;
  let velocityZ = 0;
  let dummyVelocityX = 0;
  let dummyVelocityZ = 0;
  let distanceToStep = footstepDistance;
  let swingAt = -1;
  let dash;
  let landing;
  let targetReturnsAt = 0;
  let statusUntil = 0;
  let personalStatus;
  let skillBuff;
  let recall;
  let protectedUntil = 0;
  let lastDamage = 0;
  let lastMeleeTick = -Infinity;
  let stepDebt = 0;
  let pendingJump = false;
  let leap;
  const meleeSpeed = Number.isFinite(meleeProfile?.speed) && meleeProfile.speed > 0 ? meleeProfile.speed : 4;

  function reset() {
    Object.assign(player, startingPose);
    Object.assign(oldPose, startingPose);
    Object.assign(melee, { strength: 1, inReach: false, canCrit: false, hits: 0 });
    Object.assign(dummy, dummyStart, { hp: dummyHealth, hit: 0 });
    Object.assign(frame, { now: 0, swing: 0, totalDamage: 0, strikes: 0, blocked: 0, protection: 0,
      status: '', playerStatus: '', marks: 0, plunging: false, swingStyle: 'sweep' });
    frame.effects.length = 0;
    readyAt.clear();
    combos.clear();
    hits.length = motions.length = selfStatuses.length = projectiles.length = effects.length = pendingSounds.length = 0;
    emitters.length = pendingEmitters.length = 0;
    height = jumpSpeed = velocityX = velocityZ = targetReturnsAt = statusUntil = protectedUntil = lastDamage = 0;
    dummyVelocityX = dummyVelocityZ = 0;
    distanceToStep = footstepDistance;
    stepDebt = 0;
    pendingJump = false;
    lastMeleeTick = -Infinity;
    swingAt = -1;
    dash = landing = personalStatus = skillBuff = recall = leap = undefined;
    updateMelee();
  }

  function move(x, z) {
    x = clamp(x, -10.65, 10.65);
    z = clamp(z, -4.65, 20.65);
    let dx = x - dummy.x;
    let dz = z - dummy.z;
    const distance = Math.hypot(dx, dz);
    const clearance = dummy.hp > 0 && height < 1.55 ? 0.68 : 0;
    if (distance < clearance) {
      if (distance < .001) {
        dx = player.x - dummy.x;
        dz = player.z - dummy.z;
        if (!dx && !dz) dz = -1;
      }
      const normal = Math.hypot(dx, dz);
      x = dummy.x + dx / normal * clearance;
      z = dummy.z + dz / normal * clearance;
    }
    player.x = clamp(x, -10.65, 10.65);
    player.z = clamp(z, -4.65, 20.65);
  }

  function relocate(x, z) {
    const from = { ...player };
    move(x, z);
    if (Math.hypot(player.x - from.x, player.z - from.z) > .45) {
      velocityX = velocityZ = player.horizontalSpeed = 0;
      Object.assign(oldPose, player);
      onEvent({ type: 'warp', from });
    }
  }

  function targetPoint() {
    return { x: dummy.x, y: dummy.y + 1.04, z: dummy.z };
  }

  function aimAtDummy(origin, radius, range, vector) {
    return [.48, 1.04, 1.56].some(y => inAim(origin, { x: dummy.x, y: dummy.y + y, z: dummy.z }, radius, range, vector));
  }

  function fx(kind, position, radius, color, duration, yaw = player.yaw, theme) {
    if (effects.length >= 30) effects.shift();
    const lifetime = theme?.duration ? clamp(theme.duration, duration, 1.45) : duration;
    effects.push({ kind, ...position, yaw, radius: theme?.radius ?? radius, color: theme?.color || color,
      secondary: theme?.secondary, style: theme?.style, duration: lifetime, expires: frame.now + lifetime, life: 1 });
  }

  function emit(particle, cast) {
    const base = particle.center === 'field' ? cast.field : particle.center === 'cast' ? cast.feet : cast.origin || player;
    if (!base || !(particle.duration > 0)) return;
    const duration = particle.duration / 1000;
    if (emitters.length >= 24) emitters.shift();
    emitters.push({ kind: 'particles', pattern: particle.pattern, x: base.x, z: base.z,
      y: (base === player ? base.groundY : base.y) + (particle.height || 0), follow: particle.follow, height: particle.height || 0,
      yaw: cast.yaw, pitch: cast.pitch, duration, expires: frame.now + duration, life: 1 });
  }

  function scheduleEmitters(particles, cast) {
    for (const particle of particles || []) {
      if (particle.delay > 0) pendingEmitters.push({ particle, cast, at: frame.now + particle.delay / 1000 });
      else emit(particle, cast);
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
    onEvent({ type: 'sound', cue: { sound, volume, pitch, pan } });
  }

  function playPhase(slot, cast, phase, position = phase === 'impact' ? dummy : undefined) {
    if (!slot.sounds?.length) return;
    cast.soundPhases ??= new Set();
    if (cast.soundPhases.has(phase)) return;
    cast.soundPhases.add(phase);
    for (const cue of slot.sounds) {
      if (cue.phase !== phase) continue;
      const source = cue.center === 'field' ? cast.field : position;
      if (cue.delay > 0) pendingSounds.push({ cue, position: source, at: frame.now + cue.delay / 1000 });
      else playCue(cue.sound, cue.volume, cue.pitch, source);
    }
    pendingSounds.sort((first, second) => first.at - second.at);
  }

  function damage(hitspec, slot, time = frame.now) {
    if (dummy.hp <= 0) return;
    const incoming = hitspec.damage;
    const tick = tickAt(time);
    const protectedHit = tick < protectedUntil;
    // The first half of the usual 20-tick hurt timer only accepts an increase.
    const amount = protectedHit ? Math.max(0, incoming - lastDamage) : incoming;
    if (amount > 0) {
      if (!protectedHit) protectedUntil = tick + protectionTicks;
      lastDamage = incoming;
      dummy.hp = Math.max(0, dummy.hp - amount);
      if (!protectedHit) dummy.hit = 1;
      frame.totalDamage += amount;
      frame.strikes += 1;
      if (hitspec.melee) melee.hits += 1;
      if (personalStatus?.endsOnDamageDealt) {
        personalStatus = undefined;
        frame.playerStatus = '';
      }
      if (hitspec.visual !== false && !hitspec.particleTrail) fx('ring', { x: dummy.x, y: .09, z: dummy.z }, .82, '#ffb77c', .33);
      if (recall && frame.now >= recall.nextMark) {
        frame.marks = Math.min(frame.marks + 1, recall.rule.damageByStack.length);
        recall.nextMark = frame.now + recall.rule.stackLock / 1000;
      }
      if (!dummy.hp) {
        targetReturnsAt = frame.now + 2.5;
        frame.marks = 0;
      }
      onEvent({ type: 'hit', name: slot.name, amount, hp: dummy.hp, partial: protectedHit,
        melee: hitspec.melee, critical: hitspec.critical });
      if (hitspec.melee) playCue(hitspec.critical ? 'arena.melee.critical' : 'arena.melee.normal');
    } else if (incoming > 0) {
      frame.blocked += 1;
      onEvent({ type: 'blocked', name: slot.name, remainingTicks: protectedUntil - tick });
      if (hitspec.melee) playCue('arena.melee.blocked', .5);
    }
    const status = hitspec.status || slot.spell?.status;
    if (status?.label && status.ms > 0 && status.target !== 'self') {
      frame.status = status.label;
      statusUntil = frame.now + status.ms / 1000;
    }
  }

  function updateMelee() {
    melee.strength = clamp((tickAt(frame.now) - lastMeleeTick + .5) * meleeSpeed / ticksPerSecond, 0, 1);
    const vector = direction(player.yaw, player.pitch);
    const contact = dummy.hp > 0 ? meleeContact(player, dummy, vector) : undefined;
    melee.inReach = Boolean(contact);
    melee.canCrit = melee.inReach && height > .02 && jumpSpeed < 0 && !player.sprinting && melee.strength > .9;
    const depth = Math.max(meleeReach + .1, Math.hypot(player.x - dummy.x, player.z - dummy.z));
    frame.aimPoint = contact || { x: player.x + vector[0] * depth, y: player.y + vector[1] * depth, z: player.z + vector[2] * depth };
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
    const cast = { contact, yaw: player.yaw };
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

  function applyForce(origin, { radius, speed }) {
    const dx = dummy.x - origin.x;
    const dz = dummy.z - origin.z;
    const distance = Math.hypot(dx, dummy.y - origin.y, dz);
    if (dummy.hp > 0 && distance > timeTolerance && distance <= radius) {
      dummyVelocityX = dx * speed / distance;
      dummyVelocityZ = dz * speed / distance;
    }
  }

  function fire(hitspec, slot, cast, index, time = frame.now) {
    if (hitspec.melee) {
      if (dummy.hp <= 0) return;
      const { critical } = hitspec;
      fx(critical ? 'ring' : 'slash', cast.contact, critical ? .79 : .62, critical ? '#ffd48a' : '#d9eee2',
        critical ? .5 : .27, cast.yaw, { style: critical ? 'critical' : 'slash', secondary: critical ? '#f08c43' : '#8eaf9e' });
      damage(hitspec, slot, time);
      return;
    }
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
      if (cast.connected.has(targetFromHit) && dummy.hp > 0) {
        cast.connected.add(index);
        playPhase(slot, cast, 'impact');
        damage(hitspec, slot, time);
      }
      return;
    }
    const centerPoint = center === 'cast' ? cast.start : center === 'field' ? cast.field : cast.origin || attackOrigin();
    if (!centerPoint) return;
    const origin = { ...centerPoint };
    if (hitspec.force) {
      applyForce(origin, hitspec.force);
      return;
    }
    if (Number.isFinite(hitspec.originHeight)) {
      const groundY = center === 'cast' ? cast.feet?.y : center === 'field' ? cast.field.y : cast.launchGround ?? player.groundY;
      origin.y = (groundY ?? player.groundY) + hitspec.originHeight;
    }
    const aim = hitspec.liveAim ? player : cast;
    const yaw = aim.yaw + (hitspec.yawOffset || 0) * Math.PI / 180;
    const vector = direction(yaw, hitspec.flatAim ? 0 : aim.pitch);
    if (center === 'forward' && Number.isFinite(offset)) {
      origin.x += Math.sin(cast.yaw) * offset;
      origin.z += Math.cos(cast.yaw) * offset;
    }
    if (hitspec.placeField) cast.field = { ...origin };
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
        const magnitude = Math.hypot(...vector);
        for (let axis = 0; axis < 3; axis++) vector[axis] /= magnitude;
      }
      if (projectiles.length >= 24) projectiles.shift();
      projectiles.push({
        ...origin, vector, speed: speed > 0 ? speed : 22, remaining: range,
        radius: radius || .27, kind: 'projectile', yaw, color: tint, secondary: theme?.secondary,
        style: theme?.style, particleTrail: hitspec.particleTrail, particleColor: hitspec.particleColor, life: 1, hitspec, slot, cast, index,
        nextPulse: frame.now + (hitspec.flight?.interval || 0) / 1000,
      });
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
    if (connected && dummy.hp > 0) {
      cast.connected.add(index);
      playPhase(slot, cast, 'impact');
      if (!soundOnly) damage(hitspec, slot, time);
    }
    else if (visual && !soundOnly) onEvent({ type: 'miss', name: slot.name });
  }

  function attackOrigin() { return { x: player.x, y: player.y - .12, z: player.z }; }

  function applyMotion(motion, slot, cast) {
    if (motion.physical) {
      const impulse = (motion.forwardVelocity || 0) * ticksPerSecond;
      velocityX = Math.sin(cast.yaw) * impulse;
      velocityZ = Math.cos(cast.yaw) * impulse;
    } else if (motion.forwardVelocity) dash = { remaining: .19, speed: clamp(motion.forwardVelocity * 18, -34, 34), yaw: cast.yaw };
    if (motion.upwardVelocity) {
      leap = { height, velocity: motion.upwardVelocity, at: frame.now };
      jumpSpeed = leap.velocity * ticksPerSecond;
      frame.plunging = Boolean(motion.drop && height > 0);
      if (jumpSpeed > 0 && (slot.spell?.onLandingHits?.length || slot.spell?.groundImpact)) {
        landing = { slot, cast };
        fx('ring', { x: player.x, y: .05, z: player.z }, 1.65, slot.color, .47, cast.yaw,
          { style: 'pillar', color: slot.effect?.color, secondary: slot.effect?.secondary });
      }
    }
  }

  function setPersonalStatus(status) {
    personalStatus = { ...status, expires: frame.now + status.ms / 1000 };
    if (status.buff) skillBuff = personalStatus;
    frame.playerStatus = status.label;
  }

  function use(input) {
    const meleeUsed = input === 'l' && useMelee();
    if (input === 'l' && !meleeUsed) swing('sweep');
    const command = commands.get(input);
    if (!command) return;
    const remaining = cooldown(input);
    if (remaining > 0) {
      if (!meleeUsed) onEvent({ type: 'cooldown', name: command.name, remaining });
      return;
    }
    const stages = command.spell?.combo;
    const previousCombo = combos.get(input);
    const stage = previousCombo && previousCombo.expires > frame.now ? previousCombo.next : 0;
    const variant = command.spell?.buffed;
    const buffActive = variant && skillBuff?.buff === variant.requires && skillBuff.expires > frame.now;
    const slot = buffActive ? { ...command, spell: { ...command.spell, ...variant }, sounds: variant.sounds || command.sounds }
      : stages?.length ? { ...command, spell: { ...command.spell, ...stages[stage] } } : command;
    const spell = slot.spell;
    const feet = { x: player.x, y: player.groundY, z: player.z };
    const cast = { yaw: player.yaw, pitch: player.pitch, start: attackOrigin(), feet, field: spell?.field ? feet : undefined, connected: new Set() };
    const targetRange = spell?.targetRange || spell?.teleport;
    const aim = direction(cast.yaw, cast.pitch);
    const aimed = dummy.hp > 0 && targetRange > 0 && aimAtDummy(player, dummyRadius, targetRange, aim);
    if (spell?.requireTarget && !aimed) {
      if (!meleeUsed) onEvent({ type: 'aim-needed', name: slot.name });
      return;
    }
    readyAt.set(input, frame.now + Math.max(slot.cooldown || 0, spell?.nextCooldown || 0, .15));
    if (stages?.length) {
      const expires = spell.comboResetMs > 0 ? frame.now + spell.comboResetMs / 1000 : Infinity;
      combos.set(input, { next: (stage + 1) % stages.length, expires });
    }
    swing(input === 'l' || input === 'sl' ? 'sweep' : spell?.hits?.[0]?.shape === 'projectile' ? 'thrust' : 'cast');
    onEvent({
      type: 'cast', name: slot.name, input,
      recorded: hasArenaDamage(spell),
    });
    playPhase(slot, cast, 'cast');
    if (!spell) return;
    if (!spell.particles?.length && slot.effect && !spell.hits?.some(hit => !hit.soundOnly)) {
      fx('ring', { x: player.x, y: .08, z: player.z }, 1.5, slot.color, .42, cast.yaw, slot.effect);
    }
    if (aimed && spell.swapTarget) {
      const { x, z } = dummy;
      Object.assign(dummy, { x: player.x, z: player.z });
      dummyVelocityX = dummyVelocityZ = 0;
      relocate(x, z);
      playPhase(slot, cast, 'impact');
    } else if (aimed && spell.teleport > 0 && (targetRange === spell.teleport || aimAtDummy(player, dummyRadius, spell.teleport, aim))) {
      const side = spell.teleportMode === 'to-target' ? -1 : 1;
      const distance = (spell.teleportOffset || 1.13) * side;
      relocate(dummy.x + Math.sin(cast.yaw) * distance, dummy.z + Math.cos(cast.yaw) * distance);
      cast.yaw = Math.atan2(dummy.x - player.x, dummy.z - player.z);
      player.yaw = cast.yaw;
    }
    if (spell.status?.target === 'self') {
      if (spell.status.delay > 0) selfStatuses.push({ status: spell.status, at: frame.now + spell.status.delay / 1000 });
      else setPersonalStatus(spell.status);
    }
    if (spell.recall) {
      recall = { rule: spell.recall, slot, cast, saved: { ...player }, at: frame.now + spell.recall.duration / 1000, nextMark: 0 };
      frame.marks = 0;
      fx('ring', { x: player.x, y: .08, z: player.z }, 1.25, slot.color, .9);
    }
    if (spell.dash > 0) dash = { remaining: .21, speed: spell.dash / .21, yaw: cast.yaw };
    scheduleEmitters(spell.particles, cast);
    scheduleHits(spell.hits, slot, cast);
    for (const motion of spell.motion || []) {
      if (motion.delay > 0) motions.push({ motion, slot, cast, at: frame.now + motion.delay / 1000 });
      else applyMotion(motion, slot, cast);
    }
    motions.sort((first, second) => first.at - second.at);
  }

  function scheduleHits(sequence, slot, cast) {
    (sequence || []).forEach((hit, index) => {
      const repeat = hit.repeat;
      const count = repeat?.count || 1;
      for (let turn = 0; turn < count; turn++) {
        const delay = Math.max(0, (hit.delay || 0) + turn * (repeat?.interval || 0) - (hit.snapshotLead || 0));
        if (delay > 0) hits.push({ hit, slot, cast, index, at: frame.now + delay / 1000 });
        else fire(hit, slot, cast, index);
      }
    });
    hits.sort((first, second) => first.at - second.at);
  }

  function projectileCast(projectile, origin) {
    return { yaw: projectile.yaw, pitch: player.pitch, origin, field: origin, start: origin, feet: origin,
      connected: new Set(), soundPhases: projectile.cast.soundPhases };
  }

  function landProjectile(projectile, connected, ended = true) {
    const { hitspec, slot } = projectile;
    if (connected) {
      projectile.cast.connected.add(projectile.index);
      playPhase(slot, projectile.cast, 'impact');
      if (!hitspec.soundOnly) damage(hitspec, slot);
    }
    if (!ended) return;
    if (hitspec.landing && (connected || !hitspec.landing.contactOnly)) {
      const { blink, impact, hits: landingHits, particles, sound } = hitspec.landing;
      playPhase(slot, projectile.cast, 'landing', projectile);
      if (blink) relocate(projectile.x, projectile.z);
      const origin = impact ? { x: projectile.x, y: projectile.y, z: projectile.z } : attackOrigin();
      const effect = slot.effect?.style === 'orb' ? {
        style: 'halo', color: slot.effect.color, secondary: slot.effect.secondary, duration: .42,
      } : slot.effect;
      const cast = { ...projectileCast(projectile, origin), effect };
      if (sound) playCue(sound.sound, sound.volume, sound.pitch, origin);
      scheduleEmitters(particles, cast);
      scheduleHits(landingHits, slot, cast);
    } else if (!connected && projectile.hitAt === undefined && !hitspec.soundOnly && hitspec.visual !== false) {
      onEvent({ type: 'miss', name: slot.name });
    }
  }

  function projectileContact(projectile, distance) {
    if (dummy.hp <= 0 || projectile.hitspec.hitEntities === false || frame.now < (projectile.hitAt ?? -Infinity) + 2) return;
    const vertical = projectile.hitspec.verticalRadius;
    if (vertical === undefined) {
      if (aimAtDummy(projectile, dummyRadius + projectile.radius, distance, projectile.vector)) return 0;
      return;
    }
    const radius = projectile.radius;
    return segmentEntry(projectile, projectile.vector, distance, [[dummy.x - radius, dummy.x + radius],
      [dummy.y + .6 - vertical, dummy.y + .6 + vertical], [dummy.z - radius, dummy.z + radius]]);
  }

  function advanceProjectiles(delta) {
    for (let index = projectiles.length - 1; index >= 0; index--) {
      const projectile = projectiles[index];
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
      const flight = projectile.hitspec.flight;
      if (flight && projectile.nextPulse <= frame.now + timeTolerance) {
        projectile.nextPulse += flight.interval / 1000;
        const { x, y, z } = projectile;
        scheduleHits(flight.hits, projectile.slot, projectileCast(projectile, { x, y, z }));
      }
      const wall = Math.abs(projectile.x) > 11.7 || projectile.z < -5.7 || projectile.z > 21.7;
      if (projectile.remaining <= 0 || projectile.y < .02 || wall) {
        if (wall) {
          projectile.x = clamp(projectile.x, -11.7, 11.7);
          projectile.z = clamp(projectile.z, -5.7, 21.7);
        }
        projectiles.splice(index, 1);
        landProjectile(projectile, false);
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
    if (dummyVelocityX || dummyVelocityZ) {
      dummy.x = clamp(dummy.x + dummyVelocityX * delta, -10.65, 10.65);
      dummy.z = clamp(dummy.z + dummyVelocityZ * delta, -4.65, 20.65);
      const drag = groundMovementDrag ** (delta * ticksPerSecond);
      dummyVelocityX = Math.abs(dummyVelocityX) < .01 ? 0 : dummyVelocityX * drag;
      dummyVelocityZ = Math.abs(dummyVelocityZ) < .01 ? 0 : dummyVelocityZ * drag;
    }
    const beforeX = player.x;
    const beforeZ = player.z;
    const wasGrounded = height === 0;
    const length = Math.max(1, Math.hypot(input.forward, input.strafe));
    player.crouch = Boolean(input.crouch);
    player.sprinting = Boolean(input.sprint && input.forward > 0 && !player.crouch);
    const walkingSpeed = player.crouch ? 1.3 : player.sprinting ? 5.612 : 4.317;
    if (skillBuff && skillBuff.expires <= frame.now) skillBuff = undefined;
    const buffSpeed = skillBuff !== personalStatus ? skillBuff?.speedMultiplier || 1 : 1;
    const speed = walkingSpeed * (recall ? 1.4 : 1) * (personalStatus?.speedMultiplier || 1) * buffSpeed;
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
    if (jump && !leap && wasGrounded) {
      leap = { height, velocity: jumpVelocity, at: frame.now - delta };
      if (player.sprinting) {
        velocityX += sin * 4;
        velocityZ += cos * 4;
      }
    }

    let dx = velocityX * delta;
    let dz = velocityZ * delta;
    const dashing = dash?.remaining > 0;
    if (dashing) {
      const distance = dash.speed * Math.min(dash.remaining, delta);
      dash.remaining -= delta;
      dx += distance * Math.sin(dash.yaw);
      dz += distance * Math.cos(dash.yaw);
    }
    player.landingStrength *= Math.exp(-delta * 14);
    if (player.landingStrength < .005) player.landingStrength = 0;
    if (leap) {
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
      protectedUntil = lastDamage = 0;
      onEvent({ type: 'restored' });
    }
    if (frame.status && frame.now >= statusUntil) frame.status = '';
    if (personalStatus && frame.now >= personalStatus.expires) {
      personalStatus = undefined;
      frame.playerStatus = '';
    }
    for (let index = selfStatuses.length - 1; index >= 0; index--) {
      if (selfStatuses[index].at <= frame.now) setPersonalStatus(selfStatuses.splice(index, 1)[0].status);
    }
    if (recall && frame.now + timeTolerance >= recall.at) {
      const { saved, rule, slot, cast } = recall;
      const markedDamage = rule.damageByStack[frame.marks - 1];
      recall = undefined;
      frame.marks = 0;
      relocate(saved.x, saved.z);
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
      fx('ring', { x: player.x, y: .075, z: player.z }, Math.min(8, slot.spell.groundImpact?.radius || slot.spell.onLandingHits?.[0]?.range || 4),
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
      const { cue, position } = pendingSounds.shift();
      playCue(cue.sound, cue.volume, cue.pitch, position);
    }
    while (pendingEmitters[0]?.at <= frame.now + timeTolerance) {
      const { particle, cast } = pendingEmitters.shift();
      emit(particle, cast);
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
    frame.protection = Math.max(0, protectedUntil - tickAt(frame.now));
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
      if (effect.expires <= frame.now) continue;
      effect.life = (effect.expires - frame.now) / effect.duration;
      if (effect.follow) Object.assign(effect, { x: player.x, y: player.groundY + effect.height, z: player.z, yaw: player.yaw, pitch: player.pitch });
      frame.effects.push(effect);
      emitters[live++] = effect;
    }
    emitters.length = live;
    frame.effects.push(...projectiles);
  }

  function presentationPlayer(output) {
    const alpha = clamp(stepDebt / maximumStep, 0, 1);
    Object.assign(output, player);
    for (const axis of ['x', 'y', 'z', 'groundY', 'horizontalSpeed', 'verticalSpeed', 'landingStrength']) {
      output[axis] = oldPose[axis] + (player[axis] - oldPose[axis]) * alpha;
    }
    const stride = (player.gait - oldPose.gait + Math.PI * 2) % (Math.PI * 2);
    output.gait = (oldPose.gait + stride * alpha) % (Math.PI * 2);
    return output;
  }

  function cooldown(input) {
    const remaining = (readyAt.get(input) || 0) - frame.now;
    return remaining > timeTolerance ? remaining : 0;
  }

  return { frame, advance, look, use, reset, cooldown, presentationPlayer };
}
