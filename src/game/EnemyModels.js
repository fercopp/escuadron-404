import * as THREE from 'three';
import {
  buildHumanoid,
  addPart,
  toonMaterial,
  glowMaterial,
  sphereGeometry,
  capsuleGeometry,
  cylinderGeometry,
  coneGeometry,
  boxGeometry,
  cachedGeometry,
  segments,
  makePatternTexture,
  makeLabelTexture,
  makeEnemyFaceTexture,
  areOutlinesEnabled
} from './ModelKit.js';
import { attachGlbCharacter } from './GlbCharacters.js';

function createShell () {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  return { root, body, meshes: [], extras: {} };
}

function dodecahedron (radius) {
  return cachedGeometry(`dodeca-${radius}`, () => new THREE.DodecahedronGeometry(radius, 0));
}

function eyePair (parent, meshes, options) {
  const white = toonMaterial(options.white || 0xffffff);
  const pupil = glowMaterial(options.pupil || 0x111111);
  for (const side of [-1, 1]) {
    addPart(parent, sphereGeometry(options.size), white, { position: [side * options.spread, options.y, options.z], collect: meshes, outlineThickness: 0.015 });
    addPart(parent, sphereGeometry(options.size * 0.5), pupil, { position: [side * options.spread, options.y, options.z + options.size * 0.75], collect: meshes, outline: false });
  }
}

function standardBob (model, anim, height, speedFactor) {
  const time = anim.clock;
  let bob = Math.sin(time * 3 * speedFactor) * 0.08;
  let tilt = 0;
  let squash = 1;
  if (anim.state === 'run') {
    bob = Math.abs(Math.sin(anim.runPhase)) * 0.18;
    tilt = 0.12;
  } else if (anim.state === 'windup') {
    squash = 0.85;
    tilt = -0.25;
  } else if (anim.state === 'enemyAttack' || anim.state === 'dash') {
    squash = 1.15;
    tilt = 0.4;
  } else if (anim.state === 'hit') {
    tilt = -0.35;
  } else if (anim.state === 'stunned') {
    tilt = Math.sin(time * 8) * 0.2;
  } else if (anim.state === 'dead') {
    model.body.rotation.z += (Math.PI / 2 - model.body.rotation.z) * 0.15;
    model.body.position.y = height * 0.3;
    return;
  }
  model.body.position.y = height + bob;
  model.body.rotation.x += (tilt - model.body.rotation.x) * 0.2;
  model.body.scale.y += (squash - model.body.scale.y) * 0.3;
}

function buildBug () {
  const model = createShell();
  const shell = toonMaterial(0x6a2fa8, { emissive: 0x1a0030, emissiveIntensity: 0.3 });
  const dark = toonMaterial(0x1b1022);
  addPart(model.body, sphereGeometry(0.55), shell, { scale: [1, 0.62, 1.3], collect: model.meshes, outlineThickness: 0.03 });
  addPart(model.body, boxGeometry(0.04, 0.3, 1.3), dark, { position: [0, 0.32, 0], outline: false, collect: model.meshes });
  addPart(model.body, sphereGeometry(0.3), dark, { position: [0, 0.05, 0.72], collect: model.meshes, outlineThickness: 0.025 });
  addPart(model.body, sphereGeometry(0.07), glowMaterial(0xff3030), { position: [0.13, 0.14, 0.95], outline: false, collect: model.meshes });
  addPart(model.body, sphereGeometry(0.07), glowMaterial(0xff3030), { position: [-0.13, 0.14, 0.95], outline: false, collect: model.meshes });
  for (const side of [-1, 1]) {
    addPart(model.body, coneGeometry(0.05, 0.3, 5), dark, { position: [side * 0.12, -0.05, 1.05], rotation: [1.4, 0, side * 0.5], outline: false, collect: model.meshes });
  }
  const legs = [];
  for (let index = 0; index < 6; index += 1) {
    const side = index < 3 ? 1 : -1;
    const row = index % 3;
    const leg = new THREE.Group();
    leg.position.set(side * 0.42, -0.08, -0.35 + row * 0.35);
    addPart(leg, capsuleGeometry(0.045, 0.45), dark, { position: [side * 0.2, -0.12, 0], rotation: [0, 0, side * 1.0], outline: false, collect: model.meshes });
    model.body.add(leg);
    legs.push(leg);
  }
  model.animate = (anim) => {
    standardBob(model, anim, 0.5, 2);
    legs.forEach((leg, index) => {
      const speed = anim.state === 'run' ? 18 : 4;
      leg.rotation.y = Math.sin(anim.clock * speed + index * 1.7) * 0.5;
    });
  };
  return model;
}

function buildPopup () {
  const model = createShell();
  const frame = toonMaterial(0xf4f4f8);
  addPart(model.body, boxGeometry(1.5, 1.05, 0.14), frame, { collect: model.meshes, outlineThickness: 0.03 });
  addPart(model.body, boxGeometry(1.5, 0.22, 0.16), toonMaterial(0x2b62e0), { position: [0, 0.48, 0], collect: model.meshes, outline: false });
  addPart(model.body, boxGeometry(0.18, 0.16, 0.18), toonMaterial(0xe8262f), { position: [0.6, 0.48, 0.02], collect: model.meshes, outline: false });
  const adTexture = makeLabelTexture('¡GANASTE!', { background: '#ffd21f', color: '#e8262f', width: 256, height: 128, fontSize: 52, stroke: '#0b0710', strokeWidth: 5 });
  const ad = new THREE.Mesh(cachedGeometry('popup-ad', () => new THREE.PlaneGeometry(1.3, 0.7)), new THREE.MeshBasicMaterial({ map: adTexture }));
  ad.position.set(0, -0.08, 0.08);
  model.body.add(ad);
  model.meshes.push(ad);
  model.animate = (anim) => {
    model.body.position.y = Math.sin(anim.clock * 2.5) * 0.15;
    model.body.rotation.z = Math.sin(anim.clock * 1.7) * 0.1;
    const shake = anim.state === 'windup' ? Math.sin(anim.clock * 50) * 0.08 : 0;
    model.body.position.x = shake;
    if (anim.state === 'dead') {
      model.body.rotation.x += 0.2;
      model.body.scale.multiplyScalar(0.97);
    }
  };
  return model;
}

function buildSlime () {
  const model = createShell();
  const goo = toonMaterial(0x58d66a, { emissive: 0x0a3a10, emissiveIntensity: 0.4 });
  addPart(model.body, sphereGeometry(0.7), goo, { scale: [1, 0.78, 1], position: [0, 0, 0], collect: model.meshes, outlineThickness: 0.035 });
  addPart(model.body, sphereGeometry(0.22), toonMaterial(0x8bf59a), { position: [-0.25, 0.32, 0.3], scale: [1, 0.6, 1], outline: false, collect: model.meshes });
  eyePair(model.body, model.meshes, { size: 0.13, spread: 0.22, y: 0.14, z: 0.55 });
  model.animate = (anim) => {
    const hopSpeed = anim.state === 'run' ? 9 : 3;
    const hop = Math.abs(Math.sin(anim.clock * hopSpeed));
    if (anim.state === 'dead') {
      model.body.scale.y += (0.15 - model.body.scale.y) * 0.15;
      model.body.position.y = 0.15;
      return;
    }
    model.body.position.y = 0.55 + hop * (anim.state === 'run' ? 0.5 : 0.12);
    model.body.scale.set(1 + (1 - hop) * 0.18, 0.85 + hop * 0.25, 1 + (1 - hop) * 0.18);
    if (anim.state === 'windup') {
      model.body.scale.set(1.3, 0.65, 1.3);
    }
  };
  return model;
}

function buildWisp () {
  const model = createShell();
  addPart(model.body, sphereGeometry(0.45), glowMaterial(0x7dff9a, 0.55, true), { outline: false, castShadow: false, collect: model.meshes });
  addPart(model.body, sphereGeometry(0.3), toonMaterial(0xd8ffe0, { emissive: 0x3aff6a, emissiveIntensity: 0.8 }), { collect: model.meshes, outlineThickness: 0.02 });
  const flame = addPart(model.body, coneGeometry(0.28, 0.8, 8), glowMaterial(0x3aff6a, 0.7, true), { position: [0, 0.5, -0.05], outline: false, castShadow: false, collect: model.meshes });
  eyePair(model.body, model.meshes, { size: 0.07, spread: 0.1, y: 0.05, z: 0.25, white: 0x0b2a10, pupil: 0xffffff });
  model.animate = (anim) => {
    model.body.position.y = Math.sin(anim.clock * 3) * 0.2;
    flame.scale.y = 0.8 + Math.sin(anim.clock * 14) * 0.25;
    flame.rotation.z = Math.sin(anim.clock * 5) * 0.2;
    if (anim.state === 'windup') {
      model.body.scale.setScalar(1.25 + Math.sin(anim.clock * 30) * 0.08);
    } else if (anim.state === 'dead') {
      model.body.scale.multiplyScalar(0.94);
    } else {
      model.body.scale.setScalar(1);
    }
  };
  return model;
}

function buildImp () {
  const model = createShell();
  const skin = toonMaterial(0x6a3ad0, { emissive: 0x1a0a40, emissiveIntensity: 0.3 });
  addPart(model.body, sphereGeometry(0.4), skin, { scale: [1, 1.05, 0.95], collect: model.meshes, outlineThickness: 0.025 });
  for (const side of [-1, 1]) {
    addPart(model.body, coneGeometry(0.08, 0.32, 6), toonMaterial(0xffd21f), { position: [side * 0.2, 0.42, 0], rotation: [0, 0, -side * 0.4], collect: model.meshes, outlineThickness: 0.015 });
  }
  addPart(model.body, sphereGeometry(0.08), glowMaterial(0xffe14a), { position: [0.14, 0.08, 0.34], outline: false, collect: model.meshes });
  addPart(model.body, sphereGeometry(0.08), glowMaterial(0xffe14a), { position: [-0.14, 0.08, 0.34], outline: false, collect: model.meshes });
  addPart(model.body, coneGeometry(0.06, 0.6, 5), skin, { position: [0, -0.35, -0.35], rotation: [-2.2, 0, 0], outline: false, collect: model.meshes });
  const wingGeometry = cachedGeometry('imp-wing', () => {
    const geometry = new THREE.PlaneGeometry(0.9, 0.55);
    geometry.translate(0.45, 0, 0);
    return geometry;
  });
  const wingMaterial = toonMaterial(0x2a1a5a, { side: THREE.DoubleSide });
  const wings = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeometry, wingMaterial);
    wing.position.set(side * 0.2, 0.15, -0.2);
    wing.scale.x = side;
    model.body.add(wing);
    model.meshes.push(wing);
    wings.push(wing);
  }
  model.animate = (anim) => {
    model.body.position.y = Math.sin(anim.clock * 4) * 0.15;
    const flap = Math.sin(anim.clock * 22) * 0.7;
    wings[0].rotation.y = flap;
    wings[1].rotation.y = -flap;
    const lean = anim.state === 'dash' || anim.state === 'enemyAttack' ? 0.9 : anim.state === 'windup' ? -0.4 : 0.1;
    model.body.rotation.x += (lean - model.body.rotation.x) * 0.2;
    if (anim.state === 'dead') {
      model.body.rotation.z += 0.3;
    }
  };
  return model;
}

function buildDuck () {
  const model = createShell();
  const yellow = toonMaterial(0xffd21f);
  addPart(model.body, sphereGeometry(0.75), yellow, { scale: [1, 0.78, 1.2], collect: model.meshes, outlineThickness: 0.035 });
  addPart(model.body, coneGeometry(0.3, 0.6, 8), yellow, { position: [0, 0.35, -0.95], rotation: [-1.1, 0, 0], collect: model.meshes, outlineThickness: 0.03 });
  const head = new THREE.Group();
  head.position.set(0, 0.85, 0.45);
  model.body.add(head);
  addPart(head, sphereGeometry(0.48), yellow, { collect: model.meshes, outlineThickness: 0.03 });
  addPart(head, sphereGeometry(0.2), toonMaterial(0xff8a1f), { position: [0, -0.06, 0.45], scale: [1.3, 0.45, 1.3], collect: model.meshes, outlineThickness: 0.02 });
  eyePair(head, model.meshes, { size: 0.1, spread: 0.2, y: 0.14, z: 0.36 });
  model.animate = (anim) => {
    standardBob(model, anim, 0.6, 1);
    const waddleSpeed = anim.state === 'run' ? 12 : anim.state === 'dash' ? 26 : 3;
    model.body.rotation.z = Math.sin(anim.clock * waddleSpeed) * (anim.state === 'dead' ? 0 : 0.18);
    head.rotation.x = anim.state === 'windup' ? -0.5 : 0;
  };
  return model;
}

function buildCoffee () {
  const model = createShell();
  const black = toonMaterial(0x1c1c22);
  addPart(model.body, boxGeometry(1.0, 0.25, 0.85), black, { position: [0, 0.12, 0], collect: model.meshes, outlineThickness: 0.03 });
  addPart(model.body, boxGeometry(0.6, 1.4, 0.45), black, { position: [0, 0.8, -0.2], collect: model.meshes, outlineThickness: 0.03 });
  addPart(model.body, boxGeometry(1.0, 0.25, 0.85), black, { position: [0, 1.5, 0], collect: model.meshes, outlineThickness: 0.03 });
  addPart(model.body, cylinderGeometry(0.3, 0.26, 0.6, 12), toonMaterial(0xbfe6ff, { transparent: true, opacity: 0.55 }), { position: [0, 0.55, 0.15], collect: model.meshes, outline: false });
  addPart(model.body, cylinderGeometry(0.27, 0.24, 0.32, 12), toonMaterial(0x5a2e12), { position: [0, 0.42, 0.15], collect: model.meshes, outline: false });
  addPart(model.body, sphereGeometry(0.06), glowMaterial(0xff2020), { position: [0.36, 0.12, 0.44], outline: false, collect: model.meshes });
  const faceTexture = makeEnemyFaceTexture('angry');
  const face = new THREE.Mesh(cachedGeometry('coffee-face', () => new THREE.PlaneGeometry(0.55, 0.55)), new THREE.MeshBasicMaterial({ map: faceTexture, transparent: true, alphaTest: 0.3 }));
  face.position.set(0, 1.05, 0.04);
  model.body.add(face);
  model.meshes.push(face);
  model.animate = (anim) => {
    const hop = anim.state === 'run' ? Math.abs(Math.sin(anim.clock * 10)) * 0.25 : 0;
    model.body.position.y = hop;
    model.body.rotation.z = anim.state === 'windup' ? Math.sin(anim.clock * 40) * 0.08 : 0;
    if (anim.state === 'dead') {
      model.body.rotation.x += (Math.PI / 2 - model.body.rotation.x) * 0.15;
    }
  };
  return model;
}

function buildGlitch () {
  const model = createShell();
  const checker = makePatternTexture('checker', 0xff3cf0, 0x20e8ff);
  addPart(model.body, boxGeometry(1, 1, 1), toonMaterial(0xffffff, { map: checker, emissive: 0x401040, emissiveIntensity: 0.4 }), { collect: model.meshes, outlineThickness: 0.035 });
  const shards = [];
  for (let index = 0; index < 3; index += 1) {
    const shard = addPart(model.body, boxGeometry(0.3, 0.3, 0.3), glowMaterial(index % 2 === 0 ? 0x20e8ff : 0xff3cf0), { outline: false, collect: model.meshes });
    shards.push(shard);
  }
  addPart(model.body, sphereGeometry(0.12), glowMaterial(0xffffff), { position: [0.2, 0.15, 0.52], outline: false, collect: model.meshes });
  addPart(model.body, sphereGeometry(0.12), glowMaterial(0xffffff), { position: [-0.2, 0.15, 0.52], outline: false, collect: model.meshes });
  model.animate = (anim) => {
    model.body.position.y = Math.sin(anim.clock * 3) * 0.2;
    model.body.rotation.y = anim.clock * 1.5;
    model.body.rotation.x = Math.sin(anim.clock * 2) * 0.3;
    shards.forEach((shard, index) => {
      const glitchy = Math.random() < 0.15;
      shard.position.set(Math.sin(anim.clock * 4 + index * 2) * 0.9, Math.cos(anim.clock * 3 + index) * 0.7, glitchy ? (Math.random() - 0.5) * 1.6 : 0.3);
    });
    if (anim.state === 'dead') {
      model.body.scale.multiplyScalar(0.93);
    }
  };
  return model;
}

function humanoidEnemy (look, options = {}) {
  const rig = buildHumanoid({ look, faceTexture: options.faceTexture || null });
  rig.root.scale.setScalar(options.scale || 1);
  return rig;
}

function buildIntern () {
  const rig = humanoidEnemy({ skin: 0x9ab38a, torso: 0x6a6f7a, arms: 0x6a6f7a, hands: 0x9ab38a, legs: 0x34466a, boots: 0x222228, hair: 0x2e2a24, hairStyle: 'wavy', shoulder: 0.95, belly: 1.05 }, { faceTexture: makeEnemyFaceTexture('zombie') });
  addPart(rig.torso, boxGeometry(0.16, 0.2, 0.02), toonMaterial(0xffffff), { position: [0.12, 0.45, 0.24], outline: false, collect: rig.meshes });
  return rig;
}

function buildGoblin () {
  const rig = humanoidEnemy({ skin: 0x6fae3a, torso: 0x7a5230, arms: 0x6fae3a, hands: 0x6fae3a, legs: 0x4a3a2a, boots: 0x3a2a1a, hair: 0x2a2a1a, hairStyle: 'none', shoulder: 0.85, belly: 1.1 }, { faceTexture: makeEnemyFaceTexture('goblin'), scale: 0.8 });
  for (const side of [-1, 1]) {
    addPart(rig.head, coneGeometry(0.1, 0.45, 6), toonMaterial(0x6fae3a), { position: [side * 0.38, 0.05, -0.02], rotation: [0, 0, -side * 1.25], collect: rig.meshes, outlineThickness: 0.015 });
  }
  const spear = new THREE.Group();
  addPart(spear, cylinderGeometry(0.03, 0.03, 2.2, 6), toonMaterial(0x7a5230), { position: [0, 0.4, 0], outline: false, collect: rig.meshes });
  addPart(spear, coneGeometry(0.08, 0.35, 6), toonMaterial(0xc9ced8), { position: [0, 1.65, 0], outlineThickness: 0.012, collect: rig.meshes });
  rig.handR.add(spear);
  rig.weapon = spear;
  rig.weaponRest = Math.PI / 2;
  rig.weaponForward = Math.PI / 2;
  rig.weaponRaised = Math.PI / 2;
  return rig;
}

function buildBrute () {
  const stone = makePatternTexture('stone', 0x8a8f9a);
  const rig = humanoidEnemy({ skin: 0x8a8f9a, torso: 0x8a8f9a, torsoPattern: 'stone', arms: 0x8a8f9a, armsPattern: 'stone', hands: 0x7a7f8a, legs: 0x6a6f7a, boots: 0x5a5f6a, hair: 0x3a6a2a, hairStyle: 'none', shoulder: 1.35, belly: 1.3 }, { faceTexture: makeEnemyFaceTexture('rock'), scale: 1.55 });
  const moss = toonMaterial(0x4f8a3a);
  addPart(rig.shoulderL, sphereGeometry(0.2), moss, { position: [0, 0.1, 0], scale: [1.2, 0.6, 1.2], collect: rig.meshes, outline: false });
  addPart(rig.shoulderR, sphereGeometry(0.2), moss, { position: [0, 0.1, 0], scale: [1.2, 0.6, 1.2], collect: rig.meshes, outline: false });
  addPart(rig.handL, dodecahedron(0.24), toonMaterial(0xffffff, { map: stone }), { position: [0, 0.05, 0], collect: rig.meshes, outlineThickness: 0.02 });
  addPart(rig.handR, dodecahedron(0.24), toonMaterial(0xffffff, { map: stone }), { position: [0, 0.05, 0], collect: rig.meshes, outlineThickness: 0.02 });
  return rig;
}

function buildStormcaller () {
  const rig = humanoidEnemy({ skin: 0x6f7fb0, torso: 0x2a3a7a, arms: 0x2a3a7a, hands: 0x6f7fb0, legs: 0x1f2a5a, boots: 0x1f2a5a, hair: 0x1f2a5a, hairStyle: 'short', shoulder: 0.95, belly: 1 }, { faceTexture: makeEnemyFaceTexture('angry') });
  addPart(rig.hips, coneGeometry(0.55, 1.15, 12), toonMaterial(0x2a3a7a), { position: [0, -0.4, 0], collect: rig.meshes, outlineThickness: 0.02 });
  addPart(rig.head, cachedGeometry('hood', () => new THREE.SphereGeometry(0.4, segments(12), segments(8), 0, Math.PI * 2, 0, 1.6)), toonMaterial(0x1a2660), { position: [0, 0.04, -0.06], rotation: [-0.5, 0, 0], collect: rig.meshes, outlineThickness: 0.02 });
  const staff = new THREE.Group();
  addPart(staff, cylinderGeometry(0.035, 0.035, 2.2, 6), toonMaterial(0x5a3a22), { position: [0, 0.4, 0], outline: false, collect: rig.meshes });
  addPart(staff, sphereGeometry(0.16), glowMaterial(0x9ad8ff), { position: [0, 1.55, 0], outline: false, collect: rig.meshes });
  rig.handR.add(staff);
  rig.weapon = staff;
  rig.weaponRest = 0;
  rig.weaponForward = 0.4;
  rig.weaponRaised = 0;
  return rig;
}

function buildServerBoss () {
  const model = createShell();
  const rack = toonMaterial(0x1d1f26);
  const trim = toonMaterial(0x50566a);
  model.body.position.y = 0;
  for (const side of [-1, 1]) {
    addPart(model.body, boxGeometry(0.7, 1.2, 0.9), trim, { position: [side * 0.7, 0.6, 0], collect: model.meshes, outlineThickness: 0.04 });
  }
  const chassis = new THREE.Group();
  chassis.position.y = 2.7;
  model.body.add(chassis);
  addPart(chassis, boxGeometry(2.6, 3.2, 1.6), rack, { collect: model.meshes, outlineThickness: 0.05 });
  const ledColors = [0x3aff6a, 0xff3030, 0x3aff6a, 0xffd21f, 0x3aff6a, 0xff3030, 0x20c4ff];
  const leds = [];
  ledColors.forEach((color, index) => {
    const led = addPart(chassis, boxGeometry(2.0, 0.12, 0.05), glowMaterial(color), { position: [0, 1.2 - index * 0.36, 0.81], outline: false, collect: model.meshes });
    leds.push(led);
  });
  const screenTexture = makeLabelTexture('500', { background: '#120408', color: '#ff2b4a', width: 256, height: 128, fontSize: 96 });
  const screen = new THREE.Mesh(cachedGeometry('server-screen', () => new THREE.PlaneGeometry(1.7, 0.85)), new THREE.MeshBasicMaterial({ map: screenTexture }));
  addPart(chassis, boxGeometry(1.9, 1.05, 0.3), trim, { position: [0, 2.15, 0.2], collect: model.meshes, outlineThickness: 0.04 });
  screen.position.set(0, 2.15, 0.36);
  chassis.add(screen);
  model.meshes.push(screen);
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 1.55, 1, 0);
    chassis.add(shoulder);
    addPart(shoulder, cylinderGeometry(0.22, 0.22, 1.7, 10), trim, { position: [0, -0.85, 0], collect: model.meshes, outlineThickness: 0.03 });
    addPart(shoulder, boxGeometry(0.75, 0.75, 0.75), rack, { position: [0, -1.9, 0], collect: model.meshes, outlineThickness: 0.04 });
    arms.push(shoulder);
  }
  model.animate = (anim) => {
    const time = anim.clock;
    leds.forEach((led, index) => {
      led.visible = Math.sin(time * 6 + index * 1.3) > -0.4;
    });
    screen.visible = Math.random() > 0.03;
    let armAngle = Math.sin(time * 2) * 0.15;
    if (anim.state === 'run') {
      armAngle = Math.sin(anim.runPhase) * 0.5;
      chassis.position.y = 2.7 + Math.abs(Math.sin(anim.runPhase)) * 0.15;
    } else if (anim.state === 'windup') {
      armAngle = -2.6;
    } else if (anim.state === 'enemyAttack') {
      armAngle = -0.4;
    } else if (anim.state === 'dash') {
      armAngle = 1.2;
    }
    arms[0].rotation.x += (armAngle - arms[0].rotation.x) * 0.2;
    arms[1].rotation.x += ((anim.state === 'run' ? -armAngle : armAngle) - arms[1].rotation.x) * 0.2;
    if (anim.state === 'dead') {
      model.body.rotation.x += (-Math.PI / 2 - model.body.rotation.x) * 0.05;
    }
  };
  return model;
}

function buildMossGolem () {
  const model = createShell();
  const stoneMap = makePatternTexture('stone', 0x8a7a5a);
  const stone = toonMaterial(0xffffff, { map: stoneMap });
  const moss = toonMaterial(0x4f9a3c);
  const torso = new THREE.Group();
  torso.position.y = 3;
  model.body.add(torso);
  addPart(torso, dodecahedron(1.5), stone, { scale: [1.1, 1, 0.9], collect: model.meshes, outlineThickness: 0.05 });
  addPart(torso, sphereGeometry(0.9), moss, { position: [0, 1.0, -0.2], scale: [1.4, 0.45, 1.1], collect: model.meshes, outline: false });
  const head = new THREE.Group();
  head.position.y = 1.7;
  torso.add(head);
  addPart(head, dodecahedron(0.7), stone, { collect: model.meshes, outlineThickness: 0.04 });
  addPart(head, sphereGeometry(0.13), glowMaterial(0xffb020), { position: [0.25, 0.1, 0.58], outline: false, collect: model.meshes });
  addPart(head, sphereGeometry(0.13), glowMaterial(0xffb020), { position: [-0.25, 0.1, 0.58], outline: false, collect: model.meshes });
  addPart(head, coneGeometry(0.12, 0.4, 6), toonMaterial(0xff6fa8), { position: [0.3, 0.7, 0], outline: false, collect: model.meshes });
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 1.7, 0.6, 0);
    torso.add(shoulder);
    addPart(shoulder, dodecahedron(0.6), stone, { position: [0, -0.5, 0], collect: model.meshes, outlineThickness: 0.04 });
    addPart(shoulder, dodecahedron(0.8), stone, { position: [0, -1.7, 0.1], collect: model.meshes, outlineThickness: 0.04 });
    addPart(shoulder, sphereGeometry(0.4), moss, { position: [0, 0.1, 0], scale: [1.2, 0.5, 1.2], outline: false, collect: model.meshes });
    arms.push(shoulder);
  }
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.8, 1.9, 0);
    model.body.add(leg);
    addPart(leg, cylinderGeometry(0.5, 0.6, 1.9, 8), stone, { position: [0, -0.95, 0], collect: model.meshes, outlineThickness: 0.04 });
    legs.push(leg);
  }
  model.animate = (anim) => {
    let armTarget = Math.sin(anim.clock * 1.5) * 0.1;
    if (anim.state === 'run') {
      legs[0].rotation.x = Math.sin(anim.runPhase) * 0.45;
      legs[1].rotation.x = -Math.sin(anim.runPhase) * 0.45;
      torso.rotation.z = Math.sin(anim.runPhase) * 0.06;
      armTarget = Math.sin(anim.runPhase) * 0.35;
    } else {
      legs[0].rotation.x *= 0.8;
      legs[1].rotation.x *= 0.8;
    }
    if (anim.state === 'windup') {
      armTarget = -2.9;
    } else if (anim.state === 'enemyAttack') {
      armTarget = -0.2;
      torso.rotation.x = 0.4;
    } else {
      torso.rotation.x *= 0.85;
    }
    arms[0].rotation.x += (armTarget - arms[0].rotation.x) * 0.18;
    arms[1].rotation.x += ((anim.state === 'run' ? -armTarget : armTarget) - arms[1].rotation.x) * 0.18;
    if (anim.state === 'dead') {
      model.body.rotation.x += (-Math.PI / 2 - model.body.rotation.x) * 0.04;
    }
  };
  return model;
}

function buildThunderTitan () {
  const rig = buildHumanoid({ look: { skin: 0x5a6aa8, torso: 0x2a3466, torsoPattern: 'stone', arms: 0x3a4a88, hands: 0x9ad8ff, legs: 0x22284a, boots: 0x9ad8ff, belt: 0xffd21f, hair: 0xdff4ff, hairStyle: 'long', shoulder: 1.4, belly: 1.15 }, faceTexture: makeEnemyFaceTexture('angry') });
  rig.root.scale.setScalar(2.5);
  const bolt = glowMaterial(0x9ad8ff, 0.9, true);
  for (let index = 0; index < 7; index += 1) {
    const angle = (index / 7) * Math.PI * 2;
    addPart(rig.head, coneGeometry(0.06, 0.45, 4), bolt, { position: [Math.cos(angle) * 0.32, 0.38, Math.sin(angle) * 0.32], rotation: [Math.sin(angle) * 0.4, 0, -Math.cos(angle) * 0.4], outline: false, castShadow: false, collect: rig.meshes });
  }
  addPart(rig.handR, sphereGeometry(0.22), bolt, { outline: false, castShadow: false, collect: rig.meshes });
  addPart(rig.handL, sphereGeometry(0.22), bolt, { outline: false, castShadow: false, collect: rig.meshes });
  return rig;
}

function buildInfiniteLoop () {
  const model = createShell();
  const checker = makePatternTexture('checker', 0xff5cf2, 0x1a0b40);
  const ring = addPart(model.body, cachedGeometry('loop-ring', () => new THREE.TorusGeometry(2, 0.45, segments(10), segments(32))), toonMaterial(0xffffff, { map: checker, emissive: 0x3a0a3a, emissiveIntensity: 0.4 }), { collect: model.meshes, outlineThickness: 0.05 });
  const inner = addPart(model.body, cachedGeometry('loop-inner', () => new THREE.TorusGeometry(1.2, 0.12, 6, segments(24))), glowMaterial(0x20e8ff), { outline: false, collect: model.meshes });
  const eye = new THREE.Group();
  model.body.add(eye);
  addPart(eye, sphereGeometry(0.85), toonMaterial(0xffffff), { collect: model.meshes, outlineThickness: 0.04 });
  addPart(eye, sphereGeometry(0.4), toonMaterial(0x7a2fff), { position: [0, 0, 0.6], scale: [1, 1, 0.5], collect: model.meshes, outline: false });
  addPart(eye, sphereGeometry(0.2), glowMaterial(0x0b0710), { position: [0, 0, 0.76], scale: [1, 1, 0.5], collect: model.meshes, outline: false });
  model.body.position.y = 0.5;
  model.animate = (anim) => {
    const speed = anim.state === 'windup' ? 9 : 2.2;
    ring.rotation.z += 0.016 * speed;
    ring.rotation.x = Math.sin(anim.clock * 0.8) * 0.3;
    inner.rotation.y += 0.03 * speed;
    inner.rotation.x = Math.PI / 2 + Math.sin(anim.clock) * 0.4;
    model.body.position.y = 0.5 + Math.sin(anim.clock * 2) * 0.3;
    eye.scale.y = Math.sin(anim.clock * 0.9) > 0.97 ? 0.1 : 1;
    if (anim.state === 'dead') {
      model.body.scale.multiplyScalar(0.985);
      ring.rotation.z += 0.3;
    }
  };
  return model;
}

function buildLordDeploy (engine) {
  const look = { skin: 0x9f7169, torso: 0xb8bec8, torsoPattern: 'armor', torsoAccent: 0x2f5a3a, arms: 0xb8bec8, armsPattern: 'armor', hands: 0x8a909a, legs: 0x2a2a30, boots: 0xb8bec8, belt: 0x6a4a2a, hair: 0x15100c, hairStyle: 'short', shoulder: 1.2, belly: 1.15 };
  const rig = buildHumanoid({
    look,
    faceTexture: engine.assets.getFace('cerro')
  });
  const template = engine.assets.getModel('cerro');
  if (template) {
    attachGlbCharacter(rig, template, { armSpread: 10, look, outlines: areOutlinesEnabled(), anisotropy: engine.assets.maxAnisotropy });
  }
  rig.root.scale.setScalar(1.8);
  const cloak = toonMaterial(0x2f5a3a, { side: THREE.DoubleSide });
  const capeGeometry = cachedGeometry('cape', () => {
    const geometry = new THREE.PlaneGeometry(1.1, 1.7, 1, 4);
    geometry.translate(0, -0.85, 0);
    return geometry;
  });
  const cape = new THREE.Mesh(capeGeometry, cloak);
  cape.position.set(0, 0.68, -0.26);
  rig.torso.add(cape);
  rig.meshes.push(cape);
  for (const shoulder of [rig.shoulderL, rig.shoulderR]) {
    addPart(shoulder, sphereGeometry(0.2), toonMaterial(0x8a909a), { position: [0, 0.05, 0], scale: [1.2, 0.85, 1.15], collect: rig.meshes, outlineThickness: 0.02 });
  }
  addPart(rig.neck, cachedGeometry('hood-collar', () => new THREE.TorusGeometry(0.22, 0.09, 6, segments(16))), cloak, { position: [0, 0.02, 0], rotation: [Math.PI / 2, 0, 0], collect: rig.meshes, outline: false });
  const staff = new THREE.Group();
  addPart(staff, cylinderGeometry(0.04, 0.04, 2.3, 6), toonMaterial(0x3a3a44), { position: [0, 0.45, 0], outline: false, collect: rig.meshes });
  addPart(staff, sphereGeometry(0.2), glowMaterial(0x7dff7a), { position: [0, 1.65, 0], outline: false, collect: rig.meshes });
  rig.handR.add(staff);
  rig.weapon = staff;
  rig.weaponRest = 0;
  rig.weaponForward = Math.PI * 0.6;
  rig.weaponRaised = 0.2;
  const previous = rig.onAnimate;
  rig.onAnimate = (anim, delta) => {
    const sway = anim.state === 'run' ? 0.55 : anim.state === 'dash' ? 1.0 : 0.12;
    cape.rotation.x += ((sway + Math.sin(anim.clock * 3) * 0.08) - cape.rotation.x) * Math.min(1, delta * 6);
    if (previous) {
      previous(anim, delta);
    }
  };
  wrapGlb(rig);
  return rig;
}

function wrapGlb (rig) {
  if (!rig.glbUpdate) {
    return;
  }
  const baseAnimate = rig.animate;
  rig.animate = (anim, delta) => {
    baseAnimate(anim, delta);
    rig.glbUpdate();
  };
  rig.glbUpdate();
}

export function buildSage (engine) {
  const look = { skin: 0xb59380, torso: 0xf4f0e6, arms: 0xf4f0e6, hands: 0xb59380, legs: 0xf4f0e6, boots: 0xb59380, belt: 0xd05a6a, hair: 0x1a120c, hairStyle: 'short', shoulder: 1, belly: 1.1 };
  const rig = buildHumanoid({
    look,
    faceTexture: engine.assets.getFace('sabio')
  });
  const template = engine.assets.getModel('sabio');
  if (template) {
    attachGlbCharacter(rig, template, { armSpread: 10, look, outlines: areOutlinesEnabled(), anisotropy: engine.assets.maxAnisotropy });
  }
  addPart(rig.hips, coneGeometry(0.6, 1.2, 14), toonMaterial(0xf4f0e6), { position: [0, -0.45, 0], collect: rig.meshes, outlineThickness: 0.02 });
  addPart(rig.root, sphereGeometry(1.6), glowMaterial(0xfff1b0, 0.18, true), { position: [0, 1.6, 0], outline: false, castShadow: false });
  wrapGlb(rig);
  return rig;
}

const BUILDERS = {
  bug: buildBug,
  intern: buildIntern,
  popup: buildPopup,
  slime: buildSlime,
  goblin: buildGoblin,
  wisp: buildWisp,
  brute: buildBrute,
  imp: buildImp,
  stormcaller: buildStormcaller,
  duck: buildDuck,
  coffee: buildCoffee,
  glitch: buildGlitch,
  serverBoss: buildServerBoss,
  mossGolem: buildMossGolem,
  thunderTitan: buildThunderTitan,
  infiniteLoop: buildInfiniteLoop,
  lordDeploy: buildLordDeploy
};

export function buildEnemyModel (modelId, engine) {
  const builder = BUILDERS[modelId];
  if (!builder) {
    throw new Error(`Modelo de enemigo desconocido: ${modelId}`);
  }
  return builder(engine);
}
