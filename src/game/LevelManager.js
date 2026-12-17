import * as THREE from 'three';
import { LEVELS } from '../data/levels.js';
import { TUTORIAL_STEPS } from '../data/story.js';
import { BOSSES } from '../data/enemies.js';
import {
  toonMaterial,
  glowMaterial,
  createInstanced,
  cachedGeometry,
  segments,
  makeGroundTexture,
  makeWindowTexture,
  makeLabelTexture,
  makePatternTexture,
  makeLOD,
  addPart,
  sphereGeometry,
  cylinderGeometry,
  coneGeometry,
  boxGeometry,
  areOutlinesEnabled
} from './ModelKit.js';
import { buildSage } from './EnemyModels.js';
import { Scenery } from '../world/Scenery.js';

const tempVector = new THREE.Vector3();
const helper = new THREE.Object3D();

function random (minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function ringTransforms (count, minRadius, maxRadius, factory) {
  const transforms = [];
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + random(-0.12, 0.12);
    const radius = random(minRadius, maxRadius);
    transforms.push(factory(Math.cos(angle) * radius, Math.sin(angle) * radius, angle, index));
  }
  return transforms;
}

export class LevelManager {
  constructor (engine) {
    this.engine = engine;
    this.level = null;
    this.index = -1;
    this.root = null;
    this.platforms = [];
    this.colliders = [];
    this.breakables = [];
    this.pickups = [];
    this.portals = [];
    this.spikeTiles = [];
    this.spawnQueue = [];
    this.state = 'idle';
  }

  get levels () {
    return LEVELS;
  }

  load (levelIndex) {
    const engine = this.engine;
    this.unload();
    const level = LEVELS[levelIndex];
    this.level = level;
    this.index = levelIndex;
    this.arenaRadius = level.arenaRadius;
    this.hasBaseGround = level.hazard !== 'void';
    this.root = new THREE.Group();
    this.root.name = `level-${level.id}`;
    engine.scene.levelRoot.add(this.root);
    engine.scene.setShowcaseVisible(false);
    engine.scene.setPalette(level.palette);
    this.density = engine.quality.propDensity;

    this.scenery = new Scenery(this);
    if (this.hasBaseGround) {
      this.buildGround(level);
    }
    const builders = { city: 'buildCity', forest: 'buildForest', mountain: 'buildMountain', chaos: 'buildChaos', hill: 'buildHill' };
    this[builders[level.theme]](level);
    if (level.hazard === 'lightning') {
      this.buildRain();
    }
    this.placeTokens(level.tokens);
    if (level.theme !== 'hill') {
      this.buildSageNpc();
    }

    this.spawnPoint = this.hasBaseGround ? new THREE.Vector3(0, 0, this.arenaRadius * 0.42) : new THREE.Vector3(0, 0, 6);
    this.waveIndex = -1;
    this.state = 'intro';
    this.stateTimer = level.tutorial ? 4.5 : 2.2;
    this.lightningTimer = 4;
    this.spikeClock = 0;
    this.tokensCollected = 0;
    this.tokenTotal = level.tokens;
    this.tutorialStep = level.tutorial ? 0 : -1;
    this.tutorialDoneTimer = 0;
    this.sageSpoken = false;
    if (level.tutorial) {
      engine.ui.setHint(TUTORIAL_STEPS[0].text);
    } else {
      engine.ui.setHint('');
    }
    engine.ui.setObjective('Prepárate');
    engine.ui.setTokens(0, this.tokenTotal);
  }

  unload () {
    const engine = this.engine;
    engine.enemies.clear();
    if (this.root) {
      engine.scene.levelRoot.remove(this.root);
      this.root.traverse((object) => {
        if (object.userData.disposeGeometry && object.geometry) {
          object.geometry.dispose();
        }
        if (object.isInstancedMesh) {
          object.dispose();
        }
      });
    }
    engine.scene.clearLevel();
    this.root = null;
    this.platforms = [];
    this.colliders = [];
    this.breakables = [];
    this.pickups = [];
    this.portals = [];
    this.spikeTiles = [];
    this.spawnQueue = [];
    this.rain = null;
    this.scenery = null;
    this.sage = null;
    this.decorSpin = null;
    this.state = 'idle';
    this.level = null;
  }

  buildGround (level) {
    const size = this.arenaRadius + 70;
    const texture = makeGroundTexture(level.theme, level.palette.ground, [size / 5, size / 5]);
    const ground = new THREE.Mesh(cachedGeometry(`ground-${size}`, () => {
      const geometry = new THREE.CircleGeometry(size, 48);
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    }), toonMaterial(0xffffff, { map: texture }));
    ground.receiveShadow = true;
    this.root.add(ground);
    const edge = new THREE.Mesh(cachedGeometry(`edge-${this.arenaRadius}`, () => {
      const geometry = new THREE.RingGeometry(this.arenaRadius - 0.25, this.arenaRadius + 0.25, 64);
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    }), glowMaterial(0xffd21f, 0.35, true));
    edge.position.y = 0.04;
    this.root.add(edge);
  }

  addInstanced (geometry, material, transforms, options = {}) {
    const outline = options.outline !== false && areOutlinesEnabled();
    const group = createInstanced(geometry, material, transforms, { outline, outlineThickness: options.outlineThickness || 0.06, castShadow: options.castShadow, receiveShadow: options.receiveShadow });
    this.root.add(group);
    return group;
  }

  addCollider (x, z, radius, breakable = null) {
    this.colliders.push({ x, z, radius, breakable });
  }

  addBreakables (positions, options) {
    const transforms = positions.map((position) => ({ position: [position.x, options.height / 2, position.z], rotation: [0, random(0, Math.PI), 0], scale: 1 }));
    const group = this.addInstanced(options.geometry, options.material, transforms, { outlineThickness: 0.04 });
    positions.forEach((position, index) => {
      const breakable = { index, position: new THREE.Vector3(position.x, 0, position.z), health: 2, alive: true, group, height: options.height, transform: transforms[index] };
      this.breakables.push(breakable);
      this.addCollider(position.x, position.z, options.radius, breakable);
    });
  }

  scatterInside (count, minRadius, maxRadius, spacing = 3) {
    const points = [];
    let attempts = 0;
    while (points.length < count && attempts < count * 30) {
      attempts += 1;
      const angle = random(0, Math.PI * 2);
      const radius = random(minRadius, maxRadius);
      const point = new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      if (point.distanceTo(new THREE.Vector3(0, 0, this.arenaRadius * 0.42)) < 5) {
        continue;
      }
      let blocked = false;
      for (const collider of this.colliders) {
        if (Math.hypot(collider.x - point.x, collider.z - point.z) < collider.radius + spacing) {
          blocked = true;
          break;
        }
      }
      for (const other of points) {
        if (other.distanceTo(point) < spacing) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        points.push(point);
      }
    }
    return points;
  }

  buildCity () {
    const radius = this.arenaRadius;
    const density = this.density;
    const sidewalk = new THREE.Mesh(cachedGeometry(`sidewalk-${radius}`, () => {
      const geometry = new THREE.RingGeometry(radius + 0.3, radius + 5, 48);
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    }), toonMaterial(0x8a8496));
    sidewalk.position.y = 0.03;
    this.root.add(sidewalk);

    const buildingGeometry = cachedGeometry('unit-box-base', () => {
      const geometry = new THREE.BoxGeometry(1, 1, 1);
      geometry.translate(0, 0.5, 0);
      return geometry;
    });
    const palette = [0xffb3a8, 0xa8d8ff, 0xffe39a, 0xc8b3ff, 0xa8ffcf, 0xffc8e8];
    const buildingCount = Math.round(28 * density);
    const buildings = ringTransforms(buildingCount, radius + 8, radius + 20, (x, z, angle, index) => ({
      position: [x, 0, z],
      rotation: [0, -angle, 0],
      scale: [random(6, 10), random(10, 30), random(6, 10)],
      color: palette[index % palette.length]
    }));
    this.addInstanced(buildingGeometry, toonMaterial(0xffffff, { map: makeWindowTexture() }), buildings, { outlineThickness: 0.03 });

    const shop = new THREE.Group();
    const shopDetail = new THREE.Group();
    addPart(shopDetail, boxGeometry(12, 7, 5), toonMaterial(0xf2e6d0), { position: [0, 3.5, 0], outlineThickness: 0.06 });
    addPart(shopDetail, boxGeometry(12.6, 0.5, 2.4), toonMaterial(0xe8262f), { position: [0, 4.4, 3.4], rotation: [0.25, 0, 0], outlineThickness: 0.05 });
    addPart(shopDetail, boxGeometry(3, 3.6, 0.3), toonMaterial(0x3a2a20), { position: [0, 1.8, 2.55], outline: false });
    addPart(shopDetail, boxGeometry(3.4, 2.2, 0.3), glowMaterial(0x9fe8ff), { position: [-3.8, 2.4, 2.55], outline: false });
    addPart(shopDetail, boxGeometry(3.4, 2.2, 0.3), glowMaterial(0x9fe8ff), { position: [3.8, 2.4, 2.55], outline: false });
    const sign = new THREE.Mesh(cachedGeometry('shop-sign', () => new THREE.PlaneGeometry(9, 1.8)), new THREE.MeshBasicMaterial({ map: makeLabelTexture('CT INTERNACIONAL', { background: '#c8202c', color: '#ffffff', width: 512, height: 100, fontSize: 58 }) }));
    sign.position.set(0, 6.1, 2.6);
    shopDetail.add(sign);
    const shopSimple = new THREE.Mesh(boxGeometry(12, 7, 5), toonMaterial(0xf2e6d0));
    shopSimple.position.y = 3.5;
    shop.add(makeLOD([{ object: shopDetail, distance: 0 }, { object: shopSimple, distance: 70 }]));
    shop.position.set(0, 0, -(radius + 4));
    this.root.add(shop);

    const lampTransforms = ringTransforms(Math.round(12 * density) + 4, radius - 1.5, radius - 1.5, (x, z) => ({ position: [x, 2.6, z] }));
    this.addInstanced(cylinderGeometry(0.12, 0.16, 5.2, 8), toonMaterial(0x2a2a33), lampTransforms, { outlineThickness: 0.04 });
    this.addInstanced(sphereGeometry(0.4), glowMaterial(0xfff1a0), lampTransforms.map((transform) => ({ position: [transform.position[0], 5.3, transform.position[2]] })), { outline: false });
    for (const transform of lampTransforms) {
      this.addCollider(transform.position[0], transform.position[2], 0.4);
    }

    const carColors = [0xe8262f, 0x20c4ff, 0xffd21f, 0x3bd16f, 0xff8a1f];
    const cars = this.scatterInside(5, radius * 0.55, radius - 5, 7).map((point, index) => ({ point, yaw: random(0, Math.PI), color: carColors[index % carColors.length] }));
    this.addInstanced(boxGeometry(2.2, 1, 4.2), toonMaterial(0xffffff), cars.map((car) => ({ position: [car.point.x, 0.75, car.point.z], rotation: [0, car.yaw, 0], color: car.color })), { outlineThickness: 0.05 });
    this.addInstanced(boxGeometry(1.9, 0.8, 2.2), toonMaterial(0xbfe6ff), cars.map((car) => ({ position: [car.point.x, 1.6, car.point.z], rotation: [0, car.yaw, 0] })), { outlineThickness: 0.04 });
    for (const car of cars) {
      this.addCollider(car.point.x, car.point.z, 2.1);
    }

    const crates = this.scatterInside(Math.round(8 * density) + 2, 5, radius - 4, 4);
    this.addBreakables(crates, { geometry: boxGeometry(1.3, 1.3, 1.3), material: toonMaterial(0xffffff, { map: makePatternTexture('plaid', 0xb07a3a) }), height: 1.3, radius: 0.85 });

    const scenery = this.scenery;
    scenery.streetProps(radius, density);
    scenery.crosswalks(radius);
    const innerPalms = scenery.count(6);
    const palmPoints = [];
    for (let index = 0; index < innerPalms; index += 1) {
      const angle = (index / innerPalms) * Math.PI * 2 + 0.4;
      const fromShop = Math.abs(Math.atan2(Math.sin(angle + Math.PI / 2), Math.cos(angle + Math.PI / 2)));
      if (fromShop < 0.75) {
        continue;
      }
      palmPoints.push({ x: Math.cos(angle) * (radius - 4.5), z: Math.sin(angle) * (radius - 4.5) });
    }
    for (const point of palmPoints) {
      this.addCollider(point.x, point.z, 0.6);
    }
    const outerPalms = [];
    for (let index = 0; index < scenery.count(16); index += 1) {
      const angle = (index / scenery.count(16)) * Math.PI * 2;
      const fromShop = Math.abs(Math.atan2(Math.sin(angle + Math.PI / 2), Math.cos(angle + Math.PI / 2)));
      if (fromShop < 0.3) {
        continue;
      }
      outerPalms.push({ x: Math.cos(angle) * (radius + 3.2), z: Math.sin(angle) * (radius + 3.2) });
    }
    scenery.palms(palmPoints.concat(outerPalms));
    scenery.billboard(-radius * 0.55, -(radius + 6), 0.5, 'EN MI LOCAL SÍ JALABA', ['#ffd21f', '#2a1a4a', '#ffffff']);
    scenery.billboard(radius * 0.55, -(radius + 6), -0.5, 'NO DEPLOY EN VIERNES', ['#7a4aff', '#ffffff', '#2a1a4a']);
    scenery.skyline(scenery.count(30), radius + 45, radius + 80, [0xa8c8ff, 0xc8b8ff, 0xffd8c8, 0xb8e8ff, 0xe8d8ff], [16, 50]);
    scenery.turbines(6, radius + 70, radius + 105);
    scenery.mountains(16, 160, 210, 0x9aa0d8, 0xbfc4f0, [24, 46]);
    scenery.cacti([{ x: radius + 26, z: 8 }, { x: -radius - 24, z: -10 }, { x: 12, z: radius + 25 }, { x: -18, z: radius + 27 }]);
    scenery.grass(radius + 5.5, radius + 7.5, 180);
  }

  buildForest () {
    const radius = this.arenaRadius;
    const density = this.density;
    const trees = ringTransforms(Math.round(64 * density), radius + 2, radius + 22, (x, z) => ({ x, z, scale: random(0.8, 1.5) }));
    const inner = this.scatterInside(6, 8, radius - 6, 6).map((point) => ({ x: point.x, z: point.z, scale: random(0.9, 1.2), inner: true }));
    const allTrees = trees.concat(inner);
    this.addInstanced(cylinderGeometry(0.35, 0.5, 3, 8), toonMaterial(0x6b4226), allTrees.map((tree) => ({ position: [tree.x, 1.5 * tree.scale, tree.z], scale: tree.scale })), { outlineThickness: 0.05 });
    const greens = [0x2f9e3e, 0x3bb24c, 0x268a36];
    this.addInstanced(coneGeometry(2.4, 3.6, 9), toonMaterial(0xffffff), allTrees.map((tree, index) => ({ position: [tree.x, 4.2 * tree.scale, tree.z], scale: tree.scale, color: greens[index % 3] })), { outlineThickness: 0.06 });
    this.addInstanced(coneGeometry(1.8, 2.8, 9), toonMaterial(0xffffff), allTrees.map((tree, index) => ({ position: [tree.x, 5.9 * tree.scale, tree.z], scale: tree.scale, color: greens[(index + 1) % 3] })), { outlineThickness: 0.06 });
    for (const tree of inner) {
      this.addCollider(tree.x, tree.z, 0.8);
    }

    const mushrooms = this.scatterInside(5, 6, radius - 4, 6);
    this.addInstanced(cylinderGeometry(0.4, 0.55, 2, 10), toonMaterial(0xf4eedd), mushrooms.map((point) => ({ position: [point.x, 1, point.z] })), { outlineThickness: 0.04 });
    this.addInstanced(cachedGeometry('mushroom-cap', () => new THREE.SphereGeometry(1.5, segments(14), segments(8), 0, Math.PI * 2, 0, Math.PI / 2)), toonMaterial(0xe8262f), mushrooms.map((point) => ({ position: [point.x, 1.9, point.z], scale: [1, 0.8, 1] })), { outlineThickness: 0.05 });
    for (const point of mushrooms) {
      this.addCollider(point.x, point.z, 0.8);
    }

    const stoneMaterial = toonMaterial(0xffffff, { map: makePatternTexture('stone', 0x9a9a8a) });
    const ruinPlatforms = [{ x: -radius * 0.45, z: -radius * 0.35 }, { x: radius * 0.45, z: -radius * 0.25 }];
    for (const ruin of ruinPlatforms) {
      const mesh = new THREE.Mesh(cylinderGeometry(3.4, 3.8, 1.2, 14), stoneMaterial);
      mesh.position.set(ruin.x, 0.6, ruin.z);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.platforms.push({ x: ruin.x, z: ruin.z, radius: 3.4, top: 1.2 });
      const pillars = [];
      for (let index = 0; index < 4; index += 1) {
        const angle = (index / 4) * Math.PI * 2 + 0.4;
        pillars.push({ position: [ruin.x + Math.cos(angle) * 4.6, 2, ruin.z + Math.sin(angle) * 4.6], scale: [1, random(0.6, 1.3), 1] });
      }
      this.addInstanced(cylinderGeometry(0.5, 0.6, 4, 10), stoneMaterial, pillars, { outlineThickness: 0.05 });
      for (const pillar of pillars) {
        this.addCollider(pillar.position[0], pillar.position[2], 0.7);
      }
    }

    const rocks = this.scatterInside(Math.round(8 * density), 6, radius - 2, 4);
    this.addInstanced(cachedGeometry('dodeca-1', () => new THREE.DodecahedronGeometry(1, 0)), stoneMaterial, rocks.map((point) => ({ position: [point.x, 0.4, point.z], scale: random(0.5, 1), rotation: [random(0, 3), random(0, 3), 0] })), { outlineThickness: 0.05 });

    const barrels = this.scatterInside(Math.round(7 * density) + 2, 6, radius - 4, 4);
    this.addBreakables(barrels, { geometry: cylinderGeometry(0.6, 0.6, 1.3, 12), material: toonMaterial(0x8a5a2c), height: 1.3, radius: 0.75 });

    this.buildSpikes(this.scatterInside(9, 6, radius - 5, 5));

    const scenery = this.scenery;
    const broad = [];
    for (let index = 0; index < scenery.count(30); index += 1) {
      const angle = random(0, Math.PI * 2);
      const distance = random(radius + 3, radius + 18);
      broad.push({ x: Math.cos(angle) * distance, z: Math.sin(angle) * distance });
    }
    scenery.trees(broad, 'broad');
    scenery.bushes(this.scatterInside(scenery.count(8), 6, radius - 2, 4), [0x4fae44, 0x3f9a3a, 0x63c24e]);
    scenery.grass(3, radius + 2, 420);
    scenery.flowers(3, radius, 140);
    scenery.mountains(14, 150, 200, 0x7fa0c8, 0xeef4ff, [40, 75]);
  }

  buildSpikes (points) {
    const conesPerTile = 5;
    const tileGeometry = boxGeometry(2.6, 0.1, 2.6);
    this.addInstanced(tileGeometry, toonMaterial(0x4a3a2a), points.map((point) => ({ position: [point.x, 0.05, point.z] })), { outline: false });
    const spikeGeometry = coneGeometry(0.22, 0.9, 6);
    const spikeMesh = new THREE.InstancedMesh(spikeGeometry, toonMaterial(0xd8dce6), points.length * conesPerTile);
    spikeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    spikeMesh.castShadow = false;
    spikeMesh.frustumCulled = false;
    this.root.add(spikeMesh);
    this.spikeMesh = spikeMesh;
    this.spikeTiles = points.map((point, index) => ({
      position: point,
      phase: index * 0.47,
      offsets: [[0, 0], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]],
      raised: false,
      height: -0.6
    }));
  }

  buildMountain (level) {
    const radius = this.arenaRadius;
    const density = this.density;
    const peaks = ringTransforms(14, 55, 95, (x, z) => ({ x, z, scale: random(14, 26) }));
    this.addInstanced(coneGeometry(1, 1.4, 7), toonMaterial(0x4a5068), peaks.map((peak) => ({ position: [peak.x, peak.scale * 0.6, peak.z], scale: peak.scale })), { outline: false });
    this.addInstanced(coneGeometry(0.42, 0.6, 7), toonMaterial(0xf0f4ff), peaks.map((peak) => ({ position: [peak.x, peak.scale * 1.12, peak.z], scale: peak.scale })), { outline: false });

    const stoneMaterial = toonMaterial(0xffffff, { map: makePatternTexture('stone', 0x7a7f8c) });
    const boulders = ringTransforms(Math.round(26 * Math.max(0.7, density)), radius + 1.5, radius + 3, (x, z) => ({ x, z, scale: random(2.2, 4) }));
    this.addInstanced(cachedGeometry('dodeca-1', () => new THREE.DodecahedronGeometry(1, 0)), stoneMaterial, boulders.map((boulder) => ({ position: [boulder.x, boulder.scale * 0.6, boulder.z], scale: boulder.scale, rotation: [random(0, 3), random(0, 3), 0] })), { outlineThickness: 0.04 });

    const pines = ringTransforms(Math.round(34 * density), radius + 6, radius + 24, (x, z) => ({ x, z, scale: random(0.8, 1.4) }));
    this.addInstanced(coneGeometry(1.6, 5, 7), toonMaterial(0x1f4a3a), pines.map((pine) => ({ position: [pine.x, 2.5 * pine.scale, pine.z], scale: pine.scale })), { outlineThickness: 0.05 });

    const crystals = this.scatterInside(Math.round(7 * density) + 2, 6, radius - 3, 5);
    this.addInstanced(coneGeometry(0.5, 2.4, 5), glowMaterial(0x9ad8ff), crystals.map((point) => ({ position: [point.x, 1.1, point.z], rotation: [random(-0.3, 0.3), 0, random(-0.3, 0.3)] })), { outlineThickness: 0.03 });
    for (const point of crystals) {
      this.addCollider(point.x, point.z, 0.6);
    }

    const clouds = ringTransforms(Math.round(16 * density) + 4, 20, 70, (x, z) => ({ position: [x, random(24, 34), z], scale: [random(8, 14), random(2, 3.5), random(5, 9)] }));
    this.addInstanced(sphereGeometry(1), toonMaterial(0x2a3048), clouds, { outline: false });

    const crates = this.scatterInside(Math.round(6 * density) + 2, 6, radius - 4, 4);
    this.addBreakables(crates, { geometry: boxGeometry(1.3, 1.3, 1.3), material: toonMaterial(0xffffff, { map: makePatternTexture('plaid', 0x8a6a3a) }), height: 1.3, radius: 0.85 });

    const scenery = this.scenery;
    const pinePoints = [];
    for (let index = 0; index < scenery.count(22); index += 1) {
      const angle = random(0, Math.PI * 2);
      const distance = random(radius + 4, radius + 16);
      pinePoints.push({ x: Math.cos(angle) * distance, z: Math.sin(angle) * distance });
    }
    scenery.trees(pinePoints, 'pine');
    scenery.rocks(this.scatterInside(scenery.count(6), 8, radius - 3, 5), 0x7a7f8c);
    scenery.grass(4, radius, 160, [0x7a9a6a, 0x8aa87a]);
    scenery.mountains(12, 140, 190, 0x5a6488, 0xe8eeff, [55, 90]);
  }

  buildChaos () {
    const checker = makeGroundTexture('chaos', 0xf2f2f2, [3, 3]);
    const topMaterial = toonMaterial(0xffffff, { map: checker });
    const rockMaterial = toonMaterial(0x6a2fa8);
    const definitions = [{ x: 0, z: 0, radius: 13, top: 0 }];
    for (let index = 0; index < 5; index += 1) {
      const angle = (index / 5) * Math.PI * 2 + Math.PI / 2;
      definitions.push({ x: Math.cos(angle) * 22.5, z: Math.sin(angle) * 22.5, radius: 6, top: index % 2 === 1 ? 1.4 : 0 });
    }
    for (const platform of definitions) {
      const mesh = new THREE.Mesh(cylinderGeometry(platform.radius, platform.radius * 0.9, 1.2, 28), [toonMaterial(0x9a4af0), topMaterial, topMaterial]);
      mesh.position.set(platform.x, platform.top - 0.6, platform.z);
      mesh.receiveShadow = true;
      this.root.add(mesh);
      addPart(this.root, coneGeometry(platform.radius * 0.88, platform.radius * 1.4, 10), rockMaterial, { position: [platform.x, platform.top - 1.2 - platform.radius * 0.7, platform.z], rotation: [Math.PI, 0, 0], outlineThickness: 0.08 });
      const rim = new THREE.Mesh(cachedGeometry(`rim-${platform.radius}`, () => new THREE.TorusGeometry(platform.radius, 0.12, 6, segments(40))), glowMaterial(0xff4fd8));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(platform.x, platform.top + 0.02, platform.z);
      this.root.add(rim);
      this.platforms.push(platform);
    }

    const decor = new THREE.Group();
    const cubes = [];
    for (let index = 0; index < Math.round(40 * this.density); index += 1) {
      const angle = random(0, Math.PI * 2);
      const distance = random(32, 80);
      cubes.push({ position: [Math.cos(angle) * distance, random(-25, 30), Math.sin(angle) * distance], rotation: [random(0, 3), random(0, 3), random(0, 3)], scale: random(1, 4), color: [0xff4fd8, 0x20e8ff, 0xffd21f, 0x7a2fff][index % 4] });
    }
    const cubeGroup = createInstanced(boxGeometry(1, 1, 1), toonMaterial(0xffffff), cubes, { outline: areOutlinesEnabled(), outlineThickness: 0.05 });
    decor.add(cubeGroup);
    const rings = [];
    for (let index = 0; index < 8; index += 1) {
      const angle = random(0, Math.PI * 2);
      rings.push({ position: [Math.cos(angle) * random(36, 60), random(4, 26), Math.sin(angle) * random(36, 60)], rotation: [random(0, 3), random(0, 3), 0], scale: random(2, 5) });
    }
    decor.add(createInstanced(cachedGeometry('neon-ring', () => new THREE.TorusGeometry(1, 0.12, 6, segments(24))), glowMaterial(0x20e8ff), rings, { outline: false }));
    this.root.add(decor);
    this.decorSpin = decor;

    const clockDetail = new THREE.Group();
    addPart(clockDetail, cachedGeometry('clock-face', () => new THREE.CylinderGeometry(9, 9, 0.6, segments(32))), toonMaterial(0xfff6e0), { rotation: [Math.PI / 2, 0, 0], outlineThickness: 0.1 });
    for (let tick = 0; tick < 12; tick += 1) {
      const angle = (tick / 12) * Math.PI * 2;
      addPart(clockDetail, boxGeometry(0.5, 1.4, 0.3), toonMaterial(0x0b0710), { position: [Math.sin(angle) * 7.5, Math.cos(angle) * 7.5, 0.45], rotation: [0, 0, -angle], outline: false });
    }
    const hourHand = addPart(clockDetail, boxGeometry(0.6, 5, 0.3), toonMaterial(0xe8262f), { position: [0, 2.5, 0.6], outline: false });
    const clockSimple = new THREE.Mesh(cachedGeometry('clock-face', () => new THREE.CylinderGeometry(9, 9, 0.6, segments(32))), toonMaterial(0xfff6e0));
    clockSimple.rotation.x = Math.PI / 2;
    const clock = makeLOD([{ object: clockDetail, distance: 0 }, { object: clockSimple, distance: 90 }]);
    clock.position.set(-30, 18, -55);
    clock.rotation.y = 0.5;
    this.root.add(clock);
    this.clockHand = hourHand;

    const portalPairs = [[1, 3], [2, 4]];
    portalPairs.forEach((pair, pairIndex) => {
      const hubAngleA = Math.atan2(definitions[pair[0]].z, definitions[pair[0]].x) + 0.35;
      const hubPoint = new THREE.Vector3(Math.cos(hubAngleA) * 10.5, 0, Math.sin(hubAngleA) * 10.5);
      const satellite = definitions[pair[1]];
      const satellitePoint = new THREE.Vector3(satellite.x, satellite.top, satellite.z);
      const portalA = this.createPortal(hubPoint, pairIndex === 0 ? 0x20e8ff : 0xff9a1f);
      const portalB = this.createPortal(satellitePoint, pairIndex === 0 ? 0x20e8ff : 0xff9a1f);
      portalA.target = portalB;
      portalB.target = portalA;
    });

    const crates = [];
    for (let index = 0; index < 5; index += 1) {
      const angle = (index / 5) * Math.PI * 2 + 0.6;
      crates.push(new THREE.Vector3(Math.cos(angle) * 8, 0, Math.sin(angle) * 8));
    }
    this.addBreakables(crates, { geometry: boxGeometry(1.3, 1.3, 1.3), material: toonMaterial(0xffffff, { map: makePatternTexture('checker', 0xffd21f, 0x7a2fff) }), height: 1.3, radius: 0.85 });
  }

  createPortal (position, color) {
    const group = new THREE.Group();
    addPart(group, cachedGeometry('portal-ring', () => new THREE.TorusGeometry(1.3, 0.2, 8, segments(28))), glowMaterial(color), { position: [0, 1.5, 0], outline: false });
    addPart(group, cachedGeometry('portal-disc', () => new THREE.CircleGeometry(1.15, segments(24))), glowMaterial(color, 0.45, true), { position: [0, 1.5, 0], outline: false, castShadow: false });
    group.position.copy(position);
    this.root.add(group);
    const portal = { group, position: position.clone(), target: null, cooldown: 0 };
    this.portals.push(portal);
    return portal;
  }

  buildHill (level) {
    const radius = this.arenaRadius;
    const density = this.density;
    const stoneMaterial = toonMaterial(0xffffff, { map: makePatternTexture('stone', 0x6a5444) });
    const rocks = ringTransforms(Math.round(30 * Math.max(0.7, density)), radius + 1.2, radius + 3, (x, z) => ({ x, z, scale: random(1.6, 3.2) }));
    this.addInstanced(cachedGeometry('dodeca-1', () => new THREE.DodecahedronGeometry(1, 0)), stoneMaterial, rocks.map((rock) => ({ position: [rock.x, rock.scale * 0.5, rock.z], scale: rock.scale, rotation: [random(0, 3), random(0, 3), 0] })), { outlineThickness: 0.04 });

    const slope = new THREE.Mesh(cachedGeometry('hill-slope', () => new THREE.CylinderGeometry(radius + 70, radius + 160, 60, 40, 1, true)), toonMaterial(0x5a4232));
    slope.position.y = -30.2;
    this.root.add(slope);

    const towerMaterial = toonMaterial(0xffffff, { map: makePatternTexture('armor', 0xe8262f, 0xffffff) });
    for (let index = 0; index < 6; index += 1) {
      const angle = (index / 6) * Math.PI * 2 + 0.3;
      const distance = radius + random(6, 14);
      const detail = new THREE.Group();
      addPart(detail, boxGeometry(1.2, 22, 1.2), towerMaterial, { position: [0, 11, 0], outlineThickness: 0.05 });
      for (let bar = 0; bar < 5; bar += 1) {
        addPart(detail, boxGeometry(2.6, 0.25, 0.25), toonMaterial(0xdddddd), { position: [0, 4 + bar * 4, 0], outline: false });
      }
      const beacon = addPart(detail, sphereGeometry(0.5), glowMaterial(0xff2020), { position: [0, 22.6, 0], outline: false });
      beacon.userData.beacon = true;
      const simple = new THREE.Mesh(boxGeometry(1.2, 22, 1.2), toonMaterial(0xe8262f));
      simple.position.y = 11;
      const lod = makeLOD([{ object: detail, distance: 0 }, { object: simple, distance: 75 }]);
      lod.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
      this.root.add(lod);
    }

    const lights = [];
    for (let index = 0; index < Math.round(220 * density); index += 1) {
      const angle = random(0, Math.PI * 2);
      const distance = random(radius + 80, radius + 170);
      lights.push({ position: [Math.cos(angle) * distance, random(-58, -50), Math.sin(angle) * distance], scale: random(0.6, 1.6), color: [0xfff1a0, 0xffb347, 0xffffff][index % 3] });
    }
    this.addInstanced(boxGeometry(1, 1, 1), glowMaterial(0xffffff), lights, { outline: false });

    const sage = buildSage(this.engine);
    sage.root.scale.setScalar(9);
    sage.root.position.set(34, 22, -78);
    sage.root.rotation.y = -0.4;
    this.root.add(sage.root);
    this.skySage = sage;
    this.skySageAnim = { state: 'victory', progress: 0, pose: null, combo: 0, moveRatio: 0, runPhase: 0, clock: 0, verticalVelocity: 0 };

    const bushes = this.scatterInside(Math.round(10 * density), 6, radius - 2, 4);
    this.addInstanced(sphereGeometry(1), toonMaterial(0x4a6a2a), bushes.map((point) => ({ position: [point.x, 0.4, point.z], scale: [random(0.8, 1.4), 0.7, random(0.8, 1.4)] })), { outlineThickness: 0.05 });

    const crates = this.scatterInside(Math.round(6 * density) + 2, 6, radius - 4, 4);
    this.addBreakables(crates, { geometry: boxGeometry(1.3, 1.3, 1.3), material: toonMaterial(0xffffff, { map: makePatternTexture('plaid', 0x9a6a3a) }), height: 1.3, radius: 0.85 });

    const scenery = this.scenery;
    const cactusPoints = this.scatterInside(scenery.count(5), 7, radius - 3, 6);
    for (const point of cactusPoints) {
      this.addCollider(point.x, point.z, 0.7);
    }
    const outerCacti = [];
    for (let index = 0; index < scenery.count(14); index += 1) {
      const angle = random(0, Math.PI * 2);
      outerCacti.push({ x: Math.cos(angle) * random(radius + 4, radius + 12), z: Math.sin(angle) * random(radius + 4, radius + 12) });
    }
    scenery.cacti(cactusPoints.concat(outerCacti));
    scenery.bushes(this.scatterInside(scenery.count(6), 6, radius - 2, 4), [0x8a9a4a, 0x6a7a3a, 0x9aa85a]);
    scenery.grass(3, radius + 3, 220, [0xb8a858, 0x9a9a4a]);
    scenery.flowers(4, radius, 50, [0xffd21f, 0xff8a5a]);
    scenery.mountains(14, 170, 220, 0x9a88c8, 0xc8b8e8, [30, 55]);
  }

  buildRain () {
    const count = this.engine.quality.rain;
    const mesh = new THREE.InstancedMesh(boxGeometry(0.035, 1.1, 0.035), new THREE.MeshBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.45, depthWrite: false }), count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    const drops = [];
    for (let index = 0; index < count; index += 1) {
      drops.push(new THREE.Vector3(random(-22, 22), random(0, 22), random(-22, 22)));
    }
    this.rain = { mesh, drops };
  }

  buildSageNpc () {
    const sage = buildSage(this.engine);
    const position = new THREE.Vector3(4.5, this.hasBaseGround ? 0 : 0, this.hasBaseGround ? this.arenaRadius * 0.42 - 3 : 3);
    sage.root.position.copy(position);
    sage.root.rotation.y = -2.4;
    this.root.add(sage.root);
    this.sage = sage;
    this.sageAnim = { state: 'idle', progress: 0, pose: null, combo: 0, moveRatio: 0, runPhase: 0, clock: 0, verticalVelocity: 0 };
    this.addCollider(position.x, position.z, 0.8);
  }

  placeTokens (count) {
    const points = [];
    if (this.hasBaseGround) {
      for (const platform of this.platforms) {
        points.push(new THREE.Vector3(platform.x, platform.top, platform.z));
      }
      for (const point of this.scatterInside(Math.max(0, count - points.length), 6, this.arenaRadius - 3, 5)) {
        points.push(point);
      }
    } else {
      this.platforms.slice(1).forEach((platform, index) => {
        points.push(new THREE.Vector3(platform.x, platform.top, platform.z));
        if (index < count - 5) {
          points.push(new THREE.Vector3(platform.x + 2.5, platform.top, platform.z + 1.5));
        }
      });
      while (points.length < count) {
        const angle = random(0, Math.PI * 2);
        points.push(new THREE.Vector3(Math.cos(angle) * 9, 0, Math.sin(angle) * 9));
      }
    }
    for (const point of points.slice(0, count)) {
      this.spawnPickup('token', point, { permanent: true });
    }
  }

  createPickupMesh (type) {
    const group = new THREE.Group();
    if (type === 'health') {
      addPart(group, cachedGeometry('taco-shell', () => new THREE.CylinderGeometry(0.55, 0.55, 0.32, segments(14), 1, false, 0, Math.PI)), toonMaterial(0xf2c14e), { rotation: [0, 0, Math.PI / 2], outlineThickness: 0.03 });
      addPart(group, sphereGeometry(0.18), toonMaterial(0x3bd16f), { position: [0, 0.32, 0.05], scale: [2.2, 0.7, 0.6], outline: false });
      addPart(group, sphereGeometry(0.12), toonMaterial(0xe8262f), { position: [0.15, 0.4, 0.05], outline: false });
    } else if (type === 'energy') {
      addPart(group, cylinderGeometry(0.3, 0.24, 0.55, 12), toonMaterial(0xfff6e0), { outlineThickness: 0.03 });
      addPart(group, cylinderGeometry(0.27, 0.27, 0.05, 12), toonMaterial(0x5a2e12), { position: [0, 0.27, 0], outline: false });
      addPart(group, cachedGeometry('cup-handle', () => new THREE.TorusGeometry(0.13, 0.04, 6, segments(10))), toonMaterial(0xfff6e0), { position: [0.33, 0, 0], outline: false });
      addPart(group, sphereGeometry(0.5), glowMaterial(0x20c4ff, 0.25, true), { outline: false, castShadow: false });
    } else {
      const coinTexture = makeLabelTexture('404', { background: '#ffd21f', color: '#0b0710', width: 128, height: 128, fontSize: 52 });
      const coin = new THREE.Mesh(cylinderGeometry(0.6, 0.6, 0.14, 20), [toonMaterial(0xd9a521), new THREE.MeshBasicMaterial({ map: coinTexture }), new THREE.MeshBasicMaterial({ map: coinTexture })]);
      coin.rotation.x = Math.PI / 2;
      group.add(coin);
      addPart(group, sphereGeometry(0.9), glowMaterial(0xffd21f, 0.2, true), { outline: false, castShadow: false });
    }
    return group;
  }

  spawnPickup (type, position, options = {}) {
    if (!this.root) {
      return;
    }
    const mesh = this.createPickupMesh(type);
    const ground = this.getGroundHeight(position.x, position.z, position.y + 1);
    const baseY = (ground === -Infinity ? position.y : ground) + 0.9;
    mesh.position.set(position.x, baseY, position.z);
    this.root.add(mesh);
    this.pickups.push({ type, mesh, baseY, life: options.permanent ? Infinity : 14, phase: Math.random() * 6 });
  }

  getGroundHeight (x, z, y) {
    let best = -Infinity;
    if (this.hasBaseGround) {
      const limit = this.arenaRadius + 60;
      if (x * x + z * z <= limit * limit) {
        best = 0;
      }
    }
    for (const platform of this.platforms) {
      const deltaX = x - platform.x;
      const deltaZ = z - platform.z;
      if (deltaX * deltaX + deltaZ * deltaZ <= platform.radius * platform.radius && platform.top <= y + 0.7 && platform.top > best) {
        best = platform.top;
      }
    }
    return best;
  }

  constrain (fighter) {
    const position = fighter.position;
    if (this.hasBaseGround) {
      const limit = this.arenaRadius - fighter.radius;
      const distance = Math.hypot(position.x, position.z);
      if (distance > limit) {
        position.x *= limit / distance;
        position.z *= limit / distance;
      }
    } else {
      const distance = Math.hypot(position.x, position.z);
      if (distance > 45) {
        position.x *= 45 / distance;
        position.z *= 45 / distance;
      }
    }
    for (const collider of this.colliders) {
      if (collider.breakable && !collider.breakable.alive) {
        continue;
      }
      const deltaX = position.x - collider.x;
      const deltaZ = position.z - collider.z;
      const minimum = collider.radius + fighter.radius * 0.8;
      const distanceSquared = deltaX * deltaX + deltaZ * deltaZ;
      if (distanceSquared < minimum * minimum && position.y < 3) {
        const distance = Math.sqrt(distanceSquared) || 0.001;
        position.x = collider.x + (deltaX / distance) * minimum;
        position.z = collider.z + (deltaZ / distance) * minimum;
      }
    }
  }

  onFall (fighter) {
    const engine = this.engine;
    if (fighter.team === 'enemy') {
      if (fighter.alive) {
        engine.combat.kill(fighter, null);
      }
      fighter.removeTimer = 0;
      return;
    }
    const safe = fighter.lastSafePosition.clone();
    let host = null;
    for (const platform of this.platforms) {
      if (Math.hypot(safe.x - platform.x, safe.z - platform.z) <= platform.radius) {
        host = platform;
      }
    }
    if (host) {
      const toCenter = new THREE.Vector3(host.x - safe.x, 0, host.z - safe.z);
      if (toCenter.length() > 1.5) {
        safe.addScaledVector(toCenter.normalize(), 1.5);
      }
    } else if (!this.hasBaseGround) {
      safe.set(0, 0, 4);
    }
    fighter.position.set(safe.x, safe.y + 3, safe.z);
    fighter.velocity.set(0, 0, 0);
    fighter.knockback.set(0, 0, 0);
    fighter.verticalVelocity = 0;
    fighter.leaping = false;
    fighter.pendingSlam = null;
    fighter.dodge = null;
    fighter.dashInfo = null;
    fighter.setState('idle');
    engine.ui.popupWord(tempVector.copy(fighter.position).setY(fighter.position.y + 2), '¡AL VACÍO!', { big: true });
    engine.audio.play('fall');
    engine.combat.dealDamage(fighter, fighter.maxHealth * 0.12 * fighter.defense, null, { ignoreInvulnerable: true, knockback: 0 });
    fighter.invulnerable = 1.5;
  }

  setBreakableVisible (breakable, visible) {
    const transform = breakable.transform;
    helper.position.set(transform.position[0], transform.position[1], transform.position[2]);
    helper.rotation.set(transform.rotation[0], transform.rotation[1], transform.rotation[2]);
    helper.scale.setScalar(visible ? 1 : 0.0001);
    helper.updateMatrix();
    const mesh = breakable.group.userData.mesh;
    mesh.setMatrixAt(breakable.index, helper.matrix);
    mesh.instanceMatrix.needsUpdate = true;
    const outline = breakable.group.userData.outline;
    if (outline) {
      outline.setMatrixAt(breakable.index, helper.matrix);
      outline.instanceMatrix.needsUpdate = true;
    }
  }

  damageBreakable (breakable) {
    const engine = this.engine;
    breakable.health -= 1;
    const point = tempVector.copy(breakable.position).setY(breakable.height * 0.6);
    engine.effects.burst(point, { count: 10, color: [0xb07a3a, 0xd8b07a], speed: 6, life: 0.5, size: 1, upward: 1 });
    engine.audio.play('wood');
    if (breakable.health <= 0) {
      breakable.alive = false;
      this.setBreakableVisible(breakable, false);
      engine.ui.popupWord(point, '¡CRACK!', { small: true });
      const roll = Math.random();
      if (roll < 0.35) {
        this.spawnPickup('health', breakable.position);
      } else if (roll < 0.75) {
        this.spawnPickup('energy', breakable.position);
      }
    }
  }

  hitBreakables (position, forward, range, arc) {
    let count = 0;
    for (const breakable of this.breakables) {
      if (!breakable.alive) {
        continue;
      }
      const deltaX = breakable.position.x - position.x;
      const deltaZ = breakable.position.z - position.z;
      const distance = Math.hypot(deltaX, deltaZ);
      if (distance - 0.7 > range) {
        continue;
      }
      if (distance > 0.8) {
        const dot = (deltaX * forward.x + deltaZ * forward.z) / distance;
        if (Math.acos(Math.max(-1, Math.min(1, dot))) > arc) {
          continue;
        }
      }
      this.damageBreakable(breakable);
      count += 1;
    }
    return count;
  }

  hitBreakablesInRadius (center, radius) {
    for (const breakable of this.breakables) {
      if (breakable.alive && Math.hypot(breakable.position.x - center.x, breakable.position.z - center.z) < radius + 0.7) {
        breakable.health = 1;
        this.damageBreakable(breakable);
      }
    }
  }

  randomPointNear (position, radius, minRadius = 0) {
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const angle = random(0, Math.PI * 2);
      const distance = random(minRadius, radius);
      const x = position.x + Math.cos(angle) * distance;
      const z = position.z + Math.sin(angle) * distance;
      if (this.hasBaseGround && Math.hypot(x, z) > this.arenaRadius - 2) {
        continue;
      }
      const ground = this.getGroundHeight(x, z, 50);
      if (ground !== -Infinity) {
        return new THREE.Vector3(x, ground, z);
      }
    }
    return new THREE.Vector3(0, this.hasBaseGround ? 0 : this.platforms[0].top, 0);
  }

  enemySpawnPoint (flying) {
    const player = this.engine.combat.player;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      let point;
      if (this.hasBaseGround) {
        const angle = random(0, Math.PI * 2);
        const distance = random(this.arenaRadius * 0.5, this.arenaRadius * 0.85);
        point = new THREE.Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
      } else if (flying) {
        const platform = this.platforms[Math.floor(random(0, this.platforms.length))];
        point = new THREE.Vector3(platform.x + random(-3, 3), platform.top, platform.z + random(-3, 3));
      } else {
        const hub = this.platforms[0];
        const angle = random(0, Math.PI * 2);
        const distance = random(4, hub.radius - 1.5);
        point = new THREE.Vector3(hub.x + Math.cos(angle) * distance, hub.top, hub.z + Math.sin(angle) * distance);
      }
      if (!player || point.distanceTo(player.position) > 7) {
        point.y = Math.max(0, this.getGroundHeight(point.x, point.z, 50));
        return point;
      }
    }
    return new THREE.Vector3(0, 0, -this.arenaRadius * 0.5);
  }

  startWave (waveIndex) {
    const engine = this.engine;
    const wave = this.level.waves[waveIndex];
    this.waveIndex = waveIndex;
    this.state = 'wave';
    engine.ui.banner(`OLEADA ${waveIndex + 1}`, wave.objective);
    engine.ui.setObjective(wave.objective);
    engine.audio.play('wave');
    let delay = 0.6;
    for (const group of wave.enemies) {
      for (let count = 0; count < group.count; count += 1) {
        this.spawnQueue.push({ type: group.type, delay });
        delay += 0.45;
      }
    }
  }

  startBoss () {
    const engine = this.engine;
    const bossDefinition = BOSSES[this.level.boss];
    this.state = 'bossIntro';
    this.stateTimer = 2.6;
    engine.ui.setObjective(`Derrota a ${bossDefinition.name}`);
    const position = this.hasBaseGround ? new THREE.Vector3(0, 0, -this.arenaRadius * 0.35) : new THREE.Vector3(0, 0, -6);
    const boss = engine.enemies.spawnBoss(this.level.boss, position);
    const player = engine.combat.player;
    if (player) {
      boss.faceTowards(player.position);
    }
    boss.attackTimer = 3.4;
    engine.ui.banner('¡JEFE!', `${bossDefinition.name}: ${bossDefinition.title}`);
    engine.ui.showBoss(bossDefinition.name, bossDefinition.phases.length);
    engine.camera.cinematic(boss, 2.4);
    engine.audio.play('roar');
    engine.audio.setMusicIntensity(2);
    engine.speak(bossDefinition.intro, 0.6);
    engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), bossDefinition.intro, { big: true });
    engine.effects.ring(position, { color: 0xb24bff, to: 8, duration: 0.8 });
    if (this.level.boss === 'lordDeploy' && player) {
      const playerId = player.character.id;
      engine.combat.schedule(2.6, () => {
        if (!player.alive) {
          return;
        }
        if (playerId === 'azul1') {
          player.setState('scared', 0.9);
          engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.6), '¡N-NO ME REGAÑE, ESTOY TRABAJANDO!', { big: true });
          engine.speak('No me regañe, estoy trabajando.', player.character.voicePitch);
        } else if (playerId === 'telefono') {
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), 'GRABRIEL, DESPIERTA. ESTÁS EN HORARIO LABORAL', { big: true });
        } else if (playerId === 'mini') {
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), 'RAÚL, NI TE VI. Y CUIDA ESA BOCA', { big: true });
        } else if (playerId === 'gorro') {
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), 'TATA, DEJA DE MANDAR MEMES AL GRUPO DE LA OFICINA', { big: true });
        } else if (playerId === 'tanque') {
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), 'MINIVAN, TANTOS AÑOS Y NI UN TICKET CERRADO', { big: true });
        } else if (playerId === 'espia') {
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), 'GERRY, DEJA DE VER ANIME EN HORAS DE TRABAJO', { big: true });
        } else if (playerId === 'vaquero') {
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), 'RAMIRO... TÚ Y TU BOTA, REPORTADOS', { big: true });
        } else if (playerId === 'dorado') {
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), 'JOSELUIKI... A TI SÍ TE QUIERO. PERO IGUAL TE REPORTO.', { big: true });
        } else if (playerId === 'azul2') {
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), '¿ABRAHAM? ¿TÚ TAMBIÉN?', { big: true });
          engine.speak('¿Abraham? ¿Tú también?', 0.6);
        } else {
          engine.ui.popupWord(tempVector.copy(boss.position).setY(boss.position.y + boss.height + 0.5), '¡ESTÁS REPORTADO!', { big: true });
        }
      });
    }
  }

  onEnemyKilled (enemy) {
    if (enemy.isBoss) {
      this.onBossDefeated();
    }
  }

  onBossDefeated () {
    const engine = this.engine;
    if (this.state === 'victory') {
      return;
    }
    this.state = 'victory';
    this.stateTimer = 3.4;
    engine.slowMotion(0.3, 1.4);
    engine.ui.banner('¡VICTORIA!', 'Jefe reiniciado');
    engine.ui.hideBoss();
    engine.ui.setObjective('¡Nivel completado!');
    engine.audio.play('victory');
    engine.bark('bossDown', engine.combat.player);
    for (const enemy of engine.enemies.enemies) {
      if (enemy.alive && !enemy.isBoss) {
        engine.combat.kill(enemy, null);
      }
    }
    const player = engine.combat.player;
    if (player && player.alive) {
      player.invulnerable = 10;
    }
  }

  tutorialAction (action) {
    if (this.tutorialStep < 0 || !this.level) {
      return;
    }
    const step = TUTORIAL_STEPS[this.tutorialStep];
    if (!step) {
      return;
    }
    if (step.action === action || (step.action === 'done' && action === 'ultimate')) {
      this.tutorialStep += 1;
      const next = TUTORIAL_STEPS[this.tutorialStep];
      this.engine.audio.play('ding');
      if (next) {
        this.engine.ui.setHint(next.text);
        if (next.action === 'done') {
          this.tutorialDoneTimer = 8;
        }
      } else {
        this.engine.ui.setHint('');
        this.tutorialStep = -1;
      }
    }
  }

  updateSpikes (delta) {
    if (!this.spikeMesh) {
      return;
    }
    this.spikeClock += delta;
    const engine = this.engine;
    let instance = 0;
    for (const tile of this.spikeTiles) {
      const cycle = (this.spikeClock + tile.phase) % 3.6;
      let target = -0.65;
      let wiggle = 0;
      if (cycle > 2.1 && cycle <= 2.6) {
        target = -0.38;
        wiggle = Math.sin(this.spikeClock * 40) * 0.05;
      } else if (cycle > 2.6) {
        target = 0.05;
      }
      tile.height += (target - tile.height) * Math.min(1, delta * 18);
      tile.raised = tile.height > -0.15;
      for (const offset of tile.offsets) {
        helper.position.set(tile.position.x + offset[0], tile.height + 0.45 + wiggle, tile.position.z + offset[1]);
        helper.rotation.set(0, 0, 0);
        helper.scale.setScalar(1);
        helper.updateMatrix();
        this.spikeMesh.setMatrixAt(instance, helper.matrix);
        instance += 1;
      }
      if (tile.raised) {
        const targets = engine.combat.targetsForTeam('hazard');
        for (const fighter of targets) {
          if (!fighter.alive || fighter.flying || fighter.invulnerable > 0) {
            continue;
          }
          if (Math.abs(fighter.position.x - tile.position.x) < 1.4 && Math.abs(fighter.position.z - tile.position.z) < 1.4 && fighter.position.y < 0.6) {
            engine.combat.dealDamage(fighter, fighter.team === 'player' ? 12 : 20, null, { direction: new THREE.Vector3(0, 0, 0), knockback: 0, launch: 7, words: ['¡AUCH!'], wordChance: 1 });
            if (fighter.team === 'enemy') {
              fighter.invulnerable = 0.8;
            }
          }
        }
      }
    }
    this.spikeMesh.instanceMatrix.needsUpdate = true;
  }

  updateRain (delta) {
    if (!this.rain) {
      return;
    }
    const player = this.engine.combat.player;
    const centerX = player ? player.position.x : 0;
    const centerZ = player ? player.position.z : 0;
    const mesh = this.rain.mesh;
    this.rain.drops.forEach((drop, index) => {
      drop.y -= delta * 32;
      if (drop.y < 0) {
        drop.y = random(16, 24);
        drop.x = random(-22, 22);
        drop.z = random(-22, 22);
      }
      helper.position.set(centerX + drop.x, drop.y, centerZ + drop.z);
      helper.rotation.set(0.15, 0, 0);
      helper.scale.setScalar(1);
      helper.updateMatrix();
      mesh.setMatrixAt(index, helper.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  updateLightning (delta) {
    const engine = this.engine;
    this.lightningTimer -= delta;
    if (this.lightningTimer > 0) {
      return;
    }
    this.lightningTimer = random(2.6, 4.4);
    const player = engine.combat.player;
    if (!player || !player.alive || this.state === 'victory') {
      return;
    }
    const offset = new THREE.Vector3(random(-4, 4), 0, random(-4, 4));
    engine.combat.telegraphStrike(player.position.clone().add(offset), { delay: 1.15, radius: 2.2, damage: 14, team: 'hazard', kind: 'lightning' });
    if (Math.random() < 0.5) {
      engine.scene.pulseLight(1.2);
    }
  }

  updatePickups (delta) {
    const engine = this.engine;
    const player = engine.combat.player;
    for (let index = this.pickups.length - 1; index >= 0; index -= 1) {
      const pickup = this.pickups[index];
      pickup.life -= delta;
      pickup.phase += delta;
      pickup.mesh.rotation.y += delta * 2.4;
      pickup.mesh.position.y = pickup.baseY + Math.sin(pickup.phase * 3) * 0.18;
      pickup.mesh.visible = pickup.life > 3 || Math.sin(pickup.life * 20) > 0;
      let collected = false;
      if (player && player.alive) {
        const distance = Math.hypot(player.position.x - pickup.mesh.position.x, player.position.z - pickup.mesh.position.z);
        if (distance < player.radius + 0.9 && Math.abs(player.position.y + 0.9 - pickup.mesh.position.y) < 2) {
          collected = true;
          const point = tempVector.copy(pickup.mesh.position).setY(pickup.mesh.position.y + 1);
          if (pickup.type === 'health') {
            const amount = Math.round(player.maxHealth * 0.25);
            player.health = Math.min(player.maxHealth, player.health + amount);
            engine.ui.damageNumber(point, `+${amount}`, 'heal');
            engine.ui.popupWord(point, '¡TACO!', { small: true });
            engine.audio.play('heal');
          } else if (pickup.type === 'energy') {
            player.energy = Math.min(player.maxEnergy, player.energy + 30);
            engine.ui.popupWord(point, '¡CAFÉ!', { small: true, blue: true });
            engine.audio.play('powerUp');
          } else {
            this.tokensCollected += 1;
            engine.ui.setTokens(this.tokensCollected, this.tokenTotal);
            engine.ui.popupWord(point, '¡404!', { small: false });
            engine.audio.play('coin');
          }
          engine.effects.burst(point, { count: 10, color: pickup.type === 'health' ? 0x3bd16f : pickup.type === 'energy' ? 0x20c4ff : 0xffd21f, speed: 5, life: 0.5, size: 0.8, upward: 1 });
        }
      }
      if (collected || pickup.life <= 0) {
        this.root.remove(pickup.mesh);
        this.pickups.splice(index, 1);
      }
    }
  }

  updatePortals (delta) {
    const engine = this.engine;
    const player = engine.combat.player;
    for (const portal of this.portals) {
      portal.cooldown = Math.max(0, portal.cooldown - delta);
      portal.group.rotation.y += delta * 1.5;
      if (!player || !player.alive || portal.cooldown > 0 || !portal.target) {
        continue;
      }
      if (Math.hypot(player.position.x - portal.position.x, player.position.z - portal.position.z) < 1.3 && Math.abs(player.position.y - portal.position.y) < 1.5) {
        const destination = portal.target;
        portal.cooldown = 1.5;
        destination.cooldown = 1.5;
        engine.effects.burst(tempVector.copy(player.position).setY(player.position.y + 1), { count: 16, color: [0x20e8ff, 0xffffff], speed: 6, life: 0.5, size: 1 });
        const away = new THREE.Vector3(-destination.position.x, 0, -destination.position.z);
        if (away.lengthSq() < 0.01) {
          away.set(0, 0, 1);
        }
        away.normalize().multiplyScalar(2);
        player.position.set(destination.position.x + away.x, destination.position.y + 0.1, destination.position.z + away.z);
        player.velocity.set(0, 0, 0);
        player.verticalVelocity = 0;
        engine.camera.snapToPlayer();
        engine.audio.play('portal');
        engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + 2.5), '¡ZUUUM!', { small: true, blue: true });
      }
    }
  }

  updateSage (delta) {
    const engine = this.engine;
    if (this.sage) {
      this.sageAnim.clock += delta;
      this.sage.animate(this.sageAnim, delta);
      this.sage.root.position.y = (this.hasBaseGround ? 0 : 0) + 0.3 + Math.sin(this.sageAnim.clock * 1.5) * 0.2;
      const player = engine.combat.player;
      if (player) {
        const distance = Math.hypot(player.position.x - this.sage.root.position.x, player.position.z - this.sage.root.position.z);
        if (distance < 6) {
          const tips = {
            local: 'Rompe las cajas: a veces sueltan tacos y café.',
            reino: 'Los picos suben cuando tiemblan. Atrae a los enemigos encima.',
            montana: 'Los rayos también lastiman a los enemigos. Úsalo.',
            caos: 'Las islas tienen monedas 404. Salta o usa los portales.'
          };
          engine.ui.npcBubble(tempVector.copy(this.sage.root.position).setY(this.sage.root.position.y + 3.2), `San Nava, que todo lo sabe: ${tips[this.level.id] || 'Ánimo, escuadrón.'}`);
          if (!this.sageSpoken) {
            this.sageSpoken = true;
            engine.speak(tips[this.level.id] || '', 0.8);
            if (player.alive && player.health < player.maxHealth) {
              const amount = Math.round(player.maxHealth - player.health);
              player.health = player.maxHealth;
              engine.ui.damageNumber(tempVector.copy(player.position).setY(player.position.y + player.height + 0.3), `+${amount}`, 'heal');
            }
            engine.ui.popupWord(tempVector.copy(player.position).setY(player.position.y + player.height + 0.8), '¡BENDICIÓN DE SAN NAVA!', { big: true });
            engine.effects.column(player.position, { color: 0xfff1a0, radius: 1.4, height: 12, duration: 1 });
            engine.audio.play('heal');
          }
        } else {
          engine.ui.npcBubble(null, '');
        }
      }
    }
    if (this.skySage) {
      this.skySageAnim.clock += delta;
      this.skySage.animate(this.skySageAnim, delta);
    }
  }

  update (delta) {
    if (!this.level) {
      return;
    }
    const engine = this.engine;
    const enemies = engine.enemies;

    for (let index = this.spawnQueue.length - 1; index >= 0; index -= 1) {
      const entry = this.spawnQueue[index];
      entry.delay -= delta;
      if (entry.delay <= 0) {
        this.spawnQueue.splice(index, 1);
        const flying = ['popup', 'wisp', 'imp', 'glitch'].includes(entry.type);
        enemies.spawn(entry.type, this.enemySpawnPoint(flying));
        engine.audio.play('portal');
      }
    }

    switch (this.state) {
      case 'intro':
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.startWave(0);
        }
        break;
      case 'wave':
        if (this.spawnQueue.length === 0 && enemies.aliveCount === 0) {
          this.state = 'waveClear';
          this.stateTimer = 1.6;
          engine.ui.banner('¡OLEADA SUPERADA!', '');
          engine.audio.play('ding');
        }
        break;
      case 'waveClear':
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          if (this.waveIndex + 1 < this.level.waves.length) {
            this.startWave(this.waveIndex + 1);
          } else {
            this.startBoss();
          }
        }
        break;
      case 'bossIntro':
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.state = 'boss';
        }
        break;
      case 'victory':
        this.stateTimer -= delta;
        if (this.stateTimer <= 0) {
          this.state = 'done';
          engine.completeLevel();
        }
        break;
      default:
        break;
    }

    if (this.level.hazard === 'spikes') {
      this.updateSpikes(delta);
    }
    if (this.level.hazard === 'lightning') {
      this.updateLightning(delta);
      this.updateRain(delta);
    }
    if (this.tutorialDoneTimer > 0) {
      this.tutorialDoneTimer -= delta;
      if (this.tutorialDoneTimer <= 0) {
        engine.ui.setHint('');
        this.tutorialStep = -1;
      }
    }
    this.updatePickups(delta);
    this.updatePortals(delta);
    this.updateSage(delta);
    if (this.decorSpin) {
      this.decorSpin.rotation.y += delta * 0.03;
    }
    if (this.clockHand) {
      this.clockHand.parent.rotation.z -= delta * 0.4;
    }
    engine.scene.relaxLight(delta);

    const boss = enemies.boss;
    if (boss && boss.alive) {
      engine.ui.updateBoss(boss.health / boss.maxHealth);
    }
    const remaining = enemies.aliveCount + this.spawnQueue.length;
    engine.ui.setEnemyCount(this.state === 'wave' || this.state === 'boss' || this.state === 'bossIntro' ? remaining : 0);
  }
}
