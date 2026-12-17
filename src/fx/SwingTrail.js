import * as THREE from 'three';

const SAMPLE_COUNT = 14;
const tempBase = new THREE.Vector3();
const tempTip = new THREE.Vector3();
const tempDirection = new THREE.Vector3();
const tempBox = new THREE.Box3();
const tempCorner = new THREE.Vector3();
const ATTACK_STATES = new Set(['attack', 'heavy']);

/**
 * Estela de golpe: una cinta aditiva que sigue la punta del arma, el puño o el pie
 * durante la fase activa del ataque y se desvanece en una fracción de segundo.
 */
export class SwingTrail {
  constructor (scene, color) {
    this.scene = scene;
    this.color = new THREE.Color(color);
    this.samples = [];
    this.weaponEnds = null;
    const vertexCount = SAMPLE_COUNT * 2;
    this.positions = new Float32Array(vertexCount * 3);
    this.colors = new Float32Array(vertexCount * 3);
    const indices = [];
    for (let index = 0; index < SAMPLE_COUNT - 1; index += 1) {
      const first = index * 2;
      indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setIndex(indices);
    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  dispose () {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }

  measureWeapon (weapon) {
    weapon.updateWorldMatrix(true, true);
    tempBox.setFromObject(weapon);
    if (tempBox.isEmpty()) {
      return null;
    }
    const localBox = new THREE.Box3();
    for (let corner = 0; corner < 8; corner += 1) {
      tempCorner.set(
        corner & 1 ? tempBox.max.x : tempBox.min.x,
        corner & 2 ? tempBox.max.y : tempBox.min.y,
        corner & 4 ? tempBox.max.z : tempBox.min.z
      );
      localBox.expandByPoint(weapon.worldToLocal(tempCorner));
    }
    const size = localBox.getSize(new THREE.Vector3());
    const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
    const farEnd = Math.abs(localBox.max[axis]) >= Math.abs(localBox.min[axis]) ? localBox.max[axis] : localBox.min[axis];
    const tip = new THREE.Vector3();
    const base = new THREE.Vector3();
    tip[axis] = farEnd;
    base[axis] = farEnd * 0.45;
    return { tip, base };
  }

  sampleEnds (rig, anim) {
    const leftSide = anim.combo % 2 === 1;
    if (anim.pose === 'kick' || anim.pose === 'spinKick') {
      const knee = leftSide && anim.state === 'attack' ? rig.kneeL : rig.kneeR;
      knee.localToWorld(tempBase.set(0, -0.2, 0.05));
      knee.localToWorld(tempTip.set(0, -0.52, 0.16));
      return true;
    }
    if (rig.weapon && rig.weapon.visible !== false && anim.pose !== 'punch' && anim.pose !== 'uppercut') {
      if (!this.weaponEnds) {
        this.weaponEnds = this.measureWeapon(rig.weapon);
      }
      if (this.weaponEnds) {
        rig.weapon.localToWorld(tempBase.copy(this.weaponEnds.base));
        rig.weapon.localToWorld(tempTip.copy(this.weaponEnds.tip));
        return true;
      }
    }
    const usesLeft = leftSide && anim.state === 'attack' && anim.pose === 'punch';
    const elbow = usesLeft ? rig.elbowL : rig.elbowR;
    const hand = usesLeft ? rig.handL : rig.handR;
    elbow.getWorldPosition(tempBase);
    hand.getWorldPosition(tempTip);
    tempDirection.subVectors(tempTip, tempBase);
    tempTip.addScaledVector(tempDirection, 0.35);
    tempBase.addScaledVector(tempDirection, 0.35);
    return true;
  }

  update (fighter, delta) {
    const anim = fighter.anim;
    const rig = fighter.model;
    const heavy = anim.state === 'heavy';
    const active = ATTACK_STATES.has(anim.state) && anim.progress > (heavy ? 0.22 : 0.06) && anim.progress < (heavy ? 0.78 : 0.7);
    const life = heavy ? 0.2 : 0.13;
    for (const sample of this.samples) {
      sample.age += delta;
    }
    while (this.samples.length > 0 && this.samples[0].age > life) {
      this.samples.shift();
    }
    if (active && rig && rig.handR) {
      fighter.root.updateWorldMatrix(true, true);
      if (this.sampleEnds(rig, anim)) {
        this.samples.push({ base: tempBase.clone(), tip: tempTip.clone(), age: 0 });
        if (this.samples.length > SAMPLE_COUNT) {
          this.samples.shift();
        }
      }
    }
    const count = this.samples.length;
    if (count < 2) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    for (let index = 0; index < SAMPLE_COUNT; index += 1) {
      const sample = this.samples[Math.min(index, count - 1)];
      const offset = index * 6;
      this.positions[offset] = sample.base.x;
      this.positions[offset + 1] = sample.base.y;
      this.positions[offset + 2] = sample.base.z;
      this.positions[offset + 3] = sample.tip.x;
      this.positions[offset + 4] = sample.tip.y;
      this.positions[offset + 5] = sample.tip.z;
      const fresh = index < count ? Math.max(0, 1 - sample.age / life) * (index / Math.max(1, count - 1)) : 0;
      const strength = fresh * (heavy ? 1 : 0.85);
      this.colors[offset] = this.color.r * strength * 0.35;
      this.colors[offset + 1] = this.color.g * strength * 0.35;
      this.colors[offset + 2] = this.color.b * strength * 0.35;
      this.colors[offset + 3] = Math.min(1, this.color.r * strength + 0.25 * strength);
      this.colors[offset + 4] = Math.min(1, this.color.g * strength + 0.25 * strength);
      this.colors[offset + 5] = Math.min(1, this.color.b * strength + 0.25 * strength);
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  clear () {
    this.samples.length = 0;
    this.mesh.visible = false;
  }
}
