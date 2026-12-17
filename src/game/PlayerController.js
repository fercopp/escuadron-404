import * as THREE from 'three';
import { GRAVITY } from './CombatSystem.js';
import { sphereGeometry, glowMaterial } from './ModelKit.js';
import { SwingTrail } from '../fx/SwingTrail.js';

const JUMP_VELOCITY = 12.5;
const ACTIONS = ['jump', 'dodge', 'light', 'heavy', 'skill1', 'skill2', 'ultimate'];
const tempVector = new THREE.Vector3();

function angleLerp (from, to, amount) {
  let difference = to - from;
  while (difference > Math.PI) {
    difference -= Math.PI * 2;
  }
  while (difference < -Math.PI) {
    difference += Math.PI * 2;
  }
  return from + difference * amount;
}

/**
 * Traduce la entrada del jugador en movimiento, combos, habilidades y ataques especiales.
 */
export class PlayerController {
  constructor (engine) {
    this.engine = engine;
    this.fighter = null;
    this.bufferedAction = null;
    this.bufferTime = 0;
    this.comboIndex = 0;
    this.lastAttackTime = -10;
    this.attackToken = 0;
    this.idleTimer = 0;
    this.lowHealthWarned = false;
  }

  spawn (character, position) {
    const engine = this.engine;
    const fighter = engine.characters.createPlayerFighter(character);
    fighter.position.copy(position);
    fighter.lastSafePosition.copy(position);
    fighter.yaw = Math.PI;
    fighter.baseHeight = fighter.height;
    fighter.currentScale = 1;
    fighter.onLand = (impactSpeed) => this.handleLanding(impactSpeed);
    engine.scene.levelRoot.add(fighter.root);
    engine.scene.levelRoot.add(fighter.blob);
    this.bubble = new THREE.Mesh(sphereGeometry(1), glowMaterial(0x5dff7a, 0.22, true));
    this.bubble.visible = false;
    engine.scene.levelRoot.add(this.bubble);
    if (this.trail) {
      this.trail.dispose();
    }
    this.trail = new SwingTrail(engine.scene.levelRoot, character.trailColor || 0xfff1a8);
    this.fighter = fighter;
    this.comboIndex = 0;
    this.bufferedAction = null;
    this.lowHealthWarned = false;
    engine.combat.setPlayer(fighter);
    return fighter;
  }

  despawn () {
    if (this.trail) {
      this.trail.dispose();
      this.trail = null;
    }
    this.fighter = null;
    this.bubble = null;
  }

  get character () {
    return this.fighter ? this.fighter.character : null;
  }

  update (delta) {
    const engine = this.engine;
    const player = this.fighter;
    if (!player) {
      return;
    }
    const input = engine.input;
    player.updateTimers(delta);
    for (const key in player.cooldowns) {
      player.cooldowns[key] = Math.max(0, player.cooldowns[key] - delta);
    }

    if (!player.alive) {
      player.velocity.set(0, 0, 0);
      engine.combat.updatePhysics(player, delta);
      player.updateVisual(delta);
      return;
    }

    if (input.consume('pause')) {
      engine.pause();
      return;
    }

    for (const action of ACTIONS) {
      if (input.consume(action)) {
        this.bufferedAction = action;
        this.bufferTime = 0.28;
      }
    }
    this.bufferTime -= delta;
    if (this.bufferTime <= 0) {
      this.bufferedAction = null;
    }

    const move = input.getMove();
    const cameraYaw = engine.camera.yaw;
    const forwardX = -Math.sin(cameraYaw);
    const forwardZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);
    let worldX = rightX * move.x + forwardX * move.y;
    let worldZ = rightZ * move.x + forwardZ * move.y;
    const moveMagnitude = Math.min(1, Math.hypot(move.x, move.y));
    if (moveMagnitude > 0.01) {
      const length = Math.hypot(worldX, worldZ);
      worldX /= length;
      worldZ /= length;
    }
    if (moveMagnitude > 0.3) {
      engine.levels.tutorialAction('move');
    }

    this.updateScale(player, delta);
    this.updateBubble(player);

    if (player.climbTarget) {
      this.updateClimb(player, delta);
      player.updateVisual(delta);
      return;
    }

    let speedFactor = 1;
    if (player.hasBuff('shrink')) {
      speedFactor *= 1.45;
    }
    if (player.hasBuff('stealth')) {
      speedFactor *= 1.15;
    }
    if (player.hasBuff('giant')) {
      speedFactor *= 0.9;
    }
    const speed = player.speed * speedFactor;

    if (player.dodge) {
      player.dodge.time -= delta;
      player.velocity.set(player.dodge.direction.x * 15, 0, player.dodge.direction.z * 15);
      if (player.dodge.time <= 0) {
        player.dodge = null;
        if (player.state === 'dodge') {
          player.setState('idle');
        }
      }
    } else if (player.dashInfo) {
      player.velocity.set(player.dashInfo.direction.x * player.dashInfo.speed, 0, player.dashInfo.direction.z * player.dashInfo.speed);
      if (player.state !== 'dash' || player.stateTime >= player.stateDuration) {
        player.dashInfo = null;
        player.setState('idle');
      }
    } else if (player.leaping) {
      player.velocity.x += worldX * moveMagnitude * delta * 6;
      player.velocity.z += worldZ * moveMagnitude * delta * 6;
      if (player.grounded && player.stateTime > 0.15) {
        player.leaping = false;
      }
    } else {
      this.updateGroundState(player, delta, worldX, worldZ, moveMagnitude, speed);
    }

    if (player.isBusy() && player.stateDuration > 0 && player.stateTime >= player.stateDuration && !player.dodge && !player.dashInfo && !player.leaping) {
      player.setState('idle');
    }

    if (this.bufferedAction && this.canAct(player, this.bufferedAction)) {
      const action = this.bufferedAction;
      this.bufferedAction = null;
      this.performAction(player, action, worldX, worldZ, moveMagnitude);
    }

    if (player.state === 'idle' && moveMagnitude < 0.05 && player.grounded) {
      this.idleTimer += delta;
      if (player.character.passive === 'lazy' && player.energy < player.maxEnergy) {
        player.energy = Math.min(player.maxEnergy, player.energy + delta * 7);
        this.lazyTick = (this.lazyTick || 0) + delta;
        if (this.lazyTick > 3) {
          this.lazyTick = 0;
          engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.4), 'ZZZ... +ENERGÍA', { small: true, blue: true });
        }
      }
      if (this.idleTimer > 7 && player.model.extras.snake && Math.random() < 0.5) {
        this.idleTimer = -6;
        this.snakeGag(player);
      } else if (this.idleTimer > 4 && player.character.idleGag === 'sleepy') {
        this.idleTimer = -4;
        const lines = ['ZZZ...', 'Zzz... ¿ya terminó la junta?', 'Zzz... cinco minutitos más...', 'Cuando nazca mi hijo, le pongo Bob Esponja.', 'Tengo que ahorrar para pañales.', 'Bob Esponja sí sabía trabajar. Zzz...'];
        player.setState('stunned', 1.4);
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), lines[Math.floor(Math.random() * lines.length)], { small: true, blue: true });
      } else if (this.idleTimer > 6 && player.character.idleGag === 'romeo') {
        this.idleTimer = -5;
        const lines = ['¿Y si hay alguna enemiga soltera?', 'Ya me descargué otra app de citas.', '¡No mames, cero matches!', '¿Unas retas de Smash o qué?', 'Mido poco, pero tengo mucho amor que dar.', '¡#$%@! Se me olvidó qué iba a decir.'];
        player.setState('skill', 1.2, 'phone');
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), lines[Math.floor(Math.random() * lines.length)], { small: true });
      } else if (this.idleTimer > 6 && player.character.idleGag === 'memer') {
        this.idleTimer = -5;
        const lines = ['Ya hice un meme de esto.', '¿Saben qué no es canon? Dragon Ball GT.', 'Tengo más de 40 y sigo salvando Hyrule.', 'Minivan, deja el celular.', 'Me duele la espalda, pero le sigo.', 'Este meme va directo al grupo.'];
        player.setState('skill', 1.2, 'phone');
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), lines[Math.floor(Math.random() * lines.length)], { small: true });
      } else if (this.idleTimer > 6 && player.character.idleGag === 'slacker') {
        this.idleTimer = -5;
        const lines = ['Me escondo aquí y nadie se entera.', 'En mis tiempos los bugs eran más chiquitos.', 'Ya casi evoluciono, como Pokémon.', 'Gerry, ¿me guardaste taco?', 'Tata, si pregunta Roberto, estoy en junta.', 'Ahorita no, estoy capturando un Pokémon raro.'];
        player.setState('skill', 1.2, 'phone');
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), lines[Math.floor(Math.random() * lines.length)], { small: true });
      } else if (this.idleTimer > 6 && player.character.idleGag === 'fan') {
        this.idleTimer = -5;
        const lines = ['Este nivel está más largo que la versión extendida de El Señor de los Anillos.', 'Voy a ser el rey de los deploys, como Luffy.', 'Minivan... digo, ¿alguien ha visto a Minivan?', 'Ya llevo mil capítulos de One Piece y sigo.', 'Roberto no entendería One Piece.', 'Fermin, eso te lo enseñé yo.'];
        player.setState('victory', 1.1);
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), lines[Math.floor(Math.random() * lines.length)], { small: true });
      } else if (this.idleTimer > 7.5 && player.character.idleGag === 'sing') {
        this.idleTimer = -5;
        const lines = ['♪ En mi local sí jalaba ♪', '♪ Deploy en viernes, llanto en lunes ♪', '¿Windows? No, gracias. Yo uso Linux.', 'Me voy a tatuar este nivel.', 'Topo, ni lo intentes.'];
        player.setState('victory', 1.2);
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), lines[Math.floor(Math.random() * lines.length)], { small: true });
        engine.audio.play('holdMusic');
      } else if (this.idleTimer > 6 && player.character.idleGag === 'ignored') {
        this.idleTimer = -5;
        const lines = ['¿Alguien quiere ir por tacos? ...¿Nadie?', 'Creo que ni el juego me quiere.', 'Joseluiki, ¿me guardas lugar?', '¿Por qué nadie contesta mis mensajes?', '(silencio incómodo)', 'Hasta los enemigos me ignoran.'];
        player.setState('stunned', 0.7);
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), lines[Math.floor(Math.random() * lines.length)], { small: true });
        engine.audio.play('crickets');
      } else if (this.idleTimer > 6 && player.character.idleGag === 'chatty') {
        this.idleTimer = -5;
        const lines = ['Ay, Fermin, no sabes lo que me pasó...', '¿Ya vieron mi armadura? Dorada, obvio.', 'Roberto, ¿cómo amaneciste? ...Bueno, bye.', 'Todos me caen bien. Bueno, casi todos.', 'Abraham, Fermin, ya no se peleen.'];
        player.setState('victory', 1.1);
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), lines[Math.floor(Math.random() * lines.length)], { small: true });
      } else if (this.idleTimer > 6 && player.character.idleGag === 'nervous') {
        this.idleTimer = -5;
        this.nervousGag(player);
      } else if (this.idleTimer > 6 && player.character.idleGag === 'perfume') {
        this.idleTimer = -5;
        this.perfumeGag(player);
      }
    } else {
      this.idleTimer = 0;
    }

    if (!this.lowHealthWarned && player.health < player.maxHealth * 0.25) {
      this.lowHealthWarned = true;
      engine.bark('lowHealth', player);
    }
    if (player.health > player.maxHealth * 0.4) {
      this.lowHealthWarned = false;
    }

    engine.combat.updatePhysics(player, delta);
    player.anim.moveRatio = Math.min(1, Math.hypot(player.velocity.x, player.velocity.z) / Math.max(1, player.speed));
    player.anim.runPhase += Math.hypot(player.velocity.x, player.velocity.z) * delta * 1.5 / Math.max(0.5, player.currentScale);
    player.anim.combo = this.comboIndex;
    player.counterReady = Math.max(0, (player.counterReady || 0) - delta);
    player.updateVisual(delta);
    if (this.trail) {
      this.trail.update(player, delta);
    }
    engine.scene.followShadow(player.position);
  }

  updateGroundState (player, delta, worldX, worldZ, moveMagnitude, speed) {
    const input = this.engine.input;
    const free = player.state === 'idle' || player.state === 'run' || player.state === 'block';
    const wantsBlock = input.isHeld('block') && player.grounded;
    if (free && wantsBlock) {
      if (player.state !== 'block') {
        player.setState('block');
        this.engine.levels.tutorialAction('block');
      }
      player.blocking = true;
    } else {
      player.blocking = false;
      if (player.state === 'block') {
        player.setState('idle');
      }
    }
    let control = 0;
    if (player.state === 'idle' || player.state === 'run') {
      control = 1;
    } else if (player.state === 'block') {
      control = 0.25;
    } else if (player.state === 'spin') {
      control = 0.65;
    } else if (player.state === 'attack' || player.state === 'skill') {
      control = 0.12;
    }
    const targetX = worldX * moveMagnitude * speed * control;
    const targetZ = worldZ * moveMagnitude * speed * control;
    const response = player.grounded ? 14 : 5;
    player.velocity.x += (targetX - player.velocity.x) * Math.min(1, delta * response);
    player.velocity.z += (targetZ - player.velocity.z) * Math.min(1, delta * response);
    if (moveMagnitude > 0.05 && control >= 0.25 && player.state !== 'block') {
      player.yaw = angleLerp(player.yaw, Math.atan2(worldX, worldZ), Math.min(1, delta * 14));
    }
  }

  canAct (player, action) {
    if (player.state === 'hit' || player.state === 'stunned' || player.state === 'dead' || player.state === 'ult' || player.state === 'climb' || player.state === 'scared') {
      return false;
    }
    if (player.dodge || player.dashInfo) {
      return false;
    }
    if (player.leaping) {
      return false;
    }
    if (action === 'light' && player.state === 'attack') {
      return player.stateProgress() > 0.55;
    }
    if (action === 'dodge' && (player.state === 'attack' || player.state === 'heavy')) {
      return player.stateProgress() > 0.35;
    }
    if (action === 'jump') {
      return player.state === 'idle' || player.state === 'run' || player.state === 'block' || (player.state === 'dodge' && !player.dodge);
    }
    return player.state === 'idle' || player.state === 'run' || player.state === 'block' || player.state === 'spin';
  }

  performAction (player, action, worldX, worldZ, moveMagnitude) {
    switch (action) {
      case 'jump':
        this.jump(player);
        break;
      case 'dodge':
        this.dodge(player, worldX, worldZ, moveMagnitude);
        break;
      case 'light':
        this.lightAttack(player);
        break;
      case 'heavy':
        this.heavyAttack(player);
        break;
      case 'skill1':
        this.useSkill(player, 0);
        break;
      case 'skill2':
        this.useSkill(player, 1);
        break;
      case 'ultimate':
        this.useUltimate(player);
        break;
      default:
        break;
    }
  }

  jump (player) {
    const engine = this.engine;
    if (player.grounded) {
      player.verticalVelocity = JUMP_VELOCITY;
      player.grounded = false;
      player.doubleJumpUsed = false;
      player.blocking = false;
      if (player.state === 'block') {
        player.setState('idle');
      }
      engine.audio.play('jump');
      engine.levels.tutorialAction('jump');
    } else if (player.character.stats.doubleJump && !player.doubleJumpUsed) {
      player.doubleJumpUsed = true;
      player.verticalVelocity = JUMP_VELOCITY * 0.9;
      player.setState('dodge', 0.4);
      engine.audio.play('jump');
      engine.effects.burst(player.position, { count: 6, color: 0xffffff, speed: 4, life: 0.3, size: 0.6 });
    }
  }

  dodge (player, worldX, worldZ, moveMagnitude) {
    if (player.cooldowns.dodge > 0) {
      return;
    }
    const engine = this.engine;
    const direction = new THREE.Vector3();
    if (moveMagnitude > 0.1) {
      direction.set(worldX, 0, worldZ);
    } else {
      player.forward(direction);
    }
    player.yaw = Math.atan2(direction.x, direction.z);
    player.dodge = { direction, time: 0.34 };
    player.blocking = false;
    player.setState('dodge', 0.34);
    player.invulnerable = Math.max(player.invulnerable, 0.36);
    player.cooldowns.dodge = 0.55;
    engine.audio.play('dodge');
    engine.effects.burst(player.position, { count: 6, color: 0xd8c8a8, speed: 3, life: 0.4, size: 0.7, upward: 0.3 });
    engine.levels.tutorialAction('dodge');
  }

  autoAim (player, range) {
    if (!this.engine.save.settings.aimAssist) {
      return null;
    }
    const target = this.engine.combat.findNearestOpponent(player, range);
    if (target) {
      player.faceTowards(target.position);
    }
    return target;
  }

  lightAttack (player) {
    const engine = this.engine;
    const character = player.character;
    const profile = character.light;
    const now = engine.time;
    if (now - this.lastAttackTime < profile.duration + 0.45) {
      this.comboIndex = (this.comboIndex + 1) % profile.hits;
    } else {
      this.comboIndex = 0;
    }
    this.lastAttackTime = now;
    const isFinisher = this.comboIndex === profile.hits - 1;
    const giant = player.hasBuff('giant');
    this.autoAim(player, profile.range + 3);
    player.blocking = false;
    player.setState('attack', profile.duration * (giant ? 1.25 : 1), profile.pose);
    player.anim.combo = this.comboIndex;
    player.knockback.addScaledVector(player.forward(tempVector), isFinisher ? 4.5 : 2.5);
    this.attackToken += 1;
    const token = this.attackToken;
    engine.audio.play('swing');
    engine.levels.tutorialAction('light');
    engine.combat.schedule(profile.duration * 0.4, () => {
      if (player.state !== 'attack' || this.attackToken !== token || !player.alive) {
        return;
      }
      if (giant) {
        this.giantStomp(player);
        return;
      }
      engine.combat.meleeHit(player, profile, { multiplier: isFinisher ? 1.6 : 1, launch: isFinisher ? 5 : 0, heavy: isFinisher });
    });
  }

  heavyAttack (player) {
    const engine = this.engine;
    const profile = player.character.heavy;
    const giant = player.hasBuff('giant');
    this.autoAim(player, profile.range + 3);
    player.blocking = false;
    player.setState('heavy', profile.duration * (giant ? 1.2 : 1), profile.pose);
    this.attackToken += 1;
    const token = this.attackToken;
    const windup = profile.windup || 0.2;
    engine.audio.play('swingHeavy');
    engine.levels.tutorialAction('heavy');
    engine.combat.schedule(windup * 0.8, () => {
      if (player.state === 'heavy' && this.attackToken === token && profile.lunge) {
        player.knockback.addScaledVector(player.forward(tempVector), profile.lunge * 2);
      }
    });
    const strike = () => {
      if (player.state !== 'heavy' || this.attackToken !== token || !player.alive) {
        return;
      }
      if (giant) {
        this.giantStomp(player);
        return;
      }
      if (profile.pose === 'slam') {
        const radius = profile.range;
        engine.combat.areaDamage(player.position, radius, profile.damage * player.strength, 'player', { source: player, knockback: profile.knockback, launch: 7, words: profile.words, wordChance: 1, sound: 'hitHeavy', heavy: true });
        engine.effects.ring(player.position, { color: 0xffd21f, to: radius * 1.2, duration: 0.4 });
        engine.effects.burst(player.position, { count: 18, color: [0xd8c8a8, 0xffd21f], speed: 9, life: 0.5, size: 1.1, upward: 1 });
        engine.camera.shake(0.45);
        engine.hitStop(0.08);
        engine.audio.play('explosion');
      } else if (profile.pose === 'blast') {
        engine.effects.burst(tempVector.copy(player.position).addScaledVector(player.forward(new THREE.Vector3()), 1.4).setY(player.position.y + 1.3), { count: 16, color: [0x5ee7ff, 0xffffff], speed: 10, life: 0.35, size: 0.9, direction: player.forward(new THREE.Vector3()) });
        engine.combat.meleeHit(player, profile, { heavy: true, launch: 4 });
      } else {
        engine.combat.meleeHit(player, profile, { heavy: true, launch: profile.pose === 'uppercut' ? 11 : 6 });
      }
    };
    engine.combat.schedule(windup + 0.08, strike);
    if (profile.pose === 'spin') {
      engine.combat.schedule(windup + 0.32, strike);
    }
  }

  giantStomp (player) {
    const engine = this.engine;
    const damage = (player.character.ultimate.damage || 40) * player.strength;
    engine.combat.areaDamage(player.position, 5.5, damage, 'player', { source: player, knockback: 12, launch: 9, words: ['¡CRASH!', '¡PISOTÓN!'], wordChance: 1, sound: 'hitHeavy', heavy: true });
    engine.effects.ring(player.position, { color: 0xff4040, to: 7, duration: 0.45 });
    engine.effects.burst(player.position, { count: 22, color: [0xd8c8a8, 0xff4040], speed: 11, life: 0.6, size: 1.4, upward: 1 });
    engine.camera.shake(0.6);
    engine.audio.play('explosion');
  }

  nervousGag (player) {
    const engine = this.engine;
    const lines = ['¿Ya se fue Roberto?', 'Estoy trabajando, lo juro.', 'Que no me vea, que no me vea...', 'Ahorita lo hago.', 'Ya mero... mañana.', 'Le vale.', 'Joseluiki, ¿verdad que yo soy tu favorito?', 'Abraham no hizo nada. Bueno, yo tampoco.', '¿Para qué trabajo si tengo dinero?', 'Le pago a alguien para que lo haga.'];
    player.setState('stunned', 0.7);
    engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), lines[Math.floor(Math.random() * lines.length)], { small: true });
  }

  perfumeGag (player) {
    const engine = this.engine;
    player.setState('skill', 0.9, 'raise');
    const lines = ['¡PSST PSST!', '¿Hueles eso? Es disciplina.', '¿Roberto, me esperas?', 'Yo no levanto pesas, levanto sospechas.', '¿Dijeron duro? Perdón, sigan.', 'Mi historial es más peligroso que Roberto.', 'Esa mancuerna no es lo único pesado aquí.', '¿Alguien dijo por detrás? Ah, el ataque sorpresa.'];
    const line = lines[Math.floor(Math.random() * lines.length)];
    engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), line, { small: true });
    engine.effects.burst(player.position.clone().setY(player.position.y + 1.6), { count: 18, color: [0xff7ad9, 0xffffff], speed: 3, life: 1.2, size: 1.1, gravity: -1.5 });
    engine.audio.play('poof');
  }

  snakeGag (player) {
    const engine = this.engine;
    player.model.snakeTarget = 1;
    engine.audio.play('hiss');
    engine.combat.schedule(0.35, () => {
      if (!player.alive || player.state !== 'idle') {
        player.model.snakeTarget = 0;
        return;
      }
      player.setState('scared', 0.8);
      const gags = ['¡AAAH! ¡SE SALIÓ OTRA VEZ!', '¡QUIETA, QUE HAY GENTE!', 'NO ES BOTA, ES ESTUCHE', '¡NO TE SIENTES!'];
      engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + 2.6), gags[Math.floor(Math.random() * gags.length)], { big: true });
      engine.audio.play('scream');
    });
    engine.combat.schedule(1.2, () => {
      player.model.snakeTarget = 0;
    });
  }

  updateScale (player, delta) {
    let factor = 1;
    if (player.hasBuff('shrink')) {
      factor *= 0.5;
    }
    if (player.hasBuff('giant')) {
      factor *= 4;
    }
    if (player.hasBuff('pump')) {
      factor *= 1.18;
    }
    const current = player.currentScale;
    const next = current + (factor - current) * Math.min(1, delta * 6);
    player.currentScale = next;
    player.root.scale.setScalar(player.model.baseScale * next);
    player.radius = player.baseRadius * Math.max(0.6, next);
    player.height = player.baseHeight * next;
    player.attackScale = next > 1.2 ? next * 0.8 : 1;
    player.superArmorGiant = next > 1.5;
  }

  updateBubble (player) {
    const bubble = this.bubble;
    if (!bubble) {
      return;
    }
    const shield = player.hasBuff('shield');
    const armor = player.hasBuff('armor');
    bubble.visible = shield || armor;
    if (bubble.visible) {
      bubble.material = glowMaterial(shield ? 0x5dff7a : 0x5aa0ff, 0.22, true);
      bubble.position.set(player.position.x, player.position.y + player.height * 0.5, player.position.z);
      bubble.scale.setScalar(player.height * 0.62 + Math.sin(this.engine.time * 10) * 0.05);
    }
  }

  handleLanding (impactSpeed) {
    const engine = this.engine;
    const player = this.fighter;
    if (!player) {
      return;
    }
    player.model.jetOn = false;
    if (player.pendingSlam) {
      const slam = player.pendingSlam;
      player.pendingSlam = null;
      player.leaping = false;
      engine.combat.areaDamage(player.position, slam.radius, slam.damage, 'player', { source: player, knockback: slam.big ? 16 : 10, launch: slam.big ? 12 : 8, words: slam.words || ['¡PUM!', '¡CRASH!'], wordChance: 1, sound: 'hitHeavy', heavy: true });
      engine.effects.ring(player.position, { color: slam.color || 0xffd21f, to: slam.radius * 1.3, duration: slam.big ? 0.7 : 0.4 });
      if (slam.big) {
        engine.effects.ring(player.position, { color: 0xffffff, to: slam.radius * 0.7, duration: 0.5 });
        engine.ui.flash();
      }
      engine.effects.burst(player.position, { count: slam.big ? 40 : 18, color: [0xd8c8a8, slam.color || 0xffd21f, 0xffffff], speed: slam.big ? 15 : 10, life: 0.7, size: 1.3, upward: 1 });
      engine.camera.shake(slam.big ? 1 : 0.5);
      engine.hitStop(slam.big ? 0.15 : 0.07);
      engine.audio.play('explosion');
      player.setState('idle');
    } else if (impactSpeed < -14) {
      engine.effects.burst(player.position, { count: 5, color: 0xd8c8a8, speed: 3, life: 0.3, size: 0.6, upward: 0.2 });
    }
    if (player.state === 'dodge' && !player.dodge) {
      player.setState('idle');
    }
  }

  launchLeap (player, options) {
    const engine = this.engine;
    const target = this.autoAim(player, options.distance + 4);
    const direction = player.forward(new THREE.Vector3());
    let distance = options.distance;
    if (target) {
      distance = Math.min(options.distance, player.distanceTo(target));
    }
    const airtime = (2 * options.height) / GRAVITY;
    player.verticalVelocity = options.height;
    player.grounded = false;
    player.velocity.set(direction.x * distance / airtime, 0, direction.z * distance / airtime);
    player.leaping = true;
    player.pendingSlam = { damage: options.damage, radius: options.radius, color: options.color, big: Boolean(options.big), words: options.words };
    player.model.jetOn = Boolean(options.jet);
    player.setState(options.jet ? 'fly' : options.anim || 'dodge', airtime + 0.6);
    engine.audio.play(options.jet ? 'jet' : 'jump');
  }

  useSkill (player, index) {
    const engine = this.engine;
    const skill = player.character.skills[index];
    const key = index === 0 ? 'skill1' : 'skill2';
    if (!skill) {
      return false;
    }
    const head = tempVector.copy(player.position).setY(player.position.y + player.height + 0.4);
    if (player.cooldowns[key] > 0) {
      engine.audio.play('denied');
      return false;
    }
    if (player.energy < skill.cost) {
      engine.ui.popupWord(head, 'SIN ENERGÍA', { small: true, blue: true });
      engine.audio.play('denied');
      return false;
    }
    if ((skill.type === 'teleportStrike' || skill.type === 'climb') && !engine.combat.findNearestOpponent(player, skill.range)) {
      engine.ui.popupWord(head, '¿A QUIÉN?', { small: true });
      engine.audio.play('denied');
      return false;
    }
    player.energy -= skill.cost;
    player.cooldowns[key] = skill.cooldown;
    player.blocking = false;
    engine.levels.tutorialAction('skill');
    engine.ui.skillUsed(index);
    this.executeSkill(player, skill);
    return true;
  }

  executeSkill (player, skill) {
    const engine = this.engine;
    const combat = engine.combat;
    const strength = player.strength;
    switch (skill.type) {
      case 'projectile': {
        this.autoAim(player, skill.range);
        player.setState('skill', 0.38, skill.projectile === 'trident' ? 'throw' : 'cast');
        engine.audio.play(skill.projectile === 'beam' ? 'zap' : 'throw');
        combat.schedule(0.14, () => {
          if (!player.alive) {
            return;
          }
          const trident = player.model.extras.trident;
          for (let shot = 0; shot < skill.count; shot += 1) {
            const angle = player.yaw + (shot - (skill.count - 1) / 2) * skill.spread;
            const direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
            const origin = player.position.clone().addScaledVector(direction, 0.9);
            origin.y += player.height * 0.55;
            combat.spawnProjectile({
              kind: skill.projectile,
              color: skill.color,
              position: origin,
              direction,
              speed: skill.speed,
              damage: skill.damage * strength,
              team: 'player',
              owner: player,
              pierce: skill.pierce,
              knockback: skill.knockback,
              life: skill.range / skill.speed,
              radius: skill.projectile === 'trident' ? 0.9 : 0.6,
              onExpire: skill.projectile === 'trident' && trident
                ? () => {
                    trident.visible = true;
                  }
                : null
            });
          }
          if (skill.projectile === 'trident' && trident) {
            trident.visible = false;
          }
        });
        break;
      }
      case 'wave': {
        player.setState('skill', 0.55, 'raise');
        engine.audio.play('water');
        combat.schedule(0.2, () => {
          combat.areaDamage(player.position, skill.radius, skill.damage * strength, 'player', { source: player, knockback: skill.knockback, launch: 7, words: ['¡SPLASH!', '¡GLUB!'], wordChance: 1 });
          engine.effects.ring(player.position, { color: skill.color, to: skill.radius, duration: 0.45 });
          engine.effects.ring(player.position, { color: 0xffffff, to: skill.radius * 0.7, duration: 0.35 });
          engine.effects.burst(player.position, { count: 26, color: [skill.color, 0xffffff, 0x9fe8ff], speed: 10, life: 0.6, size: 1, upward: 1 });
          engine.camera.shake(0.3);
        });
        break;
      }
      case 'leap': {
        this.launchLeap(player, { distance: skill.distance, height: skill.height, damage: skill.damage * strength, radius: skill.radius, color: skill.color, jet: skill.jet });
        break;
      }
      case 'teleportStrike': {
        const target = combat.findNearestOpponent(player, skill.range);
        engine.effects.burst(player.position.clone().setY(player.position.y + 1), { count: 14, color: [0x444455, 0x888899], speed: 4, life: 0.5, size: 1.2 });
        const behind = target.forward(new THREE.Vector3()).multiplyScalar(-(target.radius + 0.9));
        player.position.set(target.position.x + behind.x, Math.max(player.position.y, target.position.y), target.position.z + behind.z);
        player.faceTowards(target.position);
        player.setState('attack', 0.3, 'kick');
        player.invulnerable = Math.max(player.invulnerable, 0.4);
        engine.audio.play('poof');
        engine.ui.popupWord(tempVector.copy(target.position).setY(target.position.y + target.height + 0.5), player.character.id === 'rojo' ? '¡SORPRESA! ...NADIE SE ALEGRÓ' : '¡SORPRESA!', { big: true });
        combat.schedule(0.1, () => {
          combat.dealDamage(target, skill.damage * strength, player, { crit: true, critMultiplier: 2, knockback: 9, launch: 6, heavy: true, sound: 'hitHeavy', stun: 0.8 });
          engine.hitStop(0.08);
        });
        break;
      }
      case 'dash': {
        this.autoAim(player, skill.distance + 2);
        player.dashInfo = { direction: player.forward(new THREE.Vector3()), speed: skill.distance / skill.duration, damage: skill.damage * strength, knockback: skill.knockback, hitIds: new Set() };
        player.setState('dash', skill.duration);
        player.invulnerable = Math.max(player.invulnerable, skill.duration);
        engine.audio.play('dash');
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.4), player.character.id === 'tanque' ? '¡BEEP BEEP! ¡AHÍ VA LA MINIVAN!' : '¡EMBESTIDA!', { big: true });
        break;
      }
      case 'buff': {
        player.buffs[skill.kind] = skill.duration;
        player.setState('skill', 0.4, 'raise');
        const labels = { shield: '¡ESCUDO!', armor: '¡MURALLA!', stealth: '¡SIGILO!', shrink: '¡MINI MODO!', pump: '¡PUMP! ¡DÍA DE PECHO!' };
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), labels[skill.kind] || '¡PODER!', { big: true, blue: skill.kind !== 'armor' });
        engine.audio.play(skill.kind === 'stealth' ? 'poof' : 'powerUp');
        engine.effects.ring(player.position, { color: skill.kind === 'stealth' ? 0x555566 : 0x5dff7a, to: 3, duration: 0.4 });
        if (skill.kind === 'stealth') {
          engine.effects.burst(player.position.clone().setY(player.position.y + 1), { count: 16, color: [0x333344, 0x777788], speed: 4, life: 0.6, size: 1.3 });
        }
        break;
      }
      case 'snake': {
        this.autoAim(player, skill.radius + 2);
        player.setState('skill', 0.65, 'stomp');
        player.model.snakeTarget = 1.6;
        engine.audio.play('hiss');
        combat.schedule(0.2, () => {
          const profile = { damage: skill.damage, range: skill.radius, arc: skill.arc, knockback: 7, words: ['¡SSSS!', '¡ÑAM!', '¡QUÉ TAMAÑO!', '¡NO ES UNA SERPIENTE CUALQUIERA!'], sound: 'bite' };
          combat.meleeHit(player, profile, { heavy: true, launch: 5 });
        });
        combat.schedule(0.9, () => {
          player.model.snakeTarget = 0;
          if (player.alive && Math.random() < 0.45 && player.state === 'idle') {
            player.setState('scared', 0.7);
            const gags = ['¡AAAH! ¡SE SALIÓ OTRA VEZ!', '¡NECESITO UNA BOTA MÁS GRANDE!', 'NO ES BOTA, ES ESTUCHE', '¡NO TE SIENTES!'];
            engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + 2.6), gags[Math.floor(Math.random() * gags.length)], { big: true });
            engine.audio.play('scream');
          }
        });
        break;
      }
      case 'lasso': {
        this.autoAim(player, skill.range);
        player.setState('skill', 0.5, 'lasso');
        engine.audio.play('whip');
        combat.schedule(0.18, () => {
          const forward = player.forward(new THREE.Vector3());
          for (const target of combat.enemies) {
            if (!target.alive) {
              continue;
            }
            const deltaX = target.position.x - player.position.x;
            const deltaZ = target.position.z - player.position.z;
            const along = deltaX * forward.x + deltaZ * forward.z;
            const across = Math.abs(deltaX * forward.z - deltaZ * forward.x);
            if (along > 0 && along < skill.range && across < 1.6 + target.radius) {
              combat.dealDamage(target, skill.damage * strength, player, { knockback: 0, words: ['¡JALÓN!'], wordChance: 1, sound: 'whip', stun: 1 });
              const pullStrength = Math.max(0, along - 1.6) * (target.isBoss ? 0.4 : 3.2);
              target.knockback.set(-forward.x * pullStrength, 0, -forward.z * pullStrength);
            }
          }
        });
        break;
      }
      case 'climb': {
        const target = combat.findNearestOpponent(player, skill.range);
        player.climbTarget = target;
        player.climbHits = skill.hits;
        player.climbTick = 0.15;
        player.climbInterval = skill.duration / skill.hits;
        player.climbDamage = skill.damage * strength;
        player.setState('climb', skill.duration);
        player.invulnerable = Math.max(player.invulnerable, skill.duration + 0.2);
        engine.audio.play('jump');
        engine.ui.popupWord(tempVector.copy(target.position).setY(target.position.y + target.height + 0.5), '¡TREPANDO!', { big: true });
        break;
      }
      case 'airstrike': {
        player.setState('skill', 0.9, 'phone');
        engine.audio.play('ring');
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.5), '¿BUENO? ¡APOYO AÉREO!', { blue: true });
        const targets = combat.sortedOpponents(player, 22).slice(0, skill.count);
        const points = targets.map((target) => target.position.clone());
        while (points.length < skill.count) {
          const angle = player.yaw + (Math.random() - 0.5) * 1.6;
          const distance = 3 + Math.random() * 6;
          points.push(new THREE.Vector3(player.position.x + Math.sin(angle) * distance, player.position.y, player.position.z + Math.cos(angle) * distance));
        }
        points.forEach((point, order) => {
          combat.telegraphStrike(point, { delay: skill.delay + order * 0.15, radius: skill.radius, damage: skill.damage * strength, team: 'player', source: player, kind: 'explosion', color: 0xff8a1f });
        });
        break;
      }
      case 'taunt': {
        player.setState('skill', 1.0, skill.pose || 'taunt');
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.6), skill.popup || '¡SOY GRABRIEL!', { big: true });
        engine.speak(skill.voice || '¡Soy Grabriel!', player.character.voicePitch);
        engine.audio.play(skill.cloud ? 'poof' : 'taunt');
        engine.effects.ring(player.position, { color: skill.cloud || 0xffd21f, to: skill.radius, duration: 0.5 });
        if (skill.cloud) {
          engine.effects.burst(player.position.clone().setY(player.position.y + 1.2), { count: 40, color: [skill.cloud, 0xffffff, 0xffb3ec], speed: 7, life: 1.2, size: 1.6, gravity: -1, upward: 0.4 });
        }
        for (const target of combat.enemies) {
          if (target.alive && player.distanceTo(target) < skill.radius && !target.isBoss) {
            target.stun = skill.duration;
            target.setState('stunned', skill.duration);
            if (skill.damage) {
              combat.dealDamage(target, skill.damage * strength, player, { knockback: 1, stun: skill.duration, words: ['¡QUÉ RICO HUELE!', '¡COF COF!'], wordChance: 0.5 });
            }
            engine.ui.popupWord(tempVector.copy(target.position).setY(target.position.y + target.height + 0.3), skill.cloud ? '♥' : '¿?', { small: true });
          } else if (target.alive && target.isBoss && player.distanceTo(target) < skill.radius) {
            target.attackTimer = (target.attackTimer || 0) + 1.5;
          }
        }
        break;
      }
      default:
        break;
    }
  }

  updateClimb (player, delta) {
    const engine = this.engine;
    const target = player.climbTarget;
    if (!target || !target.alive || player.state !== 'climb' || player.climbHits <= 0) {
      player.climbTarget = null;
      player.verticalVelocity = 9;
      player.grounded = false;
      player.setState('dodge', 0.4);
      player.knockback.set(Math.sin(player.yaw) * -6, 0, Math.cos(player.yaw) * -6);
      return;
    }
    player.position.set(target.position.x - Math.sin(target.yaw) * target.radius * 0.4, target.position.y + target.height * 0.8, target.position.z - Math.cos(target.yaw) * target.radius * 0.4);
    player.yaw = target.yaw;
    player.velocity.set(0, 0, 0);
    player.verticalVelocity = 0;
    player.groundHeight = target.position.y;
    player.climbTick -= delta;
    if (player.climbTick <= 0) {
      player.climbTick = player.climbInterval || 0.3;
      player.climbHits -= 1;
      engine.combat.dealDamage(target, player.climbDamage, player, { knockback: 0, crit: Math.random() < 0.3, words: ['¡PIC!', '¡TIC!', '¡PAM!'], wordChance: 0.5, sound: 'hitLight' });
    }
  }

  useUltimate (player) {
    const engine = this.engine;
    if (player.energy < player.maxEnergy) {
      engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.4), 'ENERGÍA INCOMPLETA', { small: true, blue: true });
      engine.audio.play('denied');
      return;
    }
    const ultimate = player.character.ultimate;
    const combat = engine.combat;
    const strength = player.strength;
    const damage = ultimate.damage * strength;
    player.energy = 0;
    player.blocking = false;
    engine.levels.tutorialAction('ultimate');
    engine.ui.ultimateBanner(ultimate.name, player.character);
    engine.speak(ultimate.shout, player.character.voicePitch);
    engine.audio.play('ultimate');
    engine.camera.cinematic(player, 1.3);
    engine.slowMotion(0.4, 0.55);
    engine.ui.speedLines(1.6);

    switch (ultimate.type) {
      case 'tsunami': {
        player.setState('ult', 1.9, 'raise');
        player.invulnerable = 2.2;
        [0.55, 1.0, 1.45].forEach((delay, waveIndex) => {
          combat.schedule(delay, () => {
            const radius = 6 + waveIndex * 4;
            combat.areaDamage(player.position, radius, damage, 'player', { source: player, knockback: 14, launch: 9, words: ['¡SPLASH!', '¡TSUNAMI!'], wordChance: 1, heavy: true, energyGain: 0 });
            engine.effects.ring(player.position, { color: ultimate.color, to: radius, duration: 0.5 });
            engine.effects.ring(player.position, { color: 0xffffff, to: radius * 0.8, duration: 0.4 });
            engine.effects.burst(player.position, { count: 34, color: [ultimate.color, 0xffffff, 0x9fe8ff], speed: 14, life: 0.8, size: 1.4, upward: 1.3 });
            engine.camera.shake(0.5);
            engine.audio.play('water');
          });
        });
        break;
      }
      case 'chain': {
        const targets = combat.sortedOpponents(player, 30).slice(0, ultimate.hits);
        const duration = 0.45 + targets.length * 0.17 + 0.4;
        player.setState('ult', duration, 'raise');
        player.invulnerable = duration + 0.3;
        targets.forEach((target, order) => {
          combat.schedule(0.4 + order * 0.17, () => {
            if (!target.alive) {
              return;
            }
            const angle = Math.random() * Math.PI * 2;
            player.position.set(target.position.x + Math.sin(angle) * (target.radius + 0.8), Math.max(player.position.y, target.position.y), target.position.z + Math.cos(angle) * (target.radius + 0.8));
            player.faceTowards(target.position);
            player.anim.pose = order % 2 === 0 ? 'kick' : 'punch';
            engine.effects.burst(player.position.clone().setY(player.position.y + 1), { count: 6, color: [ultimate.color, 0xffffff], speed: 5, life: 0.3, size: 0.8 });
            combat.dealDamage(target, damage, player, { crit: true, critMultiplier: 1.4, knockback: 6, launch: 6, words: ['¡ZAS!', '¡PAF!', '¡PUM!'], wordChance: 1, heavy: true, energyGain: 0, ignoreInvulnerable: true });
            engine.audio.play('poof');
          });
        });
        combat.schedule(0.45 + targets.length * 0.17, () => {
          combat.areaDamage(player.position, 5, damage * 0.8, 'player', { source: player, knockback: 12, launch: 8, words: ['¡BOOM!'], wordChance: 1, heavy: true, energyGain: 0 });
          engine.effects.explosion(player.position.clone().setY(player.position.y + 0.5), { color: ultimate.color, radius: 6, groundY: player.position.y });
          engine.ui.flash();
          engine.audio.play('explosion');
        });
        break;
      }
      case 'snakeKing': {
        player.setState('ult', 2.8, 'raise');
        player.invulnerable = 3;
        player.model.snakeTarget = 4.2;
        engine.audio.play('hiss');
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + 4), '¡TAMAÑO REAL!', { big: true });
        for (const target of combat.sortedOpponents(player, 14).slice(0, 3)) {
          engine.ui.popupWord(target.position.clone().setY(target.position.y + target.height + 0.4), '¡¿ESO ES REAL?!', { small: true });
        }
        for (let tick = 0; tick < 8; tick += 1) {
          combat.schedule(0.5 + tick * 0.28, () => {
            combat.areaDamage(player.position, 8.5, damage * 0.55, 'player', { source: player, knockback: 8, launch: 5, words: ['¡SSSSS!', '¡ÑAM!'], wordChance: 0.4, energyGain: 0 });
            engine.effects.ring(player.position, { color: ultimate.color, from: 2, to: 8.5, duration: 0.3 });
          });
        }
        combat.schedule(2.8, () => {
          player.model.snakeTarget = 0;
          engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + 3), '¡NO TE SIENTES!', { big: true });
        });
        break;
      }
      case 'forestFury': {
        player.setState('spin', 2.3);
        player.invulnerable = 2.5;
        for (let tick = 0; tick < 9; tick += 1) {
          combat.schedule(0.2 + tick * 0.23, () => {
            combat.areaDamage(player.position, 4.4, damage * 0.32, 'player', { source: player, knockback: 6, words: ['¡SHING!'], wordChance: 0.3, energyGain: 0 });
            engine.effects.ring(player.position, { color: ultimate.color, from: 1, to: 4.4, duration: 0.25, y: player.position.y + 1 });
          });
        }
        [0.7, 1.5].forEach((delay) => {
          combat.schedule(delay, () => {
            for (const target of combat.sortedOpponents(player, 22).slice(0, 6)) {
              engine.effects.column(target.position, { color: ultimate.color, radius: 1.6, height: 14, duration: 0.7 });
              combat.areaDamage(target.position, 2.4, damage, 'player', { source: player, knockback: 6, launch: 10, words: ['¡FURIA!'], wordChance: 0.6, heavy: true, energyGain: 0 });
            }
            engine.audio.play('magic');
          });
        });
        break;
      }
      case 'impact': {
        player.invulnerable = 2.4;
        this.launchLeap(player, { distance: 0.1, height: 21, damage, radius: 10, color: ultimate.color, big: true, words: ['¡IMPACTO!', '¡CT!'], anim: 'jump' });
        player.setState('ult', 2.4, 'raise');
        break;
      }
      case 'giant': {
        player.buffs.giant = ultimate.duration;
        player.invulnerable = 1;
        player.setState('skill', 0.8, 'raise');
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + 4), player.character.id === 'mini' ? '¡POR FIN SOY ALTO, NO MAMES!' : '¡MAXI MODO!', { big: true });
        engine.effects.burst(player.position, { count: 30, color: [ultimate.color, 0xffffff], speed: 10, life: 0.7, size: 1.3, upward: 1 });
        break;
      }
      case 'overload': {
        player.setState('ult', 2.8, 'cast');
        player.invulnerable = 3;
        player.model.jetOn = true;
        player.verticalVelocity = 6;
        player.gravityScale = 0.12;
        combat.beam = {
          owner: player,
          time: 0,
          tick: 0.4,
          duration: 2.5,
          turnSpeed: Math.PI * 0.95,
          damage: damage,
          onEnd: () => {
            player.gravityScale = 1;
            player.model.jetOn = false;
            for (const target of combat.sortedOpponents(player, 25).slice(0, 6)) {
              engine.effects.explosion(target.position.clone().setY(target.position.y + 1), { color: ultimate.color, radius: 3, groundY: target.position.y });
              combat.dealDamage(target, damage * 1.5, player, { knockback: 8, launch: 7, heavy: true, energyGain: 0 });
            }
            engine.audio.play('explosion');
            engine.ui.flash();
          }
        };
        engine.audio.play('zap');
        break;
      }
      case 'freeze': {
        player.setState('skill', 1.2, 'phone');
        player.invulnerable = 1.5;
        engine.audio.play('holdMusic');
        for (const target of combat.enemies) {
          if (target.alive) {
            target.frozen = ultimate.duration;
            target.stun = ultimate.duration;
            target.setState('stunned', ultimate.duration);
            target.velocity.set(0, 0, 0);
          }
        }
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + 3), 'EN ESPERA...', { big: true, blue: true });
        combat.schedule(ultimate.duration, () => {
          for (const target of combat.enemies) {
            if (target.alive) {
              target.frozen = 0;
              engine.effects.explosion(target.position.clone().setY(target.position.y + 1), { color: ultimate.color, radius: 2.5, groundY: target.position.y });
              combat.dealDamage(target, damage, player, { knockback: 8, launch: 8, heavy: true, energyGain: 0, words: ['¡CLIC!', '¡COLGÓ!'], wordChance: 1 });
            }
          }
          engine.audio.play('explosion');
        });
        break;
      }
      default:
        break;
    }
  }
}
