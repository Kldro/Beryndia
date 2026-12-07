const dummyHealth = 100000;
const dummyRadius = 0.56;
const eyeHeight = 1.62;
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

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

export function hasArenaDamage(spell) {
  const damaging = hit => hit.damage > 0 || hit.landing?.hits?.some(stage => stage.damage > 0);
  return Boolean(spell?.hits?.some(damaging) || spell?.onLandingHits?.some(damaging) || spell?.recall?.damageByStack.length);
}

export function createArenaWorld(slots, onEvent = () => {}) {
  const commands = new Map(slots.map(slot => [slot.input, slot]));
  const readyAt = new Map();
  const player = { x: 0, y: eyeHeight, z: -1.5, yaw: 0, pitch: 0 };
  const dummy = { x: 0, y: 0, z: 3.1, hp: dummyHealth, maxHp: dummyHealth, hit: 0 };
  const frame = { player, dummy, effects: [], swing: 0, now: 0, totalDamage: 0, strikes: 0, status: '', playerStatus: '', marks: 0 };
  const hits = [];
  const motions = [];
  const selfStatuses = [];
  const effects = [];
  const projectiles = [];
  let height = 0;
  let jumpSpeed = 0;
  let swingAt = -1;
  let dash;
  let landing;
  let targetReturnsAt = 0;
  let statusUntil = 0;
  let personalStatus;
  let recall;

  function reset() {
    Object.assign(player, { x: 0, y: eyeHeight, z: -1.5, yaw: 0, pitch: 0 });
    Object.assign(dummy, { hp: dummyHealth, hit: 0 });
    Object.assign(frame, { now: 0, swing: 0, totalDamage: 0, strikes: 0, effects: [], status: '', playerStatus: '', marks: 0 });
    readyAt.clear();
    hits.length = motions.length = selfStatuses.length = projectiles.length = effects.length = 0;
    height = jumpSpeed = targetReturnsAt = statusUntil = 0;
    swingAt = -1;
    dash = landing = personalStatus = recall = undefined;
  }

  function move(x, z) {
    x = clamp(x, -10.65, 10.65);
    z = clamp(z, -4.65, 20.65);
    const dx = x - dummy.x;
    const dz = z - dummy.z;
    const distance = Math.hypot(dx, dz);
    const clearance = dummy.hp > 0 && height < 1.55 ? 0.68 : 0;
    if (distance < clearance) {
      const normal = Math.max(distance, 0.001);
      x = dummy.x + dx / normal * clearance;
      z = dummy.z + (distance ? dz / normal : -1) * clearance;
    }
    player.x = x;
    player.z = z;
  }

  function targetPoint() {
    return { x: dummy.x, y: dummy.y + 1.04, z: dummy.z };
  }

  function aimAtDummy(origin, radius, range, vector) {
    return [.48, 1.04, 1.56].some(y => inAim(origin, { x: dummy.x, y: dummy.y + y, z: dummy.z }, radius, range, vector));
  }

  function fx(kind, position, radius, color, duration, yaw = player.yaw) {
    if (effects.length >= 72) effects.shift();
    effects.push({ kind, ...position, yaw, radius, color, duration, expires: frame.now + duration });
  }

  function damage(hitspec, slot) {
    if (dummy.hp <= 0) return;
    const amount = hitspec.damage;
    if (amount > 0) {
      dummy.hp = Math.max(0, dummy.hp - amount);
      dummy.hit = 1;
      frame.totalDamage += amount;
      frame.strikes += 1;
      if (personalStatus?.endsOnDamageDealt) {
        personalStatus = undefined;
        frame.playerStatus = '';
      }
      fx('ring', { x: dummy.x, y: .09, z: dummy.z }, .82, '#ffb77c', .33);
      if (recall && frame.now >= recall.nextMark) {
        frame.marks = Math.min(frame.marks + 1, recall.rule.damageByStack.length);
        recall.nextMark = frame.now + recall.rule.stackLock / 1000;
      }
      if (!dummy.hp) {
        targetReturnsAt = frame.now + 2.5;
        frame.marks = 0;
      }
      onEvent({ type: 'hit', name: slot.name, amount, hp: dummy.hp });
    }
    const status = hitspec.status || slot.spell?.status;
    if (status?.label && status.ms > 0 && status.target !== 'self') {
      frame.status = status.label;
      statusUntil = frame.now + status.ms / 1000;
    }
  }

  function fire(hitspec, slot, cast, index) {
    const { shape, range, radius, arc, speed, center, offset, verticalRadius, targetFromHit } = hitspec;
    if (Number.isInteger(targetFromHit)) {
      if (cast.connected.has(targetFromHit) && dummy.hp > 0) {
        cast.connected.add(index);
        damage(hitspec, slot);
      }
      return;
    }
    const origin = center === 'cast' ? { ...cast.start } : { ...(cast.origin || attackOrigin()) };
    const vector = direction(cast.yaw, cast.pitch);
    if (center === 'forward' && Number.isFinite(offset)) {
      origin.x += Math.sin(cast.yaw) * offset;
      origin.z += Math.cos(cast.yaw) * offset;
    }
    const tint = slot.color || '#98e2d4';
    if (shape === 'projectile') {
      if (projectiles.length >= 48) projectiles.shift();
      projectiles.push({
        ...origin, vector, speed: speed > 0 ? speed : 22, remaining: range,
        radius: radius || .27, kind: 'projectile', yaw: cast.yaw, color: tint, life: 1, hitspec, slot, cast, index,
      });
      return;
    }

    const target = targetPoint();
    const offsetX = target.x - origin.x;
    const offsetZ = target.z - origin.z;
    const horizontal = Math.hypot(offsetX, offsetZ);
    let connected;
    if (shape === 'area') {
      fx('ring', { x: origin.x, y: Math.max(.08, origin.y - 1.42), z: origin.z }, radius || range, tint, .38);
      connected = horizontal <= (radius || range) + dummyRadius && Math.abs(target.y - origin.y) <= (verticalRadius ?? 2);
    } else if (shape === 'target') {
      connected = aimAtDummy(origin, dummyRadius + (radius || 0), range, vector);
      fx('ring', { x: connected ? target.x : origin.x, y: .08, z: connected ? target.z : origin.z }, .95, tint, .34);
    } else {
      fx('slash', { x: origin.x, y: height + 1.05, z: origin.z }, Math.min(range * .58, 3.4), tint, .29, cast.yaw);
      const spread = (arc || 90) * Math.PI / 360;
      const alignment = (offsetX * Math.sin(cast.yaw) + offsetZ * Math.cos(cast.yaw)) / (horizontal || 1);
      const targetPitch = Math.atan2(target.y - origin.y, horizontal);
      connected = horizontal <= range + dummyRadius && (horizontal < dummyRadius || alignment >= Math.cos(spread)) &&
        Math.abs(targetPitch - cast.pitch) <= .72;
    }
    if (connected && dummy.hp > 0) {
      cast.connected.add(index);
      damage(hitspec, slot);
    }
    else onEvent({ type: 'miss', name: slot.name });
  }

  function attackOrigin() { return { x: player.x, y: player.y - .12, z: player.z }; }

  function applyMotion(motion, slot, cast) {
    if (motion.forwardVelocity) dash = { remaining: .19, speed: clamp(motion.forwardVelocity * 18, -34, 34), yaw: cast.yaw };
    if (motion.upwardVelocity) {
      jumpSpeed = clamp(motion.upwardVelocity * 9, -18, 14);
      if (jumpSpeed > 0 && slot.spell?.onLandingHits?.length) landing = { slot, cast };
    }
  }

  function setPersonalStatus(status) {
    personalStatus = { ...status, expires: frame.now + status.ms / 1000 };
    frame.playerStatus = status.label;
  }

  function use(input) {
    const slot = commands.get(input);
    if (!slot) return;
    const remaining = cooldown(input);
    if (remaining > 0) {
      onEvent({ type: 'cooldown', name: slot.name, remaining });
      return;
    }
    const spell = slot.spell;
    const cast = { yaw: player.yaw, pitch: player.pitch, start: attackOrigin(), connected: new Set() };
    const aimed = spell?.teleport > 0 && aimAtDummy(player, dummyRadius, spell.teleport, direction(cast.yaw, cast.pitch));
    if (spell?.requireTarget && !aimed) {
      onEvent({ type: 'aim-needed', name: slot.name });
      return;
    }
    readyAt.set(input, frame.now + Math.max(slot.cooldown || 0, .15));
    swingAt = frame.now;
    onEvent({
      type: 'cast', name: slot.name,
      recorded: hasArenaDamage(spell),
    });
    if (!spell) return;
    if (aimed) {
      const side = spell.teleportMode === 'to-target' ? -1 : 1;
      const distance = (spell.teleportOffset || 1.13) * side;
      move(dummy.x + Math.sin(cast.yaw) * distance, dummy.z + Math.cos(cast.yaw) * distance);
      cast.yaw = Math.atan2(dummy.x - player.x, dummy.z - player.z);
      player.yaw = cast.yaw;
    }
    if (spell.status?.target === 'self') {
      if (spell.status.delay > 0) selfStatuses.push({ status: spell.status, at: frame.now + spell.status.delay / 1000 });
      else setPersonalStatus(spell.status);
    }
    if (spell.recall) {
      recall = { rule: spell.recall, slot, saved: { ...player }, at: frame.now + spell.recall.duration / 1000, nextMark: 0 };
      frame.marks = 0;
      fx('ring', { x: player.x, y: .08, z: player.z }, 1.25, slot.color, .9);
    }
    if (spell.dash > 0) dash = { remaining: .21, speed: spell.dash / .21, yaw: cast.yaw };
    scheduleHits(spell.hits, slot, cast);
    for (const motion of spell.motion || []) {
      if (motion.delay > 0) motions.push({ motion, slot, cast, at: frame.now + motion.delay / 1000 });
      else applyMotion(motion, slot, cast);
    }
    motions.sort((first, second) => first.at - second.at);
  }

  function scheduleHits(sequence, slot, cast) {
    (sequence || []).forEach((hit, index) => {
      if (hit.delay > 0) hits.push({ hit, slot, cast, index, at: frame.now + hit.delay / 1000 });
      else fire(hit, slot, cast, index);
    });
    hits.sort((first, second) => first.at - second.at);
  }

  function landProjectile(projectile, connected) {
    const { hitspec, slot } = projectile;
    if (connected) {
      projectile.cast.connected.add(projectile.index);
      damage(hitspec, slot);
    }
    if (hitspec.landing && (connected || !hitspec.landing.contactOnly)) {
      const { blink, impact, hits: landingHits } = hitspec.landing;
      if (blink) move(projectile.x, projectile.z);
      const origin = impact ? { x: projectile.x, y: projectile.y, z: projectile.z } : attackOrigin();
      scheduleHits(landingHits, slot, {
        yaw: projectile.yaw, pitch: player.pitch,
        origin, start: origin, connected: new Set(),
      });
    } else if (!connected) {
      onEvent({ type: 'miss', name: slot.name });
    }
  }

  function advanceProjectiles(delta) {
    for (let index = projectiles.length - 1; index >= 0; index--) {
      const projectile = projectiles[index];
      const distance = Math.min(projectile.speed * delta, projectile.remaining);
      if (aimAtDummy(projectile, dummyRadius + projectile.radius, distance, projectile.vector) && dummy.hp > 0) {
        projectiles.splice(index, 1);
        landProjectile(projectile, true);
        continue;
      }
      projectile.x += projectile.vector[0] * distance;
      projectile.y += projectile.vector[1] * distance;
      projectile.z += projectile.vector[2] * distance;
      projectile.remaining -= distance;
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

  function advance(delta, input) {
    frame.now += delta;
    look(input.yaw, input.pitch);
    const movementStep = Math.min(.05, delta);
    const length = Math.max(1, Math.hypot(input.forward, input.strafe));
    const speed = (input.crouch ? 2.0 : 4.7) * (recall ? 1.4 : 1) * movementStep / length;
    let dx = speed * (Math.sin(player.yaw) * input.forward + Math.cos(player.yaw) * input.strafe);
    let dz = speed * (Math.cos(player.yaw) * input.forward - Math.sin(player.yaw) * input.strafe);
    if (dash?.remaining > 0) {
      const distance = dash.speed * Math.min(dash.remaining, movementStep);
      dash.remaining -= movementStep;
      dx += distance * Math.sin(dash.yaw);
      dz += distance * Math.cos(dash.yaw);
    }
    if (input.jump && height === 0) jumpSpeed = 5.35;
    if (height > 0 || jumpSpeed > 0) {
      height = Math.max(0, height + jumpSpeed * movementStep);
      jumpSpeed -= 15.5 * movementStep;
      if (!height) jumpSpeed = 0;
    }
    const stance = input.crouch ? eyeHeight - .34 : eyeHeight;
    player.y += (stance + height - player.y) * Math.min(1, movementStep * 19);
    move(player.x + dx, player.z + dz);

    if (targetReturnsAt && frame.now >= targetReturnsAt) {
      targetReturnsAt = 0;
      dummy.hp = dummyHealth;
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
    if (recall && frame.now >= recall.at) {
      const { saved, rule, slot } = recall;
      const markedDamage = rule.damageByStack[frame.marks - 1];
      recall = undefined;
      frame.marks = 0;
      move(saved.x, saved.z);
      fx('ring', { x: player.x, y: .08, z: player.z }, 1.25, slot.color, .55);
      if (markedDamage) {
        scheduleHits([{ damage: markedDamage, delay: rule.delay, targetFromHit: 0 }], slot, {
          start: attackOrigin(), yaw: player.yaw, pitch: player.pitch, connected: new Set([0]),
        });
      }
      onEvent({ type: 'recall' });
    }
    if (landing && !height && jumpSpeed === 0) {
      const { slot, cast } = landing;
      landing = undefined;
      scheduleHits(slot.spell.onLandingHits, slot, cast);
    }
    while (hits[0]?.at <= frame.now) {
      const { hit, slot, cast, index } = hits.shift();
      fire(hit, slot, cast, index);
    }
    while (motions[0]?.at <= frame.now) {
      const { motion, slot, cast } = motions.shift();
      applyMotion(motion, slot, cast);
    }
    advanceProjectiles(delta);
    dummy.hit = Math.max(0, dummy.hit - delta * 4);
    frame.swing = Math.max(0, 1 - (frame.now - swingAt) / .23);
    while (effects.length && effects[0].expires <= frame.now) effects.shift();
    const visible = effects.filter(effect => effect.expires > frame.now).map(effect => ({
      ...effect, life: (effect.expires - frame.now) / effect.duration,
    }));
    frame.effects = [...visible, ...projectiles];
  }

  function cooldown(input) {
    return Math.max(0, (readyAt.get(input) || 0) - frame.now);
  }

  return { frame, advance, look, use, reset, cooldown };
}
