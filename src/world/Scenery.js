import * as THREE from 'three';
import { createInstanced, areOutlinesEnabled, toonVertexMaterial, makeLabelTexture, makeWindowTexture, toonMaterial, glowMaterial } from '../game/ModelKit.js';

/**
 * Utilería del mundo en estilo caricatura: cada objeto se arma con piezas de colores fusionadas
 * en una sola geometría y se dibuja con instancias, así cientos de detalles cuestan pocas llamadas de dibujo.
 */

const geometryCache = new Map();
const tempMatrix = new THREE.Matrix4();
const tempQuaternion = new THREE.Quaternion();
const tempEuler = new THREE.Euler();
const tempColor = new THREE.Color();

function random (minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function piece (geometry, color, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  return { geometry, color, position, rotation, scale };
}

function mergePieces (pieces) {
  const prepared = pieces.map((entry) => {
    const geometry = entry.geometry.index ? entry.geometry.toNonIndexed() : entry.geometry.clone();
    tempEuler.set(entry.rotation[0], entry.rotation[1], entry.rotation[2]);
    tempQuaternion.setFromEuler(tempEuler);
    const scale = Array.isArray(entry.scale) ? entry.scale : [entry.scale, entry.scale, entry.scale];
    tempMatrix.compose(new THREE.Vector3(entry.position[0], entry.position[1], entry.position[2]), tempQuaternion, new THREE.Vector3(scale[0], scale[1], scale[2]));
    geometry.applyMatrix4(tempMatrix);
    return { geometry, color: entry.color };
  });
  let total = 0;
  for (const entry of prepared) {
    total += entry.geometry.attributes.position.count;
  }
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  let offset = 0;
  for (const entry of prepared) {
    const count = entry.geometry.attributes.position.count;
    positions.set(entry.geometry.attributes.position.array, offset * 3);
    normals.set(entry.geometry.attributes.normal.array, offset * 3);
    tempColor.setHex(entry.color);
    for (let index = 0; index < count; index += 1) {
      colors[(offset + index) * 3] = tempColor.r;
      colors[(offset + index) * 3 + 1] = tempColor.g;
      colors[(offset + index) * 3 + 2] = tempColor.b;
    }
    offset += count;
    entry.geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

function cached (key, factory) {
  if (!geometryCache.has(key)) {
    geometryCache.set(key, factory());
  }
  return geometryCache.get(key);
}

function leafGeometry (length, width, droop, rise) {
  const geometry = new THREE.PlaneGeometry(width, 1, 2, 10);
  geometry.translate(0, 0.5, 0);
  const position = geometry.attributes.position;
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const t = position.getY(index);
    const taper = Math.sin(Math.min(1, t * 1.1 + 0.08) * Math.PI) * 0.9 + 0.1;
    const nx = x * taper;
    const along = length * t;
    const ny = along * Math.sin(rise) - droop * length * t * t + Math.abs(nx) * 0.45;
    const nz = along * Math.cos(rise);
    position.setXYZ(index, nx, ny, nz);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// ------------------------------------------------------------------ prop geometries

export function palmGeometry () {
  return cached('palm', () => {
    const pieces = [];
    const segments = 8;
    let x = 0;
    let y = 0;
    for (let index = 0; index < segments; index += 1) {
      const t = index / segments;
      const height = 0.85;
      const lean = 0.06 + t * 0.12;
      const radius = 0.32 - t * 0.12;
      pieces.push(piece(new THREE.CylinderGeometry(radius * 0.92, radius, height, 9), index % 2 ? 0x8a5a3c : 0x9e6a48, [x, y + height / 2, 0], [0, 0, -lean]));
      pieces.push(piece(new THREE.TorusGeometry(radius * 0.98, 0.05, 4, 10), 0x6e4630, [x, y + height * 0.02, 0], [Math.PI / 2, 0, 0]));
      x += Math.sin(lean) * height;
      y += Math.cos(lean) * height;
    }
    const top = [x, y, 0];
    pieces.push(piece(new THREE.IcosahedronGeometry(0.42, 1), 0x6e8a2c, top));
    for (let index = 0; index < 4; index += 1) {
      const angle = (index / 4) * Math.PI * 2 + 0.4;
      pieces.push(piece(new THREE.SphereGeometry(0.17, 8, 6), 0x7a4a2a, [top[0] + Math.cos(angle) * 0.25, top[1] - 0.25, Math.sin(angle) * 0.25]));
    }
    const greens = [0x3f9a3a, 0x2f8a40, 0x4fae44];
    for (let index = 0; index < 9; index += 1) {
      const angle = (index / 9) * Math.PI * 2;
      const leaf = leafGeometry(3.1, 1.0, 0.55 + (index % 3) * 0.15, 0.55 - (index % 2) * 0.25);
      pieces.push(piece(leaf, greens[index % 3], top, [0, angle, 0]));
    }
    return mergePieces(pieces);
  });
}

export function cactusGeometry () {
  return cached('cactus', () => {
    const green = 0x3f8a4a;
    const dark = 0x2f7040;
    const pieces = [];
    pieces.push(piece(new THREE.CylinderGeometry(0.42, 0.48, 4.2, 10), green, [0, 2.1, 0]));
    pieces.push(piece(new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), green, [0, 4.2, 0]));
    for (const side of [-1, 1]) {
      const height = side > 0 ? 2.0 : 2.6;
      pieces.push(piece(new THREE.CylinderGeometry(0.26, 0.26, 0.8, 8), dark, [side * 0.65, height, 0], [0, 0, Math.PI / 2]));
      pieces.push(piece(new THREE.CylinderGeometry(0.26, 0.28, 1.4, 8), dark, [side * 1.02, height + 0.7, 0]));
      pieces.push(piece(new THREE.SphereGeometry(0.26, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), dark, [side * 1.02, height + 1.4, 0]));
    }
    pieces.push(piece(new THREE.SphereGeometry(0.12, 6, 4), 0xff7aa8, [0.1, 4.55, 0.1]));
    return mergePieces(pieces);
  });
}

export function broadTreeGeometry () {
  return cached('broad-tree', () => {
    const pieces = [];
    pieces.push(piece(new THREE.CylinderGeometry(0.28, 0.42, 3, 8), 0x7a4e32, [0, 1.5, 0]));
    pieces.push(piece(new THREE.CylinderGeometry(0.12, 0.18, 1.4, 6), 0x7a4e32, [0.45, 2.9, 0], [0, 0, -0.7]));
    const greens = [0x4fae44, 0x3f9a3a, 0x63c24e, 0x358a3a];
    const blobs = [[0, 4.2, 0, 1.7], [1.1, 3.7, 0.4, 1.2], [-1.0, 3.8, -0.3, 1.25], [0.2, 3.6, 1.0, 1.1], [-0.3, 5.1, 0.2, 1.1], [0.4, 3.5, -1.0, 1.0]];
    blobs.forEach((blob, index) => {
      pieces.push(piece(new THREE.IcosahedronGeometry(blob[3], 1), greens[index % greens.length], [blob[0], blob[1], blob[2]]));
    });
    return mergePieces(pieces);
  });
}

export function pineGeometry () {
  return cached('pine', () => {
    const pieces = [];
    pieces.push(piece(new THREE.CylinderGeometry(0.18, 0.26, 1.6, 6), 0x5a3a28, [0, 0.8, 0]));
    const tiers = [[1.6, 2.2, 1.9], [1.25, 1.9, 3.1], [0.9, 1.6, 4.2], [0.55, 1.2, 5.1]];
    const greens = [0x1f5a44, 0x2a6a4c, 0x1f5a44, 0x2a6a4c];
    tiers.forEach((tier, index) => {
      pieces.push(piece(new THREE.ConeGeometry(tier[0], tier[1], 8), greens[index], [0, tier[2], 0]));
      pieces.push(piece(new THREE.ConeGeometry(tier[0] * 0.75, tier[1] * 0.28, 8), 0xeef4ff, [0, tier[2] + tier[1] * 0.38, 0]));
    });
    return mergePieces(pieces);
  });
}

export function bushGeometry (colors = [0x4fae44, 0x3f9a3a, 0x63c24e]) {
  return cached(`bush-${colors.join('-')}`, () => {
    const pieces = [];
    const blobs = [[0, 0.55, 0, 0.75], [0.6, 0.45, 0.2, 0.55], [-0.55, 0.45, -0.1, 0.6], [0.1, 0.4, 0.6, 0.5]];
    blobs.forEach((blob, index) => {
      pieces.push(piece(new THREE.IcosahedronGeometry(blob[3], 1), colors[index % colors.length], [blob[0], blob[1], blob[2]]));
    });
    return mergePieces(pieces);
  });
}

export function grassGeometry (color = 0x5bb84a) {
  return cached(`grass-${color}`, () => {
    const pieces = [];
    for (let index = 0; index < 6; index += 1) {
      const angle = (index / 6) * Math.PI * 2;
      const lean = 0.25 + (index % 3) * 0.12;
      pieces.push(piece(new THREE.ConeGeometry(0.07, 0.6 + (index % 3) * 0.18, 3), index % 2 ? color : 0x3f9a3a, [Math.cos(angle) * 0.12, 0.3, Math.sin(angle) * 0.12], [Math.sin(angle) * lean, 0, -Math.cos(angle) * lean]));
    }
    return mergePieces(pieces);
  });
}

export function flowerGeometry (petal) {
  return cached(`flower-${petal}`, () => {
    const pieces = [];
    pieces.push(piece(new THREE.CylinderGeometry(0.025, 0.03, 0.7, 4), 0x3f9a3a, [0, 0.35, 0]));
    for (let index = 0; index < 5; index += 1) {
      const angle = (index / 5) * Math.PI * 2;
      pieces.push(piece(new THREE.SphereGeometry(0.09, 6, 4), petal, [Math.cos(angle) * 0.1, 0.72, Math.sin(angle) * 0.1], [0, 0, 0], [1, 0.45, 1]));
    }
    pieces.push(piece(new THREE.SphereGeometry(0.07, 6, 4), 0xffd21f, [0, 0.75, 0]));
    return mergePieces(pieces);
  });
}

export function rockGeometry (color = 0x8a8a96) {
  return cached(`rock-${color}`, () => {
    const light = new THREE.Color(color).offsetHSL(0, 0, 0.08).getHex();
    return mergePieces([
      piece(new THREE.DodecahedronGeometry(1, 0), color, [0, 0.55, 0], [0.3, 0.2, 0.1], [1.2, 0.8, 1]),
      piece(new THREE.DodecahedronGeometry(0.6, 0), light, [0.9, 0.35, 0.3], [0.8, 0.4, 0]),
      piece(new THREE.DodecahedronGeometry(0.45, 0), color, [-0.8, 0.28, 0.5], [0.1, 1.2, 0.4])
    ]);
  });
}

export function benchGeometry () {
  return cached('bench', () => {
    const wood = 0xc8743a;
    const metal = 0x3a3446;
    const pieces = [];
    for (let index = 0; index < 3; index += 1) {
      pieces.push(piece(new THREE.BoxGeometry(2.4, 0.08, 0.22), wood, [0, 0.62, -0.25 + index * 0.25]));
    }
    for (let index = 0; index < 2; index += 1) {
      pieces.push(piece(new THREE.BoxGeometry(2.4, 0.2, 0.07), wood, [0, 0.95 + index * 0.28, -0.42], [-0.15, 0, 0]));
    }
    for (const side of [-1, 1]) {
      pieces.push(piece(new THREE.BoxGeometry(0.1, 0.62, 0.7), metal, [side * 1.05, 0.31, -0.05]));
      pieces.push(piece(new THREE.BoxGeometry(0.08, 0.7, 0.08), metal, [side * 1.05, 0.95, -0.45], [-0.15, 0, 0]));
    }
    return mergePieces(pieces);
  });
}

export function binGeometry () {
  return cached('bin', () => mergePieces([
    piece(new THREE.CylinderGeometry(0.42, 0.36, 1.1, 12), 0x2f9a6a, [0, 0.55, 0]),
    piece(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 12), 0x24785a, [0, 1.12, 0]),
    piece(new THREE.TorusGeometry(0.4, 0.04, 4, 12), 0xeef0f6, [0, 0.8, 0], [Math.PI / 2, 0, 0])
  ]));
}

export function trafficConeGeometry () {
  return cached('traffic-cone', () => mergePieces([
    piece(new THREE.BoxGeometry(0.6, 0.06, 0.6), 0xff6a1f, [0, 0.03, 0]),
    piece(new THREE.ConeGeometry(0.22, 0.75, 10), 0xff6a1f, [0, 0.42, 0]),
    piece(new THREE.CylinderGeometry(0.135, 0.17, 0.14, 10), 0xffffff, [0, 0.4, 0])
  ]));
}

export function planterGeometry () {
  return cached('planter', () => mergePieces([
    piece(new THREE.BoxGeometry(1.8, 0.6, 1.8), 0xd8cfc0, [0, 0.3, 0]),
    piece(new THREE.BoxGeometry(1.6, 0.1, 1.6), 0x6a4a32, [0, 0.58, 0]),
    piece(new THREE.IcosahedronGeometry(0.62, 1), 0x4fae44, [0, 1.0, 0]),
    piece(new THREE.IcosahedronGeometry(0.42, 1), 0x63c24e, [0.4, 0.85, 0.3]),
    piece(new THREE.IcosahedronGeometry(0.38, 1), 0x3f9a3a, [-0.35, 0.82, -0.3])
  ]));
}

export function lampGeometry () {
  return cached('street-lamp', () => mergePieces([
    piece(new THREE.CylinderGeometry(0.22, 0.28, 0.35, 8), 0x2a2a38, [0, 0.17, 0]),
    piece(new THREE.CylinderGeometry(0.09, 0.12, 5, 8), 0x3a3a4c, [0, 2.6, 0]),
    piece(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 6), 0x3a3a4c, [0.55, 5.05, 0], [0, 0, Math.PI / 2 - 0.25]),
    piece(new THREE.CylinderGeometry(0.12, 0.34, 0.3, 10), 0x2a2a38, [1.15, 5.0, 0]),
    piece(new THREE.SphereGeometry(0.2, 8, 6), 0xfff4b0, [1.15, 4.85, 0])
  ]));
}

export function turbineTowerGeometry () {
  return cached('turbine-tower', () => mergePieces([
    piece(new THREE.CylinderGeometry(0.35, 0.8, 22, 10), 0xf4f4fa, [0, 11, 0]),
    piece(new THREE.BoxGeometry(1.0, 1.0, 2.4), 0xeeeef6, [0, 22.2, -0.3]),
    piece(new THREE.SphereGeometry(0.55, 10, 8), 0xdedfea, [0, 22.2, 0.95])
  ]));
}

export function turbineBladesGeometry () {
  return cached('turbine-blades', () => {
    const pieces = [];
    for (let index = 0; index < 3; index += 1) {
      const angle = (index / 3) * Math.PI * 2;
      pieces.push(piece(new THREE.BoxGeometry(0.55, 9.5, 0.12), 0xfafafe, [Math.sin(angle) * 4.8, Math.cos(angle) * 4.8, 0], [0, 0, -angle], [1, 1, 1]));
      pieces.push(piece(new THREE.BoxGeometry(0.56, 1.2, 0.13), 0xff5a4a, [Math.sin(angle) * 9.1, Math.cos(angle) * 9.1, 0], [0, 0, -angle]));
    }
    return mergePieces(pieces);
  });
}

export function cloudGeometry (variant) {
  return cached(`cloud-${variant}`, () => {
    const pieces = [];
    const count = 6 + (variant % 3) * 2;
    for (let index = 0; index < count; index += 1) {
      const t = index / (count - 1);
      const x = (t - 0.5) * 16;
      const height = Math.sin(t * Math.PI);
      const radius = 2.6 + height * 3.4 + ((index * 37 + variant * 13) % 7) * 0.25;
      pieces.push(piece(new THREE.IcosahedronGeometry(radius, 2), 0xffffff, [x, height * 2.2, ((index * 53 + variant) % 5 - 2) * 0.9]));
    }
    for (let index = 0; index < 4; index += 1) {
      pieces.push(piece(new THREE.IcosahedronGeometry(2.6 + index * 0.3, 2), 0xffffff, [(index - 1.5) * 4.2, 4.4 + (index % 2) * 1.2, 0.6]));
    }
    const geometry = mergePieces(pieces);
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index += 1) {
      if (position.getY(index) < -0.6) {
        position.setY(index, -0.6 - (position.getY(index) + 0.6) * 0.15);
      }
    }
    return geometry;
  });
}

export function mountainGeometry (base, snow) {
  return cached(`mountain-${base}-${snow}`, () => {
    const geometry = new THREE.ConeGeometry(1, 1, 9, 4);
    geometry.translate(0, 0.5, 0);
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index += 1) {
      const y = position.getY(index);
      if (y > 0.01 && y < 0.99) {
        const angle = Math.atan2(position.getZ(index), position.getX(index));
        const wobble = 1 + Math.sin(angle * 3 + y * 6) * 0.12;
        position.setX(index, position.getX(index) * wobble);
        position.setZ(index, position.getZ(index) * wobble);
      }
    }
    const nonIndexed = geometry.toNonIndexed();
    nonIndexed.computeVertexNormals();
    const colors = new Float32Array(nonIndexed.attributes.position.count * 3);
    const baseColor = new THREE.Color(base);
    const snowColor = new THREE.Color(snow);
    for (let face = 0; face < nonIndexed.attributes.position.count; face += 3) {
      let top = 0;
      for (let corner = 0; corner < 3; corner += 1) {
        top = Math.max(top, nonIndexed.attributes.position.getY(face + corner));
      }
      const color = top > 0.8 ? snowColor : baseColor;
      for (let corner = 0; corner < 3; corner += 1) {
        colors[(face + corner) * 3] = color.r;
        colors[(face + corner) * 3 + 1] = color.g;
        colors[(face + corner) * 3 + 2] = color.b;
      }
    }
    nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return nonIndexed;
  });
}

export function billboardGeometry () {
  return cached('billboard', () => mergePieces([
    piece(new THREE.BoxGeometry(0.35, 6, 0.35), 0x4a4a5c, [-3.2, 3, 0]),
    piece(new THREE.BoxGeometry(0.35, 6, 0.35), 0x4a4a5c, [3.2, 3, 0]),
    piece(new THREE.BoxGeometry(8.4, 3.6, 0.3), 0x2a2340, [0, 6.6, -0.05]),
    piece(new THREE.BoxGeometry(8.6, 0.25, 0.8), 0x4a4a5c, [0, 4.75, 0.25])
  ]));
}

// ------------------------------------------------------------------ placement helpers

function ring (count, minRadius, maxRadius, jitter = 0.5) {
  const points = [];
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + random(-jitter, jitter) / Math.max(1, count / 8);
    const distance = random(minRadius, maxRadius);
    points.push({ x: Math.cos(angle) * distance, z: Math.sin(angle) * distance, angle });
  }
  return points;
}

function scatterAnnulus (count, minRadius, maxRadius) {
  const points = [];
  for (let index = 0; index < count; index += 1) {
    const angle = random(0, Math.PI * 2);
    const distance = Math.sqrt(random(minRadius * minRadius, maxRadius * maxRadius));
    points.push({ x: Math.cos(angle) * distance, z: Math.sin(angle) * distance, angle });
  }
  return points;
}

export class Scenery {
  constructor (level) {
    this.level = level;
    this.root = level.root;
    this.density = level.density || 1;
    this.blades = [];
  }

  add (geometry, transforms, options = {}) {
    if (!transforms.length) {
      return null;
    }
    const material = options.material || toonVertexMaterial({ side: options.doubleSide ? THREE.DoubleSide : 0, sway: options.sway });
    const outline = options.outline === true && areOutlinesEnabled();
    const group = createInstanced(geometry, material, transforms, { outline, outlineThickness: options.outlineThickness || 0.03, castShadow: options.castShadow !== false, receiveShadow: options.receiveShadow });
    this.root.add(group);
    return group;
  }

  count (base) {
    return Math.max(1, Math.round(base * this.density));
  }

  palms (points, scale = [0.9, 1.25]) {
    this.add(palmGeometry(), points.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, random(0, Math.PI * 2), 0], scale: random(scale[0], scale[1]) })), { doubleSide: true, sway: true });
  }

  grass (minRadius, maxRadius, count, colors = [0x5bb84a, 0x6ac850], filter = null) {
    colors.forEach((color) => {
      const points = scatterAnnulus(this.count(count / colors.length), minRadius, maxRadius).filter((point) => !filter || filter(point));
      this.add(grassGeometry(color), points.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, random(0, 6), 0], scale: random(0.7, 1.3) })), { castShadow: false, sway: true });
    });
  }

  flowers (minRadius, maxRadius, count, petals = [0xff7aa8, 0xffffff, 0xffd21f, 0xb88aff], filter = null) {
    petals.forEach((petal) => {
      const points = scatterAnnulus(this.count(count / petals.length), minRadius, maxRadius).filter((point) => !filter || filter(point));
      this.add(flowerGeometry(petal), points.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, random(0, 6), 0], scale: random(0.8, 1.3) })), { castShadow: false, sway: true });
    });
  }

  bushes (points, colors) {
    this.add(bushGeometry(colors), points.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, random(0, 6), 0], scale: random(0.8, 1.5) })), { outline: true, sway: true });
  }

  mountains (count, minRadius, maxRadius, base, snow, height = [28, 60]) {
    const points = ring(count, minRadius, maxRadius, 1.2);
    this.add(mountainGeometry(base, snow), points.map((point) => {
      const tall = random(height[0], height[1]);
      return { position: [point.x, -1, point.z], rotation: [0, random(0, 6), 0], scale: [tall * random(0.9, 1.5), tall, tall * random(0.9, 1.5)] };
    }), { castShadow: false });
  }

  skyline (count, minRadius, maxRadius, palette, heights = [14, 46]) {
    const points = ring(count, minRadius, maxRadius, 0.8);
    const geometry = cached('skyline-box', () => {
      const box = new THREE.BoxGeometry(1, 1, 1);
      box.translate(0, 0.5, 0);
      return box;
    });
    const material = toonMaterial(0xffffff, { map: makeWindowTexture() });
    this.add(geometry, points.map((point, index) => ({
      position: [point.x, 0, point.z],
      rotation: [0, -point.angle, 0],
      scale: [random(7, 13), random(heights[0], heights[1]), random(7, 13)],
      color: palette[index % palette.length]
    })), { material, castShadow: false });
    const roofs = points.filter((point, index) => index % 3 === 0);
    this.add(cached('antenna', () => mergePieces([
      piece(new THREE.CylinderGeometry(0.15, 0.2, 6, 6), 0xd8d8e6, [0, 3, 0]),
      piece(new THREE.SphereGeometry(0.4, 8, 6), 0xff4a4a, [0, 6.2, 0])
    ])), roofs.map((point) => ({ position: [point.x, random(heights[0] + 4, heights[1]), point.z] })), { castShadow: false });
  }

  turbines (count, minRadius, maxRadius) {
    const points = ring(count, minRadius, maxRadius, 1.5);
    this.add(turbineTowerGeometry(), points.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, -point.angle + Math.PI / 2, 0] })), { castShadow: false });
    for (const point of points) {
      const blades = new THREE.Mesh(turbineBladesGeometry(), toonVertexMaterial());
      const pivot = new THREE.Group();
      pivot.position.set(point.x, 22.2, point.z);
      pivot.rotation.y = -point.angle + Math.PI / 2;
      blades.position.z = 1.4;
      blades.rotation.z = random(0, Math.PI * 2);
      pivot.add(blades);
      this.root.add(pivot);
      this.blades.push({ mesh: blades, speed: random(0.6, 1.1) });
    }
  }

  cacti (points) {
    this.add(cactusGeometry(), points.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, random(0, 6), 0], scale: random(0.8, 1.4) })), { outline: true });
  }

  trees (points, kind = 'broad') {
    const geometry = kind === 'pine' ? pineGeometry() : broadTreeGeometry();
    this.add(geometry, points.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, random(0, 6), 0], scale: random(0.85, 1.35) })), { outline: true, sway: true });
  }

  rocks (points, color) {
    this.add(rockGeometry(color), points.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, random(0, 6), 0], scale: random(0.6, 1.6) })), { outline: true });
  }

  billboard (x, z, yaw, text, colors) {
    this.add(billboardGeometry(), [{ position: [x, 0, z], rotation: [0, yaw, 0] }], { outline: true });
    const panel = new THREE.Mesh(cached('billboard-panel', () => new THREE.PlaneGeometry(8, 3.2)), new THREE.MeshBasicMaterial({ map: makeLabelTexture(text, { background: colors[0], color: colors[1], width: 512, height: 200, fontSize: 64, stroke: colors[2], strokeWidth: 10 }), fog: true }));
    panel.position.set(x + Math.sin(yaw) * 0.12, 6.6, z + Math.cos(yaw) * 0.12);
    panel.rotation.y = yaw;
    this.root.add(panel);
  }

  streetProps (radius, density) {
    const level = this.level;
    const benchPoints = ring(this.count(6), radius - 2.4, radius - 2.4, 0.2);
    this.add(benchGeometry(), benchPoints.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, -point.angle - Math.PI / 2, 0] })), { outline: true });
    const binPoints = ring(this.count(6), radius - 2.2, radius - 2.2, 0.3).map((point) => ({ x: point.x, z: point.z, angle: point.angle + 0.25 }));
    const bins = binPoints.map((point) => ({ x: Math.cos(point.angle) * (radius - 2.2), z: Math.sin(point.angle) * (radius - 2.2) }));
    this.add(binGeometry(), bins.map((point) => ({ position: [point.x, 0, point.z] })), { outline: true });
    for (const point of bins) {
      level.addCollider(point.x, point.z, 0.5);
    }
    for (const point of benchPoints) {
      level.addCollider(point.x, point.z, 1.1);
    }
    const planters = level.scatterInside(this.count(5), 7, radius - 5, 5);
    this.add(planterGeometry(), planters.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, random(0, 6), 0] })), { outline: true });
    for (const point of planters) {
      level.addCollider(point.x, point.z, 1.1);
    }
    const cones = level.scatterInside(this.count(9), 6, radius - 3, 2.5);
    this.add(trafficConeGeometry(), cones.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, random(0, 6), 0] })), { outline: true });
    const lampPoints = ring(this.count(8) + 2, radius + 1.2, radius + 1.2, 0.1);
    this.add(lampGeometry(), lampPoints.map((point) => ({ position: [point.x, 0, point.z], rotation: [0, -point.angle + Math.PI, 0] })), { outline: true });
  }

  crosswalks (radius) {
    const material = toonMaterial(0xf6f2ea);
    const stripes = [];
    for (let road = 0; road < 4; road += 1) {
      const angle = (road / 4) * Math.PI * 2 + Math.PI / 4;
      for (let index = -3; index <= 3; index += 1) {
        const along = radius * 0.62;
        const side = index * 0.9;
        stripes.push({
          position: [Math.cos(angle) * along - Math.sin(angle) * side, 0.03, Math.sin(angle) * along + Math.cos(angle) * side],
          rotation: [0, -angle, 0]
        });
      }
    }
    const geometry = cached('crosswalk-stripe', () => new THREE.BoxGeometry(3.2, 0.04, 0.5));
    const group = createInstanced(geometry, material, stripes, { outline: false, receiveShadow: true });
    this.root.add(group);
  }

  update (delta) {
    for (const blade of this.blades) {
      blade.mesh.rotation.z += delta * blade.speed;
    }
  }
}

export { glowMaterial };
