import * as THREE from 'three';
import {
  toonMaterial,
  glowMaterial,
  cylinderGeometry,
  coneGeometry,
  sphereGeometry,
  capsuleGeometry,
  boxGeometry,
  cachedGeometry,
  makeLabelTexture,
  makePatternTexture
} from './ModelKit.js';

export const GRAVITY = 32;

const tempVector = new THREE.Vector3();
const tempDirection = new THREE.Vector3();
const tempForward = new THREE.Vector3();

function horizontalDirection (from, to, target) {
  target.set(to.x - from.x, 0, to.z - from.z);
  const length = target.length();
  if (length < 0.0001) {
    target.set(0, 0, 1);
  } else {
    target.multiplyScalar(1 / length);
  }
  return target;
}

export class CombatSystem {
  constructor (engine) {
    this.engine = engine;
    this.player = null;
    this.timeline = [];
    this.projectiles = [];
    this.projectilePool = {};
    this.shockwaves = [];
    this.fallingBlocks = [];
    this.combo = 0;
    this.comboTimer = 0;
    this.beam = null;
    this.stats = this.createStats();
  }

  createStats () {
    return { kills: 0, hits: 0, damageTaken: 0, maxCombo: 0, time: 0 };
  }

  init (scene) {
    this.root = new THREE.Group();
    this.root.name = 'combat';
    scene.add(this.root);
    const beamGeometry = cachedGeometry('ult-beam', () => {
      const geometry = new THREE.CylinderGeometry(0.35, 0.35, 18, 10, 1, true);
      geometry.rotateX(Math.PI / 2);
      geometry.translate(0, 0, 9);
      return geometry;
    });
    this.beamMesh = new THREE.Mesh(beamGeometry, glowMaterial(0x5ee7ff, 0.75, true));
    this.beamMesh.visible = false;
    this.root.add(this.beamMesh);
    this.blockGeometry = cachedGeometry('block-404', () => new THREE.BoxGeometry(1.6, 1.6, 1.6));
    this.blockMaterial = new THREE.MeshBasicMaterial({ map: makeLabelTexture('404', { background: '#ffd21f', color: '#0b0710', width: 128, height: 128, fontSize: 56 }) });
  }

  reset () {
    this.timeline.length = 0;
    for (const projectile of this.projectiles) {
      this.releaseProjectile(projectile);
    }
    this.projectiles.length = 0;
    this.shockwaves.length = 0;
    for (const block of this.fallingBlocks) {
      this.root.remove(block.mesh);
    }
    this.fallingBlocks.length = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.beam = null;
    this.beamMesh.visible = false;
    this.player = null;
    this.stats = this.createStats();
  }

  setPlayer (fighter) {
    this.player = fighter;
  }

  get enemies () {
    return this.engine.enemies.enemies;
  }

  opponentsOf (fighter) {
    if (fighter.team === 'player') {
      return this.enemies;
    }
    return this.player ? [this.player] : [];
  }

  targetsForTeam (team) {
    if (team === 'player') {
      return this.enemies;
    }
    if (team === 'enemy') {
      return this.player ? [this.player] : [];
    }
    const all = this.player ? [this.player] : [];
    return all.concat(this.enemies);
  }

  schedule (delay, callback) {
    this.timeline.push({ time: delay, callback });
  }

  findNearestOpponent (fighter, maxDistance, options = {}) {
    let best = null;
    let bestDistance = maxDistance;
    for (const opponent of this.opponentsOf(fighter)) {
      if (!opponent.alive) {
        continue;
      }
      if (options.groundOnly && opponent.flying) {
        continue;
      }
      if (opponent.team === 'player' && opponent.hasBuff('stealth')) {
        continue;
      }
      const distance = fighter.distanceTo(opponent) - opponent.radius;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = opponent;
      }
    }
    return best;
  }

  sortedOpponents (fighter, maxDistance) {
    return this.opponentsOf(fighter)
      .filter((opponent) => opponent.alive && fighter.distanceTo(opponent) <= maxDistance)
      .sort((first, second) => fighter.distanceTo(first) - fighter.distanceTo(second));
  }

  updatePhysics (fighter, delta) {
    const level = this.engine.levels;
    const position = fighter.position;
    if (fighter.knockback.lengthSq() > 0.0004) {
      position.x += fighter.knockback.x * delta;
      position.z += fighter.knockback.z * delta;
      fighter.knockback.multiplyScalar(Math.max(0, 1 - delta * 7));
    }
    const previousX = position.x;
    const previousZ = position.z;
    position.x += fighter.velocity.x * delta;
    position.z += fighter.velocity.z * delta;
    let ground = level.getGroundHeight(position.x, position.z, position.y);
    if (!fighter.flying && ground > position.y + 0.7) {
      position.x = previousX;
      position.z = previousZ;
      ground = level.getGroundHeight(position.x, position.z, position.y);
    }
    fighter.groundHeight = ground === -Infinity ? -100 : ground;
    if (fighter.flying) {
      const base = ground === -Infinity ? 0 : ground;
      const desired = base + fighter.hover + (fighter.flyOffset || 0);
      position.y += (desired - position.y) * Math.min(1, delta * 3.5);
      fighter.grounded = false;
    } else {
      fighter.verticalVelocity -= GRAVITY * (fighter.gravityScale || 1) * delta;
      position.y += fighter.verticalVelocity * delta;
      if (position.y <= fighter.groundHeight && ground !== -Infinity) {
        const wasAirborne = !fighter.grounded;
        const impactSpeed = fighter.verticalVelocity;
        position.y = fighter.groundHeight;
        fighter.verticalVelocity = 0;
        fighter.grounded = true;
        if (wasAirborne && fighter.onLand) {
          fighter.onLand(impactSpeed);
        }
      } else {
        fighter.grounded = false;
      }
      if (fighter.grounded && ground !== -Infinity) {
        fighter.lastSafePosition.copy(position);
      }
    }
    level.constrain(fighter);
    if (position.y < -16) {
      level.onFall(fighter);
    }
  }

  separateFighters () {
    const fighters = [];
    if (this.player && this.player.alive && !this.player.climbTarget) {
      fighters.push(this.player);
    }
    for (const enemy of this.enemies) {
      if (enemy.alive) {
        fighters.push(enemy);
      }
    }
    for (let first = 0; first < fighters.length; first += 1) {
      for (let second = first + 1; second < fighters.length; second += 1) {
        const fighterA = fighters[first];
        const fighterB = fighters[second];
        if (Math.abs(fighterA.position.y - fighterB.position.y) > 1.6) {
          continue;
        }
        const deltaX = fighterB.position.x - fighterA.position.x;
        const deltaZ = fighterB.position.z - fighterA.position.z;
        const minimum = fighterA.radius + fighterB.radius;
        const distanceSquared = deltaX * deltaX + deltaZ * deltaZ;
        if (distanceSquared >= minimum * minimum || distanceSquared < 0.00001) {
          continue;
        }
        const distance = Math.sqrt(distanceSquared);
        const overlap = (minimum - distance) / distance;
        const massA = fighterA.mass;
        const massB = fighterB.mass;
        const shareA = massB / (massA + massB);
        const shareB = massA / (massA + massB);
        fighterA.position.x -= deltaX * overlap * shareA;
        fighterA.position.z -= deltaZ * overlap * shareA;
        fighterB.position.x += deltaX * overlap * shareB;
        fighterB.position.z += deltaZ * overlap * shareB;
      }
    }
  }

  meleeHit (attacker, profile, options = {}) {
    const engine = this.engine;
    const forward = attacker.forward(tempForward);
    const scale = attacker.attackScale || 1;
    const range = profile.range * scale;
    const arc = profile.arc;
    let hits = 0;
    for (const target of this.opponentsOf(attacker)) {
      if (!target.alive) {
        continue;
      }
      const deltaX = target.position.x - attacker.position.x;
      const deltaZ = target.position.z - attacker.position.z;
      const centerDistance = Math.hypot(deltaX, deltaZ);
      const distance = centerDistance - target.radius;
      if (distance > range) {
        continue;
      }
      const attackerMid = attacker.position.y + attacker.height * 0.45;
      const targetMid = target.position.y + target.height * 0.45;
      if (Math.abs(attackerMid - targetMid) > Math.max(2.4, target.height * 0.75, attacker.height * 0.6)) {
        continue;
      }
      if (centerDistance > 0.8) {
        const dot = (deltaX * forward.x + deltaZ * forward.z) / centerDistance;
        if (Math.acos(Math.max(-1, Math.min(1, dot))) > arc) {
          continue;
        }
      }
      let damage = profile.damage * attacker.strength * (options.multiplier || 1) * (attacker.hasBuff('pump') ? 1.5 : 1);
      let crit = false;
      if (attacker.counterReady > 0) {
        crit = true;
      }
      let critMultiplier = 2;
      if (attacker.team === 'player') {
        if (attacker.hasBuff('stealth')) {
          crit = true;
          critMultiplier = 3;
          attacker.buffs.stealth = 0;
        } else if (Math.random() < (attacker.critChance || 0)) {
          crit = true;
        }
        if (profile.backstab) {
          const targetForward = target.forward(tempVector);
          const facingAway = (deltaX * targetForward.x + deltaZ * targetForward.z) / Math.max(0.001, centerDistance);
          if (facingAway > 0.2) {
            damage *= profile.backstab;
            crit = true;
          }
        }
      }
      this.dealDamage(target, damage, attacker, {
        knockback: profile.knockback,
        crit,
        critMultiplier,
        words: profile.words,
        wordChance: options.heavy ? 1 : 0.4,
        sound: profile.sound,
        launch: options.launch,
        stagger: options.heavy ? 0.42 : 0.26,
        heavy: options.heavy
      });
      hits += 1;
    }
    if (attacker.team === 'player') {
      const broken = engine.levels.hitBreakables(attacker.position, forward, range + 0.6, arc);
      if (hits > 0 && attacker.counterReady > 0) {
        attacker.counterReady = 0;
        engine.ui.popupWord(tempVector.set(attacker.position.x, attacker.position.y + attacker.height + 0.6, attacker.position.z), '¡CONTRAATAQUE!', { big: true });
        engine.hitStop(0.12);
        engine.camera.punch(5);
      }
      if (hits > 0 && options.heavy) {
        engine.camera.punch(3);
      }
      if (hits > 0 || broken > 0) {
        engine.hitStop(options.heavy ? 0.085 : 0.045);
        engine.camera.shake(options.heavy ? 0.35 : 0.14);
      } else {
        engine.audio.play('whoosh');
      }
    }
    return hits;
  }

  dealDamage (target, rawAmount, source, options = {}) {
    if (!target || !target.alive) {
      return 0;
    }
    if (target.invulnerable > 0 && !options.ignoreInvulnerable) {
      if (target.team === 'player' && target.state === 'dodge' && source && source.team === 'enemy') {
        this.perfectDodge(target, source);
      }
      return 0;
    }
    const engine = this.engine;
    const ui = engine.ui;
    const hitPoint = tempVector.set(target.position.x, target.position.y + target.height * 0.6, target.position.z);
    const direction = options.direction ? tempDirection.copy(options.direction) : source ? horizontalDirection(source.position, target.position, tempDirection) : tempDirection.set(0, 0, 1);
    let amount = rawAmount;
    let knockback = options.knockback === undefined ? 2 : options.knockback;

    if (target.team === 'player') {
      if (target.hasBuff('shrink') && Math.random() < 0.5) {
        ui.popupWord(hitPoint, '¡FALLÓ!', { small: true });
        return 0;
      }
      if (target.hasBuff('shield')) {
        engine.audio.play('block');
        engine.effects.ring(target.position, { color: 0x5dff7a, to: 2.4, duration: 0.3, y: target.position.y + 1 });
        ui.popupWord(hitPoint, '¡BLOQUEO!', { small: true, blue: true });
        return 0;
      }
      if (target.blocking && source) {
        const facing = target.forward(tempForward);
        const toSourceX = source.position.x - target.position.x;
        const toSourceZ = source.position.z - target.position.z;
        const length = Math.max(0.001, Math.hypot(toSourceX, toSourceZ));
        if ((toSourceX * facing.x + toSourceZ * facing.z) / length > 0.15) {
          amount *= 0.18;
          knockback *= 0.3;
          target.energy = Math.min(target.maxEnergy, target.energy + 4);
          engine.audio.play('block');
          engine.effects.burst(hitPoint, { count: 8, color: 0xdff4ff, speed: 6, life: 0.3, size: 0.7 });
          ui.popupWord(hitPoint, '¡BLOQUEO!', { small: true, blue: true });
        }
      }
      amount /= target.defense;
      if (target.hasBuff('armor')) {
        amount *= 0.3;
      }
      if (target.hasBuff('giant')) {
        amount *= 0.5;
      }
    } else {
      amount /= target.defense;
      if (options.crit) {
        amount *= options.critMultiplier || 2;
      }
      if (source && source.team === 'player' && this.combo > 0) {
        amount *= 1 + Math.min(0.3, this.combo * 0.012);
      }
    }

    amount = Math.max(1, Math.round(amount));
    target.health -= amount;
    target.flash = 0.09;

    if (target.team === 'player') {
      this.stats.damageTaken += amount;
      ui.damageNumber(hitPoint, amount, 'player');
      engine.camera.shake(0.25);
      engine.vibrate(30);
      engine.audio.play('hurt');
      target.energy = Math.min(target.maxEnergy, target.energy + 2);
    } else {
      ui.damageNumber(hitPoint, amount, options.crit ? 'crit' : 'normal');
      if (options.crit) {
        ui.popupWord(hitPoint, '¡CRÍTICO!', { big: false });
      } else if (options.words && Math.random() < (options.wordChance === undefined ? 0.4 : options.wordChance)) {
        ui.popupWord(hitPoint, options.words[Math.floor(Math.random() * options.words.length)], { big: Boolean(options.heavy) });
      }
      engine.audio.play(options.sound || 'hitMedium');
      if (source && source.team === 'player') {
        this.combo += 1;
        this.comboTimer = 2.6;
        this.stats.hits += 1;
        this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
        ui.updateCombo(this.combo);
        const player = this.player;
        if (player) {
          player.energy = Math.min(player.maxEnergy, player.energy + 2.4 * (options.energyGain === undefined ? 1 : options.energyGain));
        }
      }
    }
    const sourceColors = source && source.character && source.character.hitColors;
    engine.effects.burst(hitPoint, { count: options.heavy ? 14 : 8, color: sourceColors || (options.crit ? [0xffd21f, 0xffffff] : [0xffffff, 0xffd21f, 0xff8a1f]), speed: options.heavy ? 9 : 6, life: 0.35, size: 0.8 });

    const resistsKnock = target.isBoss || (target.superArmor && !options.heavy);
    if (knockback > 0) {
      const strength = (knockback / target.mass) * (resistsKnock ? 0.25 : 2.2);
      target.knockback.addScaledVector(direction, strength);
      if (options.pull) {
        target.knockback.multiplyScalar(-1);
      }
    }
    if (options.launch && !target.flying && !target.isBoss) {
      target.verticalVelocity = options.launch;
      target.grounded = false;
    }

    const playerProtected = target.team === 'player' && (target.superArmor || target.hasBuff('armor') || target.hasBuff('giant') || target.state === 'ult' || target.state === 'climb');
    if (!resistsKnock && !playerProtected && target.health > 0 && target.state !== 'dead') {
      target.setState('hit', options.stagger || 0.28);
      target.velocity.set(0, 0, 0);
    }
    if (options.stun && !target.isBoss) {
      target.stun = Math.max(target.stun, options.stun);
      target.setState('stunned', options.stun);
    }
    if (target.team === 'player') {
      target.invulnerable = Math.max(target.invulnerable, 0.45);
    }
    if (target.health <= 0) {
      this.kill(target, source);
    }
    return amount;
  }

  kill (target, source) {
    target.health = 0;
    target.alive = false;
    target.setState('dead', 99);
    target.velocity.set(0, 0, 0);
    target.blocking = false;
    const engine = this.engine;
    const point = tempVector.set(target.position.x, target.position.y + target.height * 0.6, target.position.z);
    engine.effects.burst(point, { count: target.isBoss ? 60 : 18, color: [0xffd21f, 0xff3b3b, 0xffffff], speed: target.isBoss ? 14 : 8, life: 0.8, size: 1.2, upward: 1 });
    if (target.team === 'enemy') {
      this.stats.kills += 1;
      engine.ui.popupWord(point, target.isBoss ? '¡KO TOTAL!' : '¡KO!', { big: target.isBoss });
      engine.audio.play(target.isBoss ? 'explosion' : 'ko');
      engine.enemies.onEnemyKilled(target, source);
      const levels = engine.levels;
      const waveCleared = !target.isBoss && engine.enemies.aliveCount === 0 && levels.state === 'wave' && levels.spawnQueue && levels.spawnQueue.length === 0;
      if (waveCleared) {
        engine.slowMotion(0.22, 0.6);
        engine.camera.punch(6);
        engine.camera.shake(0.4);
        engine.ui.popupWord(tempVector.set(target.position.x, target.position.y + target.height + 1, target.position.z), '¡OLEADA LIMPIA!', { big: true });
      } else {
        engine.camera.punch(1.5);
      }
    } else {
      engine.onPlayerDeath();
    }
  }

  perfectDodge (player, source) {
    const engine = this.engine;
    if (engine.time - (player.lastPerfectDodge || -10) < 1.2) {
      return;
    }
    player.lastPerfectDodge = engine.time;
    player.counterReady = 1.6;
    player.invulnerable = Math.max(player.invulnerable, 0.7);
    player.energy = Math.min(player.maxEnergy, player.energy + 15);
    engine.slowMotion(0.3, 0.75);
    engine.camera.punch(4);
    engine.audio.play('block');
    engine.vibrate(20);
    const point = tempVector.set(player.position.x, player.position.y + player.height + 0.5, player.position.z);
    engine.ui.popupWord(point, '¡ESQUIVE PERFECTO!', { big: true, blue: true });
    engine.effects.ring(player.position, { color: 0x6fd8ff, to: 3.2, duration: 0.45, y: player.position.y + 0.9 });
    engine.effects.burst(point, { count: 12, color: [0x6fd8ff, 0xffffff], speed: 6, life: 0.4, size: 0.8 });
  }

  areaDamage (center, radius, damage, team, options = {}) {
    let hits = 0;
    for (const target of this.targetsForTeam(team)) {
      if (!target.alive) {
        continue;
      }
      const distance = Math.hypot(target.position.x - center.x, target.position.z - center.z) - target.radius;
      if (distance > radius) {
        continue;
      }
      if (Math.abs(target.position.y - center.y) > (options.height || 3.2) && !target.flying) {
        continue;
      }
      const direction = horizontalDirection(center, target.position, new THREE.Vector3());
      const amount = this.dealDamage(target, damage, options.source || null, {
        direction,
        knockback: options.knockback === undefined ? 6 : options.knockback,
        launch: options.launch,
        crit: options.crit,
        words: options.words,
        wordChance: options.wordChance,
        sound: options.sound,
        heavy: options.heavy,
        stun: options.stun,
        energyGain: options.energyGain
      });
      if (amount > 0) {
        hits += 1;
      }
    }
    if (team === 'player') {
      this.engine.levels.hitBreakablesInRadius(center, radius);
    }
    return hits;
  }

  telegraphStrike (position, options) {
    const engine = this.engine;
    const delay = options.delay || 1;
    const radius = options.radius || 2;
    const ground = engine.levels.getGroundHeight(position.x, position.z, position.y + 5);
    const groundY = ground === -Infinity ? position.y : ground;
    const strikePoint = new THREE.Vector3(position.x, groundY, position.z);
    engine.effects.decal(strikePoint, radius, delay, options.team === 'player' ? 0x3ad8ff : 0xff2020);
    if (options.kind === 'block404') {
      const mesh = new THREE.Mesh(this.blockGeometry, this.blockMaterial);
      mesh.position.set(strikePoint.x, strikePoint.y + 22, strikePoint.z);
      this.root.add(mesh);
      this.fallingBlocks.push({ mesh, time: 0, duration: delay, from: strikePoint.y + 22, to: strikePoint.y + 0.8 });
    }
    this.schedule(delay, () => {
      if (options.kind === 'lightning') {
        engine.effects.lightning(strikePoint, options.color || 0xdff4ff);
        engine.audio.play('thunder');
        engine.scene.pulseLight(1.8);
        engine.effects.burst(strikePoint, { count: 12, color: [0xdff4ff, 0x9ad8ff], speed: 8, life: 0.4, size: 0.9, upward: 1 });
        engine.effects.ring(strikePoint, { color: 0x9ad8ff, to: radius * 1.2, duration: 0.35 });
      } else {
        engine.effects.explosion(strikePoint, { color: options.color || 0xff8a1f, radius: radius * 1.3, groundY: strikePoint.y });
        engine.audio.play('explosion');
      }
      engine.camera.shake(0.3);
      this.areaDamage(strikePoint, radius, options.damage, options.team, {
        knockback: options.knockback === undefined ? 7 : options.knockback,
        source: options.source || null,
        words: options.words || ['¡BOOM!'],
        wordChance: 0.5,
        sound: 'hitHeavy',
        launch: 6,
        energyGain: 0.5
      });
    });
  }

  shockwave (center, options) {
    const ring = this.engine.effects.ring(center, { color: options.color || 0xff3b3b, from: 0.5, to: options.maxRadius, duration: options.maxRadius / options.speed, y: center.y });
    this.shockwaves.push({
      center: center.clone(),
      radius: 0.5,
      speed: options.speed,
      maxRadius: options.maxRadius,
      damage: options.damage,
      team: options.team,
      source: options.source || null,
      hitIds: new Set(),
      ring
    });
  }

  createProjectileMesh (kind, color) {
    const group = new THREE.Group();
    if (kind === 'trident') {
      const gold = toonMaterial(0xf0c23a, { emissive: 0x6a4a00, emissiveIntensity: 0.5 });
      const shaft = new THREE.Mesh(cylinderGeometry(0.05, 0.05, 2.2, 6), gold);
      shaft.rotation.x = Math.PI / 2;
      group.add(shaft);
      for (const offset of [-0.2, 0, 0.2]) {
        const prong = new THREE.Mesh(coneGeometry(0.06, 0.45, 5), gold);
        prong.rotation.x = Math.PI / 2;
        prong.position.set(offset, 0, 1.25);
        group.add(prong);
      }
    } else if (kind === 'beam' || kind === 'bolt') {
      const mesh = new THREE.Mesh(capsuleGeometry(0.14, 0.9), glowMaterial(color || 0x5ee7ff));
      mesh.rotation.x = Math.PI / 2;
      group.add(mesh);
      const halo = new THREE.Mesh(capsuleGeometry(0.26, 1.0), glowMaterial(color || 0x5ee7ff, 0.35, true));
      halo.rotation.x = Math.PI / 2;
      group.add(halo);
    } else if (kind === 'ad') {
      const ad = new THREE.Mesh(boxGeometry(0.6, 0.42, 0.06), new THREE.MeshBasicMaterial({ map: makeLabelTexture('SPAM', { background: '#ffd21f', color: '#e8262f', width: 128, height: 96, fontSize: 40 }) }));
      group.add(ad);
    } else if (kind === 'rock') {
      const rock = new THREE.Mesh(cachedGeometry('dodeca-0.4', () => new THREE.DodecahedronGeometry(0.4, 0)), toonMaterial(0xffffff, { map: makePatternTexture('stone', 0x8a7a5a) }));
      group.add(rock);
    } else if (kind === 'coffee') {
      group.add(new THREE.Mesh(sphereGeometry(0.26), toonMaterial(0x5a2e12, { emissive: 0x2a1008, emissiveIntensity: 0.4 })));
    } else {
      group.add(new THREE.Mesh(sphereGeometry(0.24), glowMaterial(color || 0xffffff)));
      group.add(new THREE.Mesh(sphereGeometry(0.42), glowMaterial(color || 0xffffff, 0.35, true)));
    }
    group.userData.kind = kind;
    group.userData.color = color;
    return group;
  }

  acquireProjectileMesh (kind, color) {
    const key = `${kind}|${color || 0}`;
    if (!this.projectilePool[key]) {
      this.projectilePool[key] = [];
    }
    const pool = this.projectilePool[key];
    const mesh = pool.pop() || this.createProjectileMesh(kind, color);
    mesh.userData.poolKey = key;
    mesh.visible = true;
    this.root.add(mesh);
    return mesh;
  }

  releaseProjectile (projectile) {
    const mesh = projectile.mesh;
    mesh.visible = false;
    this.root.remove(mesh);
    this.projectilePool[mesh.userData.poolKey].push(mesh);
    if (projectile.onExpire) {
      projectile.onExpire();
    }
  }

  spawnProjectile (options) {
    const mesh = this.acquireProjectileMesh(options.kind || 'orb', options.color);
    mesh.position.copy(options.position);
    const velocity = options.direction.clone().normalize().multiplyScalar(options.speed);
    mesh.rotation.set(0, Math.atan2(velocity.x, velocity.z), 0);
    const projectile = {
      mesh,
      velocity,
      team: options.team,
      owner: options.owner || null,
      damage: options.damage,
      radius: options.radius || 0.55,
      life: options.life || 2,
      pierce: Boolean(options.pierce),
      knockback: options.knockback === undefined ? 3 : options.knockback,
      gravity: options.gravity || 0,
      spin: options.kind === 'rock' || options.kind === 'ad',
      hitIds: new Set(),
      onExpire: options.onExpire || null,
      words: options.words
    };
    this.projectiles.push(projectile);
    return projectile;
  }

  updateProjectiles (delta) {
    const engine = this.engine;
    for (let index = this.projectiles.length - 1; index >= 0; index -= 1) {
      const projectile = this.projectiles[index];
      projectile.life -= delta;
      projectile.velocity.y -= projectile.gravity * delta;
      projectile.mesh.position.addScaledVector(projectile.velocity, delta);
      if (projectile.spin) {
        projectile.mesh.rotation.x += delta * 8;
        projectile.mesh.rotation.z += delta * 5;
      }
      let finished = projectile.life <= 0;
      const position = projectile.mesh.position;
      if (!finished) {
        for (const target of this.targetsForTeam(projectile.team)) {
          if (!target.alive || projectile.hitIds.has(target.id)) {
            continue;
          }
          const deltaX = target.position.x - position.x;
          const deltaZ = target.position.z - position.z;
          const reach = target.radius + projectile.radius;
          if (deltaX * deltaX + deltaZ * deltaZ > reach * reach) {
            continue;
          }
          if (position.y < target.position.y - 0.4 || position.y > target.position.y + target.height + 0.4) {
            continue;
          }
          if (target.team === 'player' && target.hasBuff('shield')) {
            projectile.team = 'player';
            projectile.velocity.multiplyScalar(-1.2);
            projectile.damage *= 1.5;
            projectile.hitIds.clear();
            projectile.life = 2;
            engine.audio.play('block');
            engine.ui.popupWord(position, '¡REFLEJO!', { blue: true, small: true });
            break;
          }
          projectile.hitIds.add(target.id);
          const direction = projectile.velocity.clone().setY(0).normalize();
          this.dealDamage(target, projectile.damage, projectile.owner, { direction, knockback: projectile.knockback, words: projectile.words || ['¡ZAP!', '¡PUM!'], wordChance: 0.5, sound: 'hitMedium' });
          engine.effects.burst(position, { count: 8, color: projectile.mesh.userData.color || 0xffffff, speed: 5, life: 0.3, size: 0.7 });
          if (!projectile.pierce) {
            finished = true;
            break;
          }
        }
      }
      if (!finished) {
        const ground = engine.levels.getGroundHeight(position.x, position.z, position.y + 0.5);
        if (ground !== -Infinity && position.y < ground + 0.1) {
          finished = true;
          engine.effects.burst(position, { count: 6, color: 0xffffff, speed: 4, life: 0.3, size: 0.6 });
        }
      }
      if (finished) {
        this.releaseProjectile(projectile);
        this.projectiles.splice(index, 1);
      }
    }
  }

  updateShockwaves (delta) {
    for (let index = this.shockwaves.length - 1; index >= 0; index -= 1) {
      const wave = this.shockwaves[index];
      wave.radius += wave.speed * delta;
      for (const target of this.targetsForTeam(wave.team)) {
        if (!target.alive || wave.hitIds.has(target.id)) {
          continue;
        }
        const distance = Math.hypot(target.position.x - wave.center.x, target.position.z - wave.center.z);
        if (Math.abs(distance - wave.radius) > 0.8 + target.radius * 0.5) {
          continue;
        }
        if (target.position.y - target.groundHeight > 0.55 || target.flying) {
          continue;
        }
        wave.hitIds.add(target.id);
        this.dealDamage(target, wave.damage, wave.source, { direction: horizontalDirection(wave.center, target.position, new THREE.Vector3()), knockback: 8, launch: 7, words: ['¡ONDA!'], wordChance: 1 });
      }
      if (wave.radius >= wave.maxRadius) {
        this.shockwaves.splice(index, 1);
      }
    }
  }

  updateFallingBlocks (delta) {
    for (let index = this.fallingBlocks.length - 1; index >= 0; index -= 1) {
      const block = this.fallingBlocks[index];
      block.time += delta;
      const amount = Math.min(1, block.time / block.duration);
      block.mesh.position.y = block.from + (block.to - block.from) * amount * amount;
      block.mesh.rotation.y += delta * 3;
      if (amount >= 1) {
        this.root.remove(block.mesh);
        this.fallingBlocks.splice(index, 1);
      }
    }
  }

  updateBeam (delta) {
    const beam = this.beam;
    if (!beam) {
      return;
    }
    const owner = beam.owner;
    beam.time += delta;
    beam.tick -= delta;
    const angle = owner.yaw + beam.time * beam.turnSpeed;
    this.beamMesh.visible = owner.alive;
    this.beamMesh.position.set(owner.position.x, owner.position.y + owner.height * 0.55, owner.position.z);
    this.beamMesh.rotation.set(0, angle, 0);
    this.beamMesh.scale.set(1 + Math.sin(beam.time * 40) * 0.2, 1 + Math.sin(beam.time * 40) * 0.2, 1);
    if (beam.tick <= 0) {
      beam.tick = 0.14;
      const forwardX = Math.sin(angle);
      const forwardZ = Math.cos(angle);
      for (const target of this.enemies) {
        if (!target.alive) {
          continue;
        }
        const deltaX = target.position.x - owner.position.x;
        const deltaZ = target.position.z - owner.position.z;
        const along = deltaX * forwardX + deltaZ * forwardZ;
        const across = Math.abs(deltaX * forwardZ - deltaZ * forwardX);
        if (along > 0 && along < 18 && across < 1.1 + target.radius) {
          this.dealDamage(target, beam.damage, owner, { direction: new THREE.Vector3(forwardX, 0, forwardZ), knockback: 2, words: ['¡FZZZT!'], wordChance: 0.2, sound: 'zap', energyGain: 0 });
        }
      }
    }
    if (beam.time >= beam.duration) {
      this.beamMesh.visible = false;
      this.beam = null;
      if (beam.onEnd) {
        beam.onEnd();
      }
    }
  }

  updateDash (player) {
    const dash = player.dashInfo;
    if (!dash) {
      return;
    }
    for (const target of this.enemies) {
      if (!target.alive || dash.hitIds.has(target.id)) {
        continue;
      }
      if (player.distanceTo(target) - target.radius < 1.4) {
        dash.hitIds.add(target.id);
        this.dealDamage(target, dash.damage, player, { direction: dash.direction, knockback: dash.knockback, heavy: true, words: ['¡EMBESTIDA!', '¡BAM!'], wordChance: 0.7, sound: 'hitHeavy', launch: 5 });
        this.engine.camera.shake(0.3);
      }
    }
  }

  update (delta) {
    this.stats.time += delta;
    for (let index = this.timeline.length - 1; index >= 0; index -= 1) {
      const entry = this.timeline[index];
      entry.time -= delta;
      if (entry.time <= 0) {
        this.timeline.splice(index, 1);
        try {
          entry.callback();
        } catch (error) {
          console.error('Error en evento programado', error);
        }
      }
    }
    this.updateProjectiles(delta);
    this.updateShockwaves(delta);
    this.updateFallingBlocks(delta);
    this.updateBeam(delta);
    if (this.player && this.player.alive) {
      this.updateDash(this.player);
    }
    this.separateFighters();
    if (this.combo > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.engine.ui.updateCombo(0);
      }
    }
  }
}
