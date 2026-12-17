import * as THREE from 'three';
import { applyMaterialOverride, createBlobShadow } from './ModelKit.js';

let nextFighterId = 1;

/**
 * Entidad de combate compartida por el jugador, los enemigos y los jefes.
 */
export class Fighter {
  constructor (options) {
    this.id = nextFighterId;
    nextFighterId += 1;
    this.team = options.team;
    this.model = options.model;
    this.root = options.model.root;
    this.position = this.root.position;
    this.name = options.name || '';
    this.maxHealth = options.maxHealth;
    this.health = options.maxHealth;
    this.speed = options.speed || 5;
    this.strength = options.strength || 1;
    this.defense = options.defense || 1;
    this.radius = options.radius || 0.6;
    this.baseRadius = this.radius;
    this.height = options.height || 2.4;
    this.mass = options.mass || 1;
    this.flying = Boolean(options.flying);
    this.hover = options.hover || 0;
    this.superArmor = Boolean(options.superArmor);
    this.isBoss = Boolean(options.isBoss);
    this.velocity = new THREE.Vector3();
    this.knockback = new THREE.Vector3();
    this.verticalVelocity = 0;
    this.grounded = true;
    this.groundHeight = 0;
    this.yaw = 0;
    this.alive = true;
    this.state = 'idle';
    this.stateTime = 0;
    this.stateDuration = 0;
    this.invulnerable = 0;
    this.stun = 0;
    this.flash = 0;
    this.frozen = 0;
    this.blocking = false;
    this.buffs = {};
    this.removeTimer = -1;
    this.lastSafePosition = new THREE.Vector3();
    this.anim = {
      state: 'idle',
      progress: 0,
      pose: null,
      combo: 0,
      moveRatio: 0,
      runPhase: 0,
      clock: Math.random() * 10,
      verticalVelocity: 0
    };
    this.blob = createBlobShadow(this.radius * 1.15);
  }

  setState (state, duration = 0, pose = null) {
    this.state = state;
    this.stateTime = 0;
    this.stateDuration = duration;
    this.anim.pose = pose;
  }

  isBusy () {
    return this.state !== 'idle' && this.state !== 'run' && this.state !== 'jump' && this.state !== 'fall';
  }

  stateProgress () {
    if (this.stateDuration <= 0) {
      return 0;
    }
    return Math.min(1, this.stateTime / this.stateDuration);
  }

  faceTowards (point) {
    const deltaX = point.x - this.position.x;
    const deltaZ = point.z - this.position.z;
    if (Math.abs(deltaX) + Math.abs(deltaZ) > 0.0001) {
      this.yaw = Math.atan2(deltaX, deltaZ);
    }
  }

  forward (target = new THREE.Vector3()) {
    return target.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  distanceTo (other) {
    return Math.hypot(other.position.x - this.position.x, other.position.z - this.position.z);
  }

  hasBuff (name) {
    return (this.buffs[name] || 0) > 0;
  }

  updateTimers (delta) {
    this.stateTime += delta;
    this.invulnerable = Math.max(0, this.invulnerable - delta);
    this.stun = Math.max(0, this.stun - delta);
    this.flash = Math.max(0, this.flash - delta);
    this.frozen = Math.max(0, this.frozen - delta);
    for (const name in this.buffs) {
      if (this.buffs[name] > 0) {
        this.buffs[name] = Math.max(0, this.buffs[name] - delta);
      }
    }
  }

  updateVisual (delta) {
    let override = null;
    if (this.flash > 0) {
      override = 'flash';
    } else if (this.frozen > 0) {
      override = 'ice';
    } else if (this.hasBuff('stealth')) {
      override = 'stealth';
    }
    applyMaterialOverride(this.model, override);
    this.root.rotation.y = this.yaw;
    const anim = this.anim;
    anim.clock += delta;
    anim.verticalVelocity = this.verticalVelocity;
    anim.progress = this.stateProgress();
    if (this.frozen > 0) {
      return;
    }
    if (this.state === 'idle' || this.state === 'run') {
      anim.state = anim.moveRatio > 0.08 ? 'run' : 'idle';
      if (!this.grounded && !this.flying) {
        anim.state = 'jump';
      }
    } else {
      anim.state = this.state;
    }
    if (this.model.animate) {
      this.model.animate(anim, delta);
    }
    this.blob.position.set(this.position.x, this.groundHeight + 0.03, this.position.z);
    const heightAbove = Math.max(0, this.position.y - this.groundHeight);
    const scale = this.radius * 1.15 * Math.max(0.35, 1 - heightAbove * 0.12);
    this.blob.scale.setScalar(scale);
    this.blob.visible = this.groundHeight > -50;
  }
}
