import * as THREE from 'three';
import { ENEMY_TYPES, BOSSES } from '../data/enemies.js';
import { buildEnemyModel } from './EnemyModels.js';
import { Fighter } from './Fighter.js';
import { setOutlineVisibility } from './ModelKit.js';

const MAX_SIMULTANEOUS_ATTACKERS = 2;
const tempVector = new THREE.Vector3();
const tempDirection = new THREE.Vector3();

function randomRange (minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

export class EnemyAI {
  constructor (engine) {
    this.engine = engine;
    this.enemies = [];
    this.boss = null;
  }

  get aliveCount () {
    let count = 0;
    for (const enemy of this.enemies) {
      if (enemy.alive) {
        count += 1;
      }
    }
    return count;
  }

  clear () {
    const levelRoot = this.engine.scene.levelRoot;
    for (const enemy of this.enemies) {
      levelRoot.remove(enemy.root);
      levelRoot.remove(enemy.blob);
    }
    this.enemies.length = 0;
    this.boss = null;
  }

  createFighter (definition, model, isBoss) {
    const fighter = new Fighter({
      team: 'enemy',
      model,
      name: definition.name,
      maxHealth: definition.health,
      speed: definition.speed,
      strength: 1,
      defense: 1,
      radius: definition.radius,
      height: definition.height,
      mass: definition.mass,
      flying: definition.flying,
      hover: definition.hover,
      superArmor: definition.superArmor,
      isBoss
    });
    fighter.definition = definition;
    fighter.attackTimer = randomRange(0.8, 2);
    fighter.orbitAngle = Math.random() * Math.PI * 2;
    fighter.outlineVisible = true;
    return fighter;
  }

  spawn (typeId, position, options = {}) {
    const engine = this.engine;
    const definition = ENEMY_TYPES[typeId];
    if (!definition) {
      return null;
    }
    const model = buildEnemyModel(definition.model, engine);
    const fighter = this.createFighter(definition, model, false);
    fighter.typeId = typeId;
    fighter.position.copy(position);
    if (fighter.flying) {
      fighter.position.y += fighter.hover;
    }
    fighter.faceTowards(engine.combat.player ? engine.combat.player.position : new THREE.Vector3());
    engine.scene.levelRoot.add(fighter.root);
    engine.scene.levelRoot.add(fighter.blob);
    this.enemies.push(fighter);
    if (!options.silent) {
      engine.effects.ring(position, { color: 0xb24bff, from: 0.2, to: 2.2, duration: 0.5 });
      engine.effects.burst(tempVector.copy(position).setY(position.y + 1), { count: 10, color: [0xb24bff, 0xffffff], speed: 5, life: 0.5, size: 0.8 });
    }
    return fighter;
  }

  spawnBoss (bossId, position) {
    const engine = this.engine;
    const definition = BOSSES[bossId];
    const model = buildEnemyModel(definition.model, engine);
    const fighter = this.createFighter(definition, model, true);
    fighter.typeId = bossId;
    fighter.superArmor = true;
    fighter.position.copy(position);
    if (fighter.flying) {
      fighter.position.y += fighter.hover;
    }
    fighter.phaseIndex = 0;
    fighter.attack = null;
    fighter.lastAttack = null;
    fighter.attackTimer = 2.2;
    engine.scene.levelRoot.add(fighter.root);
    engine.scene.levelRoot.add(fighter.blob);
    this.enemies.push(fighter);
    this.boss = fighter;
    return fighter;
  }

  onEnemyKilled (enemy) {
    const engine = this.engine;
    enemy.removeTimer = enemy.isBoss ? 3.2 : 1.5;
    enemy.attack = null;
    const roll = Math.random();
    if (!enemy.isBoss) {
      if (roll < 0.14) {
        engine.levels.spawnPickup('health', enemy.position);
      } else if (roll < 0.3) {
        engine.levels.spawnPickup('energy', enemy.position);
      }
    }
    engine.levels.onEnemyKilled(enemy);
  }

  attackersBusy () {
    let count = 0;
    for (const enemy of this.enemies) {
      if (enemy.alive && !enemy.isBoss && (enemy.state === 'windup' || enemy.state === 'enemyAttack' || enemy.state === 'dash')) {
        count += 1;
      }
    }
    return count;
  }

  moveToward (enemy, target, speedFactor, delta) {
    const engine = this.engine;
    const direction = tempDirection.set(target.x - enemy.position.x, 0, target.z - enemy.position.z);
    const length = direction.length();
    if (length < 0.05) {
      enemy.velocity.set(0, 0, 0);
      return;
    }
    direction.multiplyScalar(1 / length);
    const speed = enemy.speed * speedFactor;
    if (!enemy.flying) {
      const aheadX = enemy.position.x + direction.x * (enemy.radius + 0.6);
      const aheadZ = enemy.position.z + direction.z * (enemy.radius + 0.6);
      if (engine.levels.getGroundHeight(aheadX, aheadZ, enemy.position.y + 0.5) === -Infinity) {
        enemy.velocity.set(0, 0, 0);
        return;
      }
    }
    enemy.velocity.x += (direction.x * speed - enemy.velocity.x) * Math.min(1, delta * 8);
    enemy.velocity.z += (direction.z * speed - enemy.velocity.z) * Math.min(1, delta * 8);
    enemy.yaw = Math.atan2(direction.x, direction.z);
  }

  stop (enemy, delta) {
    enemy.velocity.x -= enemy.velocity.x * Math.min(1, delta * 10);
    enemy.velocity.z -= enemy.velocity.z * Math.min(1, delta * 10);
  }

  orbitPoint (enemy, player, radius, delta, speed = 0.6) {
    enemy.orbitAngle += delta * speed;
    return tempVector.set(player.position.x + Math.cos(enemy.orbitAngle) * radius, 0, player.position.z + Math.sin(enemy.orbitAngle) * radius);
  }

  update (delta) {
    const engine = this.engine;
    const combat = engine.combat;
    const player = combat.player;
    const camera = engine.scene.camera;
    const quality = engine.quality;
    for (let index = this.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = this.enemies[index];
      enemy.updateTimers(delta);
      if (!enemy.alive) {
        enemy.removeTimer -= delta;
        enemy.velocity.set(0, 0, 0);
        if (enemy.removeTimer < 0.7) {
          enemy.root.position.y -= delta * 1.6;
        } else {
          combat.updatePhysics(enemy, delta);
        }
        enemy.updateVisual(delta);
        if (enemy.removeTimer <= 0) {
          engine.scene.levelRoot.remove(enemy.root);
          engine.scene.levelRoot.remove(enemy.blob);
          this.enemies.splice(index, 1);
        }
        continue;
      }

      const disabled = enemy.frozen > 0 || enemy.stun > 0 || enemy.state === 'hit' || enemy.state === 'stunned';
      if (disabled) {
        this.stop(enemy, delta);
        if ((enemy.state === 'hit' || enemy.state === 'stunned') && enemy.stateTime >= enemy.stateDuration && enemy.stun <= 0 && enemy.frozen <= 0) {
          enemy.setState('idle');
        }
        if (enemy.isBoss && enemy.attack) {
          enemy.attack = null;
        }
      } else if (!player || !player.alive || player.hasBuff('stealth')) {
        this.wander(enemy, delta);
      } else if (enemy.isBoss) {
        this.updateBoss(enemy, player, delta);
      } else {
        this.updateBehavior(enemy, player, delta);
      }

      combat.updatePhysics(enemy, delta);
      const horizontalSpeed = Math.hypot(enemy.velocity.x, enemy.velocity.z);
      enemy.anim.moveRatio = Math.min(1, horizontalSpeed / Math.max(0.5, enemy.speed));
      enemy.anim.runPhase += horizontalSpeed * delta * 1.6 / Math.max(1, enemy.root.scale.x);
      enemy.updateVisual(delta);

      if (quality.outlines && (quality.name === 'high' || enemy.isBoss)) {
        const far = enemy.position.distanceToSquared(camera.position) > 26 * 26;
        if (far === enemy.outlineVisible) {
          enemy.outlineVisible = !far;
          setOutlineVisibility(enemy.root, !far);
        }
      } else if (enemy.outlineVisible) {
        enemy.outlineVisible = false;
        setOutlineVisibility(enemy.root, false);
      }
    }
  }

  wander (enemy, delta) {
    if (enemy.state !== 'idle' && enemy.state !== 'run') {
      if (enemy.stateTime >= enemy.stateDuration) {
        enemy.setState('idle');
      }
      this.stop(enemy, delta);
      return;
    }
    if (!enemy.wanderTarget || enemy.position.distanceTo(enemy.wanderTarget) < 1.2) {
      enemy.wanderTarget = this.engine.levels.randomPointNear(enemy.position, 6);
    }
    this.moveToward(enemy, enemy.wanderTarget, 0.35, delta);
  }

  finishTimedState (enemy) {
    if ((enemy.state === 'enemyAttack' || enemy.state === 'dash') && enemy.stateTime >= enemy.stateDuration) {
      enemy.setState('idle');
      enemy.flyOffset = 0;
      return true;
    }
    return false;
  }

  updateBehavior (enemy, player, delta) {
    const engine = this.engine;
    const combat = engine.combat;
    const definition = enemy.definition;
    const distance = enemy.distanceTo(player) - player.radius;
    enemy.attackTimer -= delta;
    this.finishTimedState(enemy);

    if (enemy.state === 'windup') {
      this.stop(enemy, delta);
      if (definition.behavior !== 'charger') {
        enemy.faceTowards(player.position);
      }
      if (enemy.stateTime >= enemy.stateDuration) {
        this.releaseAttack(enemy, player);
      }
      return;
    }

    if (enemy.state === 'dash') {
      const speed = definition.dashSpeed || 16;
      enemy.velocity.set(enemy.dashDirection.x * speed, 0, enemy.dashDirection.z * speed);
      if (definition.behavior === 'flyer') {
        enemy.flyOffset = -(enemy.hover - 0.8);
      }
      if (!enemy.dashHit && distance < enemy.radius + 0.4) {
        enemy.dashHit = true;
        combat.dealDamage(player, definition.damage, enemy, { knockback: 8, words: definition.words, wordChance: 0.5 });
      }
      return;
    }

    if (enemy.state === 'enemyAttack') {
      this.stop(enemy, delta);
      return;
    }

    const slotsFull = this.attackersBusy() >= MAX_SIMULTANEOUS_ATTACKERS;
    switch (definition.behavior) {
      case 'melee':
      case 'brute': {
        if (distance > definition.range * 0.85) {
          if (slotsFull && distance < 6) {
            this.moveToward(enemy, this.orbitPoint(enemy, player, 4.2, delta), 0.6, delta);
          } else {
            this.moveToward(enemy, player.position, 1, delta);
          }
        } else {
          this.stop(enemy, delta);
          enemy.faceTowards(player.position);
          if (enemy.attackTimer <= 0 && !slotsFull) {
            this.beginWindup(enemy);
          }
        }
        break;
      }
      case 'ranged':
      case 'caster': {
        const preferred = definition.behavior === 'caster' ? 10 : 8;
        if (distance > definition.range) {
          this.moveToward(enemy, player.position, 1, delta);
        } else if (distance < preferred - 3) {
          const away = tempVector.set(enemy.position.x * 2 - player.position.x, 0, enemy.position.z * 2 - player.position.z);
          this.moveToward(enemy, away, 0.8, delta);
          enemy.faceTowards(player.position);
        } else {
          this.moveToward(enemy, this.orbitPoint(enemy, player, preferred, delta, 0.25), 0.45, delta);
          enemy.faceTowards(player.position);
        }
        if (enemy.attackTimer <= 0 && distance < definition.range + 2) {
          this.beginWindup(enemy);
        }
        break;
      }
      case 'charger': {
        if (distance > definition.range || slotsFull) {
          const target = slotsFull ? this.orbitPoint(enemy, player, 7, delta, 0.4) : player.position;
          this.moveToward(enemy, target, 1, delta);
        } else if (enemy.attackTimer <= 0) {
          enemy.faceTowards(player.position);
          this.beginWindup(enemy);
        } else {
          this.moveToward(enemy, this.orbitPoint(enemy, player, Math.max(4, distance), delta, 0.5), 0.6, delta);
        }
        break;
      }
      case 'flyer': {
        const orbit = this.orbitPoint(enemy, player, 5.5, delta, 0.8);
        this.moveToward(enemy, orbit, 0.9, delta);
        enemy.faceTowards(player.position);
        if (enemy.attackTimer <= 0 && !slotsFull && distance < 9) {
          this.beginWindup(enemy);
        }
        break;
      }
      default:
        break;
    }
  }

  beginWindup (enemy) {
    const engine = this.engine;
    const definition = enemy.definition;
    enemy.setState('windup', definition.windup);
    if (definition.behavior === 'brute') {
      const center = enemy.position.clone().addScaledVector(enemy.forward(tempDirection), 1.6);
      enemy.slamCenter = center;
      engine.effects.decal(center, 3, definition.windup);
    } else if (definition.behavior === 'charger') {
      enemy.dashDirection = enemy.forward(new THREE.Vector3());
      engine.effects.decal(enemy.position, 1.4, definition.windup, 0xffa020);
      engine.audio.play('charge');
    } else if (definition.behavior === 'flyer') {
      enemy.flyOffset = 1.2;
    }
  }

  releaseAttack (enemy, player) {
    const engine = this.engine;
    const combat = engine.combat;
    const definition = enemy.definition;
    enemy.attackTimer = definition.cooldown * randomRange(0.8, 1.3);
    switch (definition.behavior) {
      case 'melee': {
        enemy.setState('enemyAttack', 0.35);
        enemy.knockback.addScaledVector(enemy.forward(tempDirection), 3);
        combat.meleeHit(enemy, { damage: definition.damage, range: definition.range + 0.3, arc: 1.1, knockback: 4, words: definition.words });
        engine.audio.play('enemySwing');
        break;
      }
      case 'brute': {
        enemy.setState('enemyAttack', 0.5);
        const center = enemy.slamCenter || enemy.position;
        combat.areaDamage(center, 3, definition.damage, 'enemy', { source: enemy, knockback: 10, launch: 7, words: definition.words, wordChance: 1 });
        engine.effects.ring(center, { color: 0xd8c8a8, to: 3.6, duration: 0.4 });
        engine.effects.burst(center, { count: 14, color: [0x8a8f9a, 0xd8c8a8], speed: 8, life: 0.5, size: 1.1, upward: 1 });
        engine.camera.shake(0.35);
        engine.audio.play('explosion');
        break;
      }
      case 'ranged': {
        enemy.setState('enemyAttack', 0.3);
        const origin = enemy.position.clone();
        origin.y += enemy.height * 0.5;
        const target = player.position.clone();
        target.y += player.height * 0.5;
        const direction = target.sub(origin).normalize();
        combat.spawnProjectile({ kind: definition.projectile, color: definition.color, position: origin.addScaledVector(direction, enemy.radius + 0.3), direction, speed: definition.projectileSpeed, damage: definition.damage, team: 'enemy', owner: enemy, life: 3, radius: 0.5, knockback: 4 });
        engine.audio.play('enemyShot');
        break;
      }
      case 'caster': {
        enemy.setState('enemyAttack', 0.5);
        combat.telegraphStrike(player.position, { delay: 0.9, radius: 2.2, damage: definition.damage, team: 'enemy', source: enemy, kind: 'lightning' });
        engine.audio.play('zap');
        break;
      }
      case 'charger':
      case 'flyer': {
        enemy.dashHit = false;
        if (!enemy.dashDirection || definition.behavior === 'flyer') {
          enemy.dashDirection = new THREE.Vector3();
        }
        if (definition.behavior === 'flyer') {
          enemy.dashDirection.set(player.position.x - enemy.position.x, 0, player.position.z - enemy.position.z).normalize();
          enemy.yaw = Math.atan2(enemy.dashDirection.x, enemy.dashDirection.z);
        }
        enemy.setState('dash', definition.behavior === 'flyer' ? 0.55 : 0.7);
        engine.audio.play(enemy.typeId === 'duck' ? 'squeak' : 'dash');
        break;
      }
      default:
        enemy.setState('idle');
        break;
    }
  }

  updateBoss (boss, player, delta) {
    const engine = this.engine;
    const definition = boss.definition;
    const ratio = boss.health / boss.maxHealth;
    let phaseIndex = 0;
    definition.phases.forEach((phase, index) => {
      if (ratio <= phase.threshold) {
        phaseIndex = index;
      }
    });
    if (phaseIndex > boss.phaseIndex) {
      boss.phaseIndex = phaseIndex;
      boss.attack = null;
      boss.invulnerable = 1.2;
      boss.setState('windup', 1);
      engine.ui.banner(`¡FASE ${phaseIndex + 1}!`, definition.name);
      engine.ui.updateBossPhase(phaseIndex + 1, definition.phases.length);
      engine.audio.play('roar');
      engine.camera.shake(0.6);
      this.engine.combat.shockwave(boss.position.clone().setY(boss.groundHeight > -50 ? boss.groundHeight : boss.position.y), { speed: 14, maxRadius: 14, damage: 6, team: 'enemy', source: boss, color: 0xffd21f });
      return;
    }
    const phase = definition.phases[boss.phaseIndex];
    if (boss.attack) {
      this.runBossAttack(boss, player, phase, delta);
      return;
    }
    if (boss.state === 'windup' && boss.stateTime < boss.stateDuration) {
      this.stop(boss, delta);
      return;
    }
    if (boss.state !== 'idle' && boss.state !== 'run') {
      boss.setState('idle');
    }
    const distance = boss.distanceTo(player);
    if (distance > boss.radius + 3.5) {
      this.moveToward(boss, player.position, phase.speed, delta);
    } else {
      this.stop(boss, delta);
      boss.faceTowards(player.position);
    }
    boss.attackTimer -= delta;
    if (boss.attackTimer <= 0) {
      const options = phase.attacks.filter((attack) => attack !== boss.lastAttack);
      const choice = options[Math.floor(Math.random() * options.length)] || phase.attacks[0];
      boss.lastAttack = choice;
      boss.attack = { type: choice, time: 0, stage: 0 };
      boss.attackTimer = phase.cooldown * randomRange(0.85, 1.2);
    }
  }

  bossGround (boss) {
    return new THREE.Vector3(boss.position.x, boss.groundHeight > -50 ? boss.groundHeight : boss.position.y, boss.position.z);
  }

  runBossAttack (boss, player, phase, delta) {
    const engine = this.engine;
    const combat = engine.combat;
    const definition = boss.definition;
    const attack = boss.attack;
    attack.time += delta;
    const time = attack.time;
    const once = (stage, callback) => {
      if (attack.stage === stage) {
        attack.stage += 1;
        callback();
      }
    };
    const finish = (at) => {
      if (time >= at) {
        boss.attack = null;
        if (boss.state !== 'stunned') {
          boss.setState('idle');
        }
      }
    };
    const phaseBonus = boss.phaseIndex;

    switch (attack.type) {
      case 'slam': {
        this.stop(boss, delta);
        once(0, () => {
          boss.setState('windup', 0.9);
          engine.effects.decal(this.bossGround(boss), 6, 0.9);
        });
        if (time >= 0.9) {
          once(1, () => {
            boss.setState('enemyAttack', 0.5);
            const center = this.bossGround(boss);
            combat.areaDamage(center, 6, definition.damage, 'enemy', { source: boss, knockback: 12, launch: 9, words: definition.words, wordChance: 1 });
            engine.effects.ring(center, { color: 0xffd21f, to: 7, duration: 0.5 });
            engine.effects.burst(center, { count: 24, color: [0xd8c8a8, 0xffd21f], speed: 11, life: 0.6, size: 1.3, upward: 1 });
            engine.camera.shake(0.6);
            engine.audio.play('explosion');
          });
        }
        finish(1.5);
        break;
      }
      case 'charge': {
        once(0, () => {
          boss.setState('windup', 0.75);
          boss.faceTowards(player.position);
          engine.effects.decal(this.bossGround(boss), boss.radius + 1, 0.75, 0xffa020);
          engine.audio.play('charge');
        });
        if (time < 0.75) {
          this.stop(boss, delta);
          boss.faceTowards(player.position);
        } else if (time < 1.6) {
          once(1, () => {
            boss.setState('dash', 0.85);
            boss.dashDirection = boss.forward(new THREE.Vector3());
            boss.dashHit = false;
          });
          const speed = 17 + phaseBonus * 2;
          boss.velocity.set(boss.dashDirection.x * speed, 0, boss.dashDirection.z * speed);
          if (!boss.dashHit && boss.distanceTo(player) < boss.radius + player.radius + 0.4) {
            boss.dashHit = true;
            combat.dealDamage(player, definition.damage * 1.1, boss, { knockback: 14, launch: 8, words: ['¡ARROLLADO!'], wordChance: 1 });
          }
        } else {
          once(2, () => {
            boss.setState('stunned', 0.8);
            engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height), '¡MAREADO!', { small: true });
          });
          this.stop(boss, delta);
        }
        finish(2.4);
        break;
      }
      case 'burst': {
        this.stop(boss, delta);
        once(0, () => {
          boss.setState('windup', 0.6);
        });
        const fire = (offset) => {
          const count = 12 + phaseBonus * 4;
          const origin = boss.position.clone();
          origin.y += Math.min(boss.height * 0.5, 2.6);
          for (let shot = 0; shot < count; shot += 1) {
            const angle = (shot / count) * Math.PI * 2 + offset;
            const direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
            combat.spawnProjectile({ kind: definition.projectile, color: definition.color, position: origin.clone().addScaledVector(direction, boss.radius), direction, speed: 9 + phaseBonus, damage: definition.damage * 0.55, team: 'enemy', owner: boss, life: 3.2, radius: 0.55 });
          }
          engine.audio.play('enemyShot');
        };
        if (time >= 0.6) {
          once(1, () => {
            boss.setState('enemyAttack', 0.4);
            fire(0);
          });
        }
        if (phaseBonus >= 2 && time >= 1.0) {
          once(2, () => fire(Math.PI / 16));
        }
        finish(1.4);
        break;
      }
      case 'aimed': {
        this.stop(boss, delta);
        boss.faceTowards(player.position);
        once(0, () => boss.setState('windup', 0.5));
        [0.5, 0.75, 1.0].forEach((at, volley) => {
          if (time >= at) {
            once(volley + 1, () => {
              boss.setState('enemyAttack', 0.2);
              const origin = boss.position.clone();
              origin.y += Math.min(boss.height * 0.55, 2.8);
              const target = player.position.clone();
              target.y += player.height * 0.5;
              const base = target.sub(origin).normalize();
              for (const spread of [-0.18, 0, 0.18]) {
                const direction = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
                combat.spawnProjectile({ kind: definition.projectile, color: definition.color, position: origin.clone().addScaledVector(direction, boss.radius), direction, speed: 14 + phaseBonus * 2, damage: definition.damage * 0.6, team: 'enemy', owner: boss, life: 3, radius: 0.55 });
              }
              engine.audio.play('enemyShot');
            });
          }
        });
        finish(1.4);
        break;
      }
      case 'summon': {
        this.stop(boss, delta);
        once(0, () => {
          boss.setState('windup', 0.7);
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), (definition.lines && definition.lines.summon) || '¡REFUERZOS!', { big: true });
        });
        if (time >= 0.7) {
          once(1, () => {
            boss.setState('enemyAttack', 0.4);
            const room = Math.max(0, 7 - this.aliveCount);
            const count = Math.min(room, 2 + Math.min(1, phaseBonus));
            for (let index = 0; index < count; index += 1) {
              const point = engine.levels.randomPointNear(boss.position, 6, 3);
              this.spawn(phase.summon, point);
            }
            engine.audio.play('portal');
          });
        }
        finish(1.2);
        break;
      }
      case 'rings': {
        this.stop(boss, delta);
        once(0, () => {
          boss.setState('windup', 0.7);
          if (definition.lines && definition.lines.rings) {
            engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), definition.lines.rings, { big: true });
          }
          engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.8), '¡SALTA!', { big: true });
        });
        const emit = () => {
          boss.setState('enemyAttack', 0.4);
          combat.shockwave(this.bossGround(boss), { speed: 10, maxRadius: 26, damage: definition.damage * 0.8, team: 'enemy', source: boss, color: 0xff3b3b });
          engine.camera.shake(0.5);
          engine.audio.play('explosion');
        };
        if (time >= 0.7) {
          once(1, emit);
        }
        if (phaseBonus >= 1 && time >= 1.6) {
          once(2, emit);
        }
        finish(2.4);
        break;
      }
      case 'strikes': {
        this.stop(boss, delta);
        once(0, () => {
          boss.setState('windup', 0.5);
          if (definition.lines && definition.lines.strikes) {
            engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), definition.lines.strikes, { big: true });
          }
        });
        if (time >= 0.5) {
          once(1, () => {
            boss.setState('enemyAttack', 0.5);
            const count = 4 + phaseBonus * 2;
            for (let index = 0; index < count; index += 1) {
              const offset = index === 0 ? new THREE.Vector3() : new THREE.Vector3(randomRange(-6, 6), 0, randomRange(-6, 6));
              combat.telegraphStrike(player.position.clone().add(offset), { delay: 0.95 + index * 0.08, radius: 2.3, damage: definition.damage * 0.75, team: 'enemy', source: boss, kind: 'lightning' });
            }
            engine.audio.play('zap');
          });
        }
        finish(1.7);
        break;
      }
      case 'rain404': {
        this.stop(boss, delta);
        once(0, () => {
          boss.setState('windup', 0.5);
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), (definition.lines && definition.lines.rain404) || '¡ERROR 404!', { big: true });
        });
        if (time >= 0.5) {
          once(1, () => {
            boss.setState('enemyAttack', 0.6);
            for (let index = 0; index < 10; index += 1) {
              const offset = index === 0 ? new THREE.Vector3() : new THREE.Vector3(randomRange(-8, 8), 0, randomRange(-8, 8));
              combat.telegraphStrike(player.position.clone().add(offset), { delay: 1.0 + index * 0.17, radius: 1.9, damage: definition.damage * 0.7, team: 'enemy', source: boss, kind: 'block404', color: 0xffd21f });
            }
          });
        }
        finish(2.4);
        break;
      }
      case 'teleport': {
        this.stop(boss, delta);
        once(0, () => {
          boss.setState('windup', 0.45);
          engine.effects.burst(tempVector.copy(boss.position).setY(boss.position.y + 1), { count: 20, color: [definition.color, 0xffffff], speed: 7, life: 0.5, size: 1.2 });
          engine.audio.play('portal');
        });
        if (time >= 0.45) {
          once(1, () => {
            const point = engine.levels.randomPointNear(player.position, 12, 7);
            boss.position.set(point.x, point.y + (boss.flying ? boss.hover : 0), point.z);
            boss.knockback.set(0, 0, 0);
            engine.effects.ring(point, { color: definition.color, from: 0.5, to: 5, duration: 0.5 });
            engine.effects.burst(tempVector.copy(boss.position).setY(boss.position.y + 1), { count: 20, color: [definition.color, 0xffffff], speed: 7, life: 0.5, size: 1.2 });
          });
        }
        finish(1.0);
        break;
      }
      default:
        boss.attack = null;
        break;
    }
  }
}
