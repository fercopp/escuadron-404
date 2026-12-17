import * as THREE from 'three';
import { CHARACTERS, getCharacter } from '../data/characters.js';
import {
  buildHumanoid,
  addPart,
  toonMaterial,
  glowMaterial,
  cylinderGeometry,
  coneGeometry,
  boxGeometry,
  sphereGeometry,
  cachedGeometry,
  segments,
  makeLabelTexture,
  areOutlinesEnabled
} from './ModelKit.js';
import { Fighter } from './Fighter.js';
import { attachGlbCharacter } from './GlbCharacters.js';

function buildTrident (rig) {
  const weapon = new THREE.Group();
  const gold = toonMaterial(0xf0c23a, { emissive: 0x6a4a00, emissiveIntensity: 0.35 });
  addPart(weapon, cylinderGeometry(0.035, 0.035, 2.5, 8), gold, { position: [0, 0.35, 0], outlineThickness: 0.015 });
  addPart(weapon, boxGeometry(0.5, 0.06, 0.06), gold, { position: [0, 1.55, 0], outlineThickness: 0.015 });
  for (const offset of [-0.22, 0, 0.22]) {
    addPart(weapon, coneGeometry(0.05, offset === 0 ? 0.55 : 0.42, 6), gold, { position: [offset, offset === 0 ? 1.85 : 1.78, 0], outlineThickness: 0.012 });
  }
  weapon.position.set(-0.07, 0, 0.03);
  rig.handR.add(weapon);
  rig.weapon = weapon;
  rig.weaponRest = 0;
  rig.weaponForward = Math.PI;
  rig.weaponRaised = Math.PI * 0.55;
  rig.extras.trident = weapon;
}

function buildSword (rig) {
  const weapon = new THREE.Group();
  const steel = toonMaterial(0xdfe6f2, { emissive: 0x30405a, emissiveIntensity: 0.3 });
  addPart(weapon, boxGeometry(0.08, 0.95, 0.025), steel, { position: [0, 0.62, 0], outlineThickness: 0.012 });
  addPart(weapon, coneGeometry(0.057, 0.14, 4), steel, { position: [0, 1.16, 0], rotation: [0, Math.PI / 4, 0], scale: [1, 1, 0.35], outline: false });
  addPart(weapon, boxGeometry(0.32, 0.06, 0.08), toonMaterial(0x3a63c8), { position: [0, 0.12, 0], outlineThickness: 0.012 });
  addPart(weapon, cylinderGeometry(0.035, 0.035, 0.2, 6), toonMaterial(0x5a3a22), { position: [0, 0, 0], outline: false });
  rig.handR.add(weapon);
  rig.weapon = weapon;
  rig.weaponRest = Math.PI / 2;
  rig.weaponForward = Math.PI / 2;
  rig.weaponRaised = Math.PI / 2;
}

function buildShield (rig) {
  const shield = new THREE.Group();
  addPart(shield, cylinderGeometry(0.34, 0.34, 0.07, 18), toonMaterial(0x8a5a2c), { rotation: [0, 0, Math.PI / 2], outlineThickness: 0.015 });
  addPart(shield, cachedGeometry('shield-rim', () => new THREE.TorusGeometry(0.33, 0.035, 6, segments(20))), toonMaterial(0xc9ced8), { rotation: [0, Math.PI / 2, 0], position: [0.04, 0, 0], outline: false });
  addPart(shield, sphereGeometry(0.07), toonMaterial(0xc9ced8), { position: [0.06, 0, 0], outline: false });
  shield.position.set(0.13, -0.2, 0.02);
  rig.elbowL.add(shield);
  rig.extras.shield = shield;
}

function buildHat (rig, color) {
  const hatMaterial = toonMaterial(color);
  const hat = new THREE.Group();
  addPart(hat, cachedGeometry('hat-base', () => new THREE.CylinderGeometry(0.2, 0.38, 0.42, segments(14))), hatMaterial, { position: [0, 0.18, 0], outlineThickness: 0.02 });
  addPart(hat, coneGeometry(0.2, 0.62, 12), hatMaterial, { position: [0, 0.48, -0.2], rotation: [-0.95, 0, 0], outlineThickness: 0.02 });
  addPart(hat, cachedGeometry('hat-band', () => new THREE.TorusGeometry(0.37, 0.04, 6, segments(18))), toonMaterial(0x1f6e2b), { position: [0, 0.02, 0], rotation: [Math.PI / 2, 0, 0], outline: false });
  hat.position.set(0, 0.18, -0.03);
  hat.rotation.x = -0.18;
  rig.head.add(hat);
}

function buildWhip (rig) {
  const leather = toonMaterial(0x6b3e1c);
  const coil = addPart(rig.hips, cachedGeometry('whip-coil', () => new THREE.TorusGeometry(0.12, 0.03, 6, segments(12))), leather, { position: [-0.28, 0.02, 0.05], rotation: [0, Math.PI / 2, 0], outline: false });
  const lash = new THREE.Group();
  addPart(lash, cachedGeometry('whip-lash', () => {
    const geometry = new THREE.CylinderGeometry(0.012, 0.03, 3.4, 6);
    geometry.translate(0, -1.7, 0);
    return geometry;
  }), leather, { outline: false });
  lash.visible = false;
  rig.handR.add(lash);
  rig.extras.whip = lash;
  rig.extras.whipCoil = coil;
}

function buildBootSnake (rig) {
  const snake = new THREE.Group();
  const gold = toonMaterial(0xf2c021, { emissive: 0x5a3c00, emissiveIntensity: 0.4 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.12, 0.35, 0.05),
    new THREE.Vector3(-0.1, 0.75, 0.15),
    new THREE.Vector3(0.08, 1.1, 0.3),
    new THREE.Vector3(0.02, 1.35, 0.45)
  ]);
  addPart(snake, cachedGeometry('snake-body', () => new THREE.TubeGeometry(curve, segments(20), 0.075, segments(6), false)), gold, { outlineThickness: 0.015 });
  const head = new THREE.Group();
  head.position.set(0.02, 1.38, 0.5);
  snake.add(head);
  addPart(head, sphereGeometry(0.12), gold, { scale: [1, 0.8, 1.45], outlineThickness: 0.015 });
  addPart(head, sphereGeometry(0.03), glowMaterial(0xff2020), { position: [0.07, 0.05, 0.08], outline: false });
  addPart(head, sphereGeometry(0.03), glowMaterial(0xff2020), { position: [-0.07, 0.05, 0.08], outline: false });
  addPart(head, coneGeometry(0.018, 0.08, 4), glowMaterial(0xffffff), { position: [0.03, -0.08, 0.14], rotation: [Math.PI, 0, 0], outline: false });
  addPart(head, coneGeometry(0.018, 0.08, 4), glowMaterial(0xffffff), { position: [-0.03, -0.08, 0.14], rotation: [Math.PI, 0, 0], outline: false });
  snake.position.set(0, -0.28, 0.02);
  snake.scale.setScalar(0.01);
  snake.visible = false;
  rig.kneeR.add(snake);
  rig.extras.snake = snake;
  rig.snakeTarget = 0;
}

function buildJetpack (rig) {
  const pack = new THREE.Group();
  const metal = toonMaterial(0x9aa6b8);
  addPart(pack, boxGeometry(0.42, 0.46, 0.2), metal, { outlineThickness: 0.015 });
  const flames = [];
  for (const side of [-1, 1]) {
    addPart(pack, cylinderGeometry(0.08, 0.1, 0.34, 10), toonMaterial(0x3a3f4a), { position: [side * 0.15, -0.2, -0.04], outline: false });
    const flame = addPart(pack, coneGeometry(0.09, 0.5, 8), glowMaterial(0x5ee7ff, 0.9, true), { position: [side * 0.15, -0.6, -0.04], rotation: [Math.PI, 0, 0], outline: false, castShadow: false });
    flame.visible = false;
    flames.push(flame);
  }
  pack.position.set(0, 0.42, -0.28);
  rig.torso.add(pack);
  rig.extras.jetFlames = flames;
}

function buildShoulderPads (rig, color) {
  const padMaterial = toonMaterial(color);
  for (const shoulder of [rig.shoulderL, rig.shoulderR]) {
    addPart(shoulder, sphereGeometry(0.19), padMaterial, { position: [0, 0.04, 0], scale: [1.15, 0.8, 1.1], outlineThickness: 0.02 });
  }
}

function buildCap (rig, color) {
  const capMaterial = toonMaterial(color);
  const cap = new THREE.Group();
  addPart(cap, cachedGeometry('cap-dome', () => new THREE.SphereGeometry(0.375, segments(16), segments(10), 0, Math.PI * 2, 0, Math.PI / 2)), capMaterial, { scale: [1, 0.85, 1.02], outlineThickness: 0.02 });
  addPart(cap, cylinderGeometry(0.24, 0.26, 0.03, 16), capMaterial, { position: [0, 0.01, 0.3], scale: [1, 1, 0.75], outlineThickness: 0.012 });
  cap.position.set(0, 0.12, -0.02);
  cap.rotation.x = -0.12;
  rig.head.add(cap);
}

function buildDumbbell (rig) {
  const weapon = new THREE.Group();
  const metal = toonMaterial(0x2a2a30);
  addPart(weapon, cylinderGeometry(0.04, 0.04, 0.55, 8), toonMaterial(0xc9ced8), { rotation: [0, 0, Math.PI / 2], outline: false });
  for (const side of [-1, 1]) {
    addPart(weapon, cylinderGeometry(0.16, 0.16, 0.12, 14), metal, { position: [side * 0.24, 0, 0], rotation: [0, 0, Math.PI / 2], outlineThickness: 0.015 });
  }
  weapon.position.set(0, -0.04, 0.04);
  rig.handR.add(weapon);
}

function buildPhone (rig) {
  const phone = new THREE.Group();
  addPart(phone, boxGeometry(0.09, 0.18, 0.035), toonMaterial(0x2a2a30), { outlineThickness: 0.01 });
  addPart(phone, boxGeometry(0.07, 0.13, 0.01), glowMaterial(0x7ad8ff), { position: [0, 0.01, 0.02], outline: false });
  phone.position.set(0, -0.02, 0.06);
  phone.rotation.x = -0.4;
  rig.handL.add(phone);
}

export class CharacterManager {
  constructor (engine) {
    this.engine = engine;
    this.characters = CHARACTERS;
    this.showcaseModel = null;
    this.showcaseCharacterId = null;
    this.showcaseTimer = 0;
  }

  get (characterId) {
    return getCharacter(characterId);
  }

  isUnlocked (character) {
    return this.engine.save.isCharacterUnlocked(character);
  }

  buildModel (character) {
    const look = character.look;
    const emblemTexture = look.emblem ? makeLabelTexture(look.emblem, { background: '#c8202c', color: '#ffffff', shape: 'badge', width: 128, height: 112, fontSize: 52 }) : null;
    const rig = buildHumanoid({
      look,
      faceTexture: this.engine.assets.getFace(character.face),
      emblemTexture
    });
    const template = character.model ? this.engine.assets.getModel(character.id) : null;
    if (template) {
      rig.root.userData.hasGlb = true;
      attachGlbCharacter(rig, template, {
        armSpread: character.model.armSpread,
        faceTexture: this.engine.assets.getFace(character.face),
        skinColor: look.skin,
        anisotropy: this.engine.assets.maxAnisotropy,
        outlines: areOutlinesEnabled(),
        look
      });
      if (emblemTexture) {
        const emblem = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.22), new THREE.MeshBasicMaterial({ map: emblemTexture, transparent: true, alphaTest: 0.3 }));
        emblem.position.set(0, 0.5, 0.215 * Math.max(1, (look.belly || 1) * 0.88) + 0.085);
        rig.torso.add(emblem);
      }
    }
    const accessories = character.accessories || [];
    if (accessories.includes('trident')) {
      buildTrident(rig);
    }
    if (accessories.includes('sword')) {
      buildSword(rig);
    }
    if (accessories.includes('shield')) {
      buildShield(rig);
    }
    if (accessories.includes('hat')) {
      buildHat(rig, look.hat || 0x2f9e3e);
    }
    if (accessories.includes('whip')) {
      buildWhip(rig);
    }
    if (accessories.includes('bootSnake')) {
      buildBootSnake(rig);
    }
    if (accessories.includes('jetpack')) {
      buildJetpack(rig);
    }
    if (accessories.includes('shoulderPads')) {
      buildShoulderPads(rig, look.torsoAccent || look.straps || look.torso);
    }
    if (accessories.includes('cap')) {
      buildCap(rig, look.cap || 0xefe8d6);
    }
    if (accessories.includes('dumbbell')) {
      buildDumbbell(rig);
    }
    if (accessories.includes('phone')) {
      buildPhone(rig);
    }
    rig.root.scale.setScalar(character.scale || 1);
    rig.baseScale = character.scale || 1;
    rig.character = character;
    rig.motion = character.motion || 'default';
    rig.jetOn = false;
    rig.onAnimate = (anim, delta) => {
      const extras = rig.extras;
      if (extras.whip) {
        const whipActive = (anim.state === 'attack' || anim.state === 'heavy' || anim.state === 'skill') && (anim.pose === 'whip' || anim.pose === 'lasso');
        extras.whip.visible = whipActive;
        extras.whipCoil.visible = !whipActive;
        if (whipActive) {
          const reach = Math.min(1, anim.progress * 2.4);
          extras.whip.scale.set(1, 0.2 + reach * 0.8, 1);
          extras.whip.rotation.x = Math.sin(anim.progress * Math.PI) * -0.6;
        }
      }
      if (extras.snake) {
        const current = extras.snake.scale.x;
        const next = current + (rig.snakeTarget - current) * Math.min(1, delta * 14);
        extras.snake.scale.setScalar(Math.max(0.01, next));
        extras.snake.visible = next > 0.05;
        extras.snake.rotation.z = Math.sin(anim.clock * 7) * 0.25;
        extras.snake.rotation.y = Math.sin(anim.clock * 4) * 0.4;
      }
      if (extras.jetFlames) {
        const showFlames = rig.jetOn || anim.state === 'fly';
        for (const flame of extras.jetFlames) {
          flame.visible = showFlames;
          flame.scale.y = 0.8 + Math.random() * 0.5;
        }
      }
    };
    if (rig.glbUpdate) {
      const baseAnimate = rig.animate;
      rig.animate = (anim, delta) => {
        baseAnimate(anim, delta);
        rig.glbUpdate();
      };
      rig.glbUpdate();
    }
    return rig;
  }

  createPlayerFighter (character) {
    const model = this.buildModel(character);
    const stats = character.stats;
    const scale = character.scale || 1;
    const fighter = new Fighter({
      team: 'player',
      model,
      name: character.name,
      maxHealth: stats.health,
      speed: stats.speed,
      strength: stats.strength,
      defense: stats.defense,
      radius: 0.62 * Math.max(0.6, scale),
      height: 2.45 * scale,
      mass: scale < 0.7 ? 0.7 : 1.2,
      superArmor: Boolean(stats.superArmor)
    });
    fighter.character = character;
    fighter.energy = 0;
    fighter.maxEnergy = stats.energy;
    fighter.critChance = stats.critChance || 0.08;
    fighter.cooldowns = { skill1: 0, skill2: 0, dodge: 0 };
    return fighter;
  }

  showShowcase (characterId) {
    const scene = this.engine.scene;
    if (this.showcaseCharacterId === characterId && this.showcaseModel) {
      return;
    }
    if (this.showcaseModel) {
      scene.showcaseSlot.remove(this.showcaseModel.root);
    }
    const character = this.get(characterId);
    const model = this.buildModel(character);
    model.root.scale.setScalar((character.scale || 1) < 0.7 ? 1.25 : character.scale || 1);
    scene.showcaseSlot.add(model.root);
    this.showcaseModel = model;
    this.showcaseCharacterId = characterId;
    this.showcaseAnim = { state: 'victory', progress: 0, pose: null, combo: 0, moveRatio: 0, runPhase: 0, clock: 0, verticalVelocity: 0 };
    this.showcaseTimer = 0;
    scene.showcaseSlot.rotation.y = 0.4;
  }

  updateShowcase (delta) {
    if (!this.showcaseModel) {
      return;
    }
    this.showcaseTimer += delta;
    const anim = this.showcaseAnim;
    anim.clock += delta;
    const cycle = this.showcaseTimer % 9;
    if (this.showcaseTimer < 1.4) {
      anim.state = 'victory';
    } else if (cycle > 6 && cycle < 7.2) {
      anim.state = 'attack';
      anim.pose = this.showcaseModel.character.light.pose;
      anim.progress = ((cycle - 6) * 2.5) % 1;
      anim.combo = Math.floor((cycle - 6) * 2.5);
    } else {
      anim.state = 'idle';
    }
    this.showcaseModel.animate(anim, delta);
    this.engine.scene.showcaseSlot.rotation.y += delta * 0.35;
  }
}
