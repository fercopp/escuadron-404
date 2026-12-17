import * as THREE from 'three';
import { cachedGeometry } from '../game/ModelKit.js';

const PARTICLE_POOL_SIZE = 420;

/**
 * Partículas en un solo InstancedMesh, anillos, señales de peligro, rayos y columnas de luz,
 * todo con pools de tamaño fijo para no crear objetos durante el combate.
 */
export class EffectsManager {
  constructor (engine) {
    this.engine = engine;
    this.maxParticles = 240;
    this.particles = [];
    this.rings = [];
    this.decals = [];
    this.bolts = [];
    this.columns = [];
    this.helper = new THREE.Object3D();
    this.tempColor = new THREE.Color();
  }

  init (scene) {
    this.root = new THREE.Group();
    this.root.name = 'effects';
    scene.add(this.root);

    const particleGeometry = new THREE.TetrahedronGeometry(0.16, 0);
    const particleMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.particleMesh = new THREE.InstancedMesh(particleGeometry, particleMaterial, PARTICLE_POOL_SIZE);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.count = 0;
    this.particleMesh.frustumCulled = false;
    for (let index = 0; index < PARTICLE_POOL_SIZE; index += 1) {
      this.particleMesh.setColorAt(index, this.tempColor.setHex(0xffffff));
      this.particles.push({ active: false, position: new THREE.Vector3(), velocity: new THREE.Vector3(), life: 0, maxLife: 1, size: 1, gravity: 0, spin: 0, color: 0xffffff });
    }
    this.root.add(this.particleMesh);

    const ringGeometry = cachedGeometry('fx-ring', () => {
      const geometry = new THREE.RingGeometry(0.85, 1, 40);
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    });
    for (let index = 0; index < 14; index += 1) {
      const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
      const mesh = new THREE.Mesh(ringGeometry, material);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.root.add(mesh);
      this.rings.push({ mesh, active: false, time: 0, duration: 1, from: 1, to: 2 });
    }

    const decalGeometry = cachedGeometry('fx-decal', () => {
      const geometry = new THREE.CircleGeometry(1, 32);
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    });
    const decalRingGeometry = cachedGeometry('fx-decal-ring', () => {
      const geometry = new THREE.RingGeometry(0.9, 1, 32);
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    });
    for (let index = 0; index < 18; index += 1) {
      const group = new THREE.Group();
      const fillMaterial = new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false });
      const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
      const fill = new THREE.Mesh(decalGeometry, fillMaterial);
      const edge = new THREE.Mesh(decalRingGeometry, edgeMaterial);
      fill.renderOrder = 1;
      edge.renderOrder = 1;
      group.add(fill);
      group.add(edge);
      group.visible = false;
      this.root.add(group);
      this.decals.push({ group, fill, edge, active: false, time: 0, duration: 1 });
    }

    const boltGeometry = cachedGeometry('fx-bolt', () => new THREE.BoxGeometry(0.28, 1, 0.28));
    for (let index = 0; index < 6; index += 1) {
      const group = new THREE.Group();
      const material = new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 1, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
      const segments = [];
      for (let segment = 0; segment < 5; segment += 1) {
        const mesh = new THREE.Mesh(boltGeometry, material);
        group.add(mesh);
        segments.push(mesh);
      }
      group.visible = false;
      this.root.add(group);
      this.bolts.push({ group, segments, material, active: false, time: 0, duration: 0.3 });
    }

    const columnGeometry = cachedGeometry('fx-column', () => new THREE.CylinderGeometry(1, 1, 1, 18, 1, true));
    for (let index = 0; index < 10; index += 1) {
      const material = new THREE.MeshBasicMaterial({ color: 0x52ff8a, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
      const mesh = new THREE.Mesh(columnGeometry, material);
      mesh.visible = false;
      this.root.add(mesh);
      this.columns.push({ mesh, active: false, time: 0, duration: 0.8, radius: 1, height: 10 });
    }
  }

  setMaxParticles (count) {
    this.maxParticles = Math.min(PARTICLE_POOL_SIZE, count);
  }

  burst (position, options = {}) {
    const count = Math.round((options.count || 12) * (this.maxParticles / 300));
    const color = options.color === undefined ? 0xffd21f : options.color;
    const speed = options.speed || 6;
    let activeCount = 0;
    for (const particle of this.particles) {
      if (particle.active) {
        activeCount += 1;
      }
    }
    let spawned = 0;
    for (const particle of this.particles) {
      if (spawned >= Math.max(1, count) || activeCount >= this.maxParticles) {
        break;
      }
      if (particle.active) {
        continue;
      }
      particle.active = true;
      particle.position.copy(position);
      const theta = Math.random() * Math.PI * 2;
      const upward = options.upward === undefined ? 0.6 : options.upward;
      const vertical = Math.random() * upward + (options.flat ? 0 : (Math.random() - 0.3) * 0.5);
      particle.velocity.set(Math.cos(theta), vertical, Math.sin(theta)).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      if (options.direction) {
        particle.velocity.addScaledVector(options.direction, speed * 0.8);
      }
      particle.maxLife = (options.life || 0.6) * (0.6 + Math.random() * 0.6);
      particle.life = particle.maxLife;
      particle.size = (options.size || 1) * (0.6 + Math.random() * 0.8);
      particle.gravity = options.gravity === undefined ? 14 : options.gravity;
      particle.spin = (Math.random() - 0.5) * 20;
      particle.color = Array.isArray(color) ? color[Math.floor(Math.random() * color.length)] : color;
      spawned += 1;
      activeCount += 1;
    }
  }

  ring (position, options = {}) {
    const ring = this.rings.find((entry) => !entry.active) || this.rings[0];
    ring.active = true;
    ring.time = 0;
    ring.duration = options.duration || 0.5;
    ring.from = options.from === undefined ? 0.3 : options.from;
    ring.to = options.to || 4;
    ring.mesh.material.color.setHex(options.color || 0xffffff);
    ring.mesh.position.set(position.x, (options.y === undefined ? position.y : options.y) + 0.08, position.z);
    ring.mesh.visible = true;
    ring.mesh.scale.setScalar(ring.from);
    return ring;
  }

  decal (position, radius, duration, color = 0xff2020) {
    const decal = this.decals.find((entry) => !entry.active) || this.decals[0];
    decal.active = true;
    decal.time = 0;
    decal.duration = duration;
    decal.group.position.set(position.x, position.y + 0.06, position.z);
    decal.group.scale.setScalar(radius);
    decal.fill.material.color.setHex(color);
    decal.edge.material.color.setHex(color);
    decal.group.visible = true;
    return decal;
  }

  lightning (position, color = 0xdff4ff) {
    const bolt = this.bolts.find((entry) => !entry.active) || this.bolts[0];
    bolt.active = true;
    bolt.time = 0;
    bolt.duration = 0.32;
    bolt.material.color.setHex(color);
    bolt.group.position.set(position.x, position.y, position.z);
    let previousX = 0;
    let previousZ = 0;
    const segmentHeight = 6;
    bolt.segments.forEach((segment, index) => {
      const nextX = index === bolt.segments.length - 1 ? 0 : (Math.random() - 0.5) * 2.4;
      const nextZ = index === bolt.segments.length - 1 ? 0 : (Math.random() - 0.5) * 2.4;
      const topY = 30 - index * segmentHeight;
      const bottomY = topY - segmentHeight;
      const midX = (previousX + nextX) / 2;
      const midZ = (previousZ + nextZ) / 2;
      segment.position.set(midX, (topY + bottomY) / 2, midZ);
      const length = Math.hypot(nextX - previousX, segmentHeight, nextZ - previousZ);
      segment.scale.set(1, length, 1);
      segment.rotation.set(Math.atan2(nextZ - previousZ, segmentHeight), 0, -Math.atan2(nextX - previousX, segmentHeight));
      previousX = nextX;
      previousZ = nextZ;
    });
    bolt.group.visible = true;
  }

  column (position, options = {}) {
    const column = this.columns.find((entry) => !entry.active) || this.columns[0];
    column.active = true;
    column.time = 0;
    column.duration = options.duration || 0.8;
    column.radius = options.radius || 1.2;
    column.height = options.height || 12;
    column.mesh.material.color.setHex(options.color || 0x52ff8a);
    column.mesh.position.set(position.x, position.y + column.height / 2, position.z);
    column.mesh.visible = true;
  }

  explosion (position, options = {}) {
    const color = options.color || 0xff8a1f;
    this.burst(position, { count: options.count || 26, color: [color, 0xffd21f, 0xffffff], speed: options.speed || 9, life: 0.7, size: options.size || 1.6, upward: 1 });
    this.ring(position, { color, to: options.radius || 4, duration: 0.45, y: options.groundY === undefined ? position.y : options.groundY });
  }

  clearAll () {
    for (const particle of this.particles) {
      particle.active = false;
    }
    for (const ring of this.rings) {
      ring.active = false;
      ring.mesh.visible = false;
    }
    for (const decal of this.decals) {
      decal.active = false;
      decal.group.visible = false;
    }
    for (const bolt of this.bolts) {
      bolt.active = false;
      bolt.group.visible = false;
    }
    for (const column of this.columns) {
      column.active = false;
      column.mesh.visible = false;
    }
    this.particleMesh.count = 0;
  }

  update (delta) {
    let visibleIndex = 0;
    const helper = this.helper;
    for (const particle of this.particles) {
      if (!particle.active) {
        continue;
      }
      particle.life -= delta;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.velocity.y -= particle.gravity * delta;
      particle.velocity.multiplyScalar(1 - Math.min(0.9, delta * 1.5));
      particle.position.addScaledVector(particle.velocity, delta);
      const lifeRatio = particle.life / particle.maxLife;
      helper.position.copy(particle.position);
      helper.rotation.set(particle.spin * lifeRatio, particle.spin * 0.7 * lifeRatio, 0);
      helper.scale.setScalar(particle.size * (0.3 + lifeRatio * 0.7));
      helper.updateMatrix();
      this.particleMesh.setMatrixAt(visibleIndex, helper.matrix);
      this.particleMesh.setColorAt(visibleIndex, this.tempColor.setHex(particle.color));
      visibleIndex += 1;
    }
    this.particleMesh.count = visibleIndex;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    for (const ring of this.rings) {
      if (!ring.active) {
        continue;
      }
      ring.time += delta;
      const amount = Math.min(1, ring.time / ring.duration);
      const eased = 1 - (1 - amount) * (1 - amount);
      ring.mesh.scale.setScalar(ring.from + (ring.to - ring.from) * eased);
      ring.mesh.material.opacity = 1 - amount;
      if (amount >= 1) {
        ring.active = false;
        ring.mesh.visible = false;
      }
    }

    for (const decal of this.decals) {
      if (!decal.active) {
        continue;
      }
      decal.time += delta;
      const amount = Math.min(1, decal.time / decal.duration);
      const pulse = 0.5 + Math.sin(decal.time * (8 + amount * 20)) * 0.5;
      decal.fill.material.opacity = 0.12 + amount * 0.28 + pulse * 0.08;
      decal.fill.scale.setScalar(Math.max(0.01, amount));
      decal.edge.material.opacity = 0.5 + pulse * 0.45;
      if (amount >= 1) {
        decal.active = false;
        decal.group.visible = false;
      }
    }

    for (const bolt of this.bolts) {
      if (!bolt.active) {
        continue;
      }
      bolt.time += delta;
      bolt.material.opacity = Math.random() > 0.3 ? 1 - bolt.time / bolt.duration : 0.2;
      if (bolt.time >= bolt.duration) {
        bolt.active = false;
        bolt.group.visible = false;
      }
    }

    for (const column of this.columns) {
      if (!column.active) {
        continue;
      }
      column.time += delta;
      const amount = Math.min(1, column.time / column.duration);
      const width = column.radius * (amount < 0.2 ? amount / 0.2 : 1 - (amount - 0.2) * 0.6);
      column.mesh.scale.set(Math.max(0.01, width), column.height, Math.max(0.01, width));
      column.mesh.material.opacity = 0.7 * (1 - amount);
      if (amount >= 1) {
        column.active = false;
        column.mesh.visible = false;
      }
    }
  }
}
