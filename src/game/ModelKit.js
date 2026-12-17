import * as THREE from 'three';

const geometryCache = new Map();
const materialCache = new Map();
const textureCache = new Map();
const outlineMaterials = new Map();
const overrideMaterials = new Map();
let detailLevel = 1;
let outlinesEnabled = true;
let gradientTexture = null;
let blobGeometry = null;
let blobMaterial = null;

export const HIP_HEIGHT = 0.95;
export const BODY_PIVOT = 0.7;

export function setModelDetail (level) {
  detailLevel = level;
}

export function setOutlinesEnabled (enabled) {
  outlinesEnabled = enabled;
}

export function areOutlinesEnabled () {
  return outlinesEnabled;
}

export function segments (base) {
  const factor = [1.1, 1.8, 2.4][detailLevel] || 1;
  return Math.max(4, Math.round(base * factor));
}

export function cachedGeometry (key, factory) {
  const fullKey = `${key}|${detailLevel}`;
  if (!geometryCache.has(fullKey)) {
    geometryCache.set(fullKey, factory());
  }
  return geometryCache.get(fullKey);
}

export function sphereGeometry (radius) {
  return cachedGeometry(`sphere-${radius}`, () => new THREE.SphereGeometry(radius, segments(14), segments(10)));
}

export function capsuleGeometry (radius, length) {
  return cachedGeometry(`capsule-${radius}-${length}`, () => new THREE.CapsuleGeometry(radius, length, segments(3), segments(10)));
}

export function cylinderGeometry (top, bottom, height, radial = 12) {
  return cachedGeometry(`cylinder-${top}-${bottom}-${height}-${radial}`, () => new THREE.CylinderGeometry(top, bottom, height, segments(radial)));
}

export function boxGeometry (width, height, depth) {
  return cachedGeometry(`box-${width}-${height}-${depth}`, () => new THREE.BoxGeometry(width, height, depth));
}

export function coneGeometry (radius, height, radial = 12) {
  return cachedGeometry(`cone-${radius}-${height}-${radial}`, () => new THREE.ConeGeometry(radius, height, segments(radial)));
}

function getGradientMap () {
  if (!gradientTexture) {
    const data = new Uint8Array([150, 150, 255, 255]);
    gradientTexture = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
    gradientTexture.minFilter = THREE.NearestFilter;
    gradientTexture.magFilter = THREE.NearestFilter;
    gradientTexture.generateMipmaps = false;
    gradientTexture.needsUpdate = true;
  }
  return gradientTexture;
}

export function toonMaterial (color, options = {}) {
  const emissive = options.emissive || 0;
  const emissiveIntensity = options.emissiveIntensity || 0;
  const mapId = options.map ? options.map.uuid : '';
  const opacity = options.transparent ? options.opacity : 1;
  const key = `toon|${color}|${emissive}|${emissiveIntensity}|${mapId}|${opacity}|${options.side || 0}`;
  if (!materialCache.has(key)) {
    const material = new THREE.MeshToonMaterial({
      color,
      gradientMap: getGradientMap(),
      emissive,
      emissiveIntensity
    });
    if (options.map) {
      material.map = options.map;
    }
    if (options.transparent) {
      material.transparent = true;
      material.opacity = options.opacity;
      material.depthWrite = false;
    }
    if (options.side) {
      material.side = options.side;
    }
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  float rimAmount = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);\n  totalEmissiveRadiance += diffuseColor.rgb * 0.45 * smoothstep(0.55, 0.95, rimAmount);'
      );
    };
    material.customProgramCacheKey = () => 'toon-rim';
    materialCache.set(key, material);
  }
  return materialCache.get(key);
}

const vertexMaterials = new Map();

/**
 * Material toon que toma el color de cada vértice; permite fusionar piezas de varios colores en una sola malla.
 */
export function toonVertexMaterial (options = {}) {
  const key = `vertex|${options.side || 0}|${options.sway ? 1 : 0}`;
  if (!vertexMaterials.has(key)) {
    const material = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: getGradientMap() });
    if (options.side) {
      material.side = options.side;
    }
    const sway = Boolean(options.sway);
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  float rimAmount = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);\n  totalEmissiveRadiance += diffuseColor.rgb * 0.35 * smoothstep(0.6, 0.95, rimAmount);'
      );
      if (sway) {
        shader.uniforms.swayTime = swayUniform;
        shader.vertexShader = 'uniform float swayTime;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  float swayPhase = 0.0;\n  #ifdef USE_INSTANCING\n    swayPhase = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.11;\n  #endif\n  float swayAmount = max(0.0, position.y) * 0.035;\n  transformed.x += sin(swayTime * 1.6 + swayPhase) * swayAmount;\n  transformed.z += cos(swayTime * 1.3 + swayPhase) * swayAmount * 0.6;'
        );
      }
    };
    material.customProgramCacheKey = () => `toon-vertex-${sway ? 'sway' : 'still'}`;
    vertexMaterials.set(key, material);
  }
  return vertexMaterials.get(key);
}

export const swayUniform = { value: 0 };

export function glowMaterial (color, opacity = 1, additive = false) {
  const key = `glow|${color}|${opacity}|${additive}`;
  if (!materialCache.has(key)) {
    const material = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1 || additive, opacity, depthWrite: !(opacity < 1 || additive) });
    if (additive) {
      material.blending = THREE.AdditiveBlending;
    }
    material.fog = !additive;
    materialCache.set(key, material);
  }
  return materialCache.get(key);
}

const OUTLINE_VERTEX = `
uniform float thickness;
#include <fog_pars_vertex>
void main () {
  vec4 localPosition = vec4(position + normal * thickness, 1.0);
  #ifdef USE_INSTANCING
    localPosition = instanceMatrix * localPosition;
  #endif
  vec4 mvPosition = modelViewMatrix * localPosition;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const OUTLINE_FRAGMENT = `
uniform vec3 color;
#include <fog_pars_fragment>
void main () {
  gl_FragColor = vec4(color, 1.0);
  #include <fog_fragment>
}
`;

export function getOutlineMaterial (thickness = 0.025) {
  const key = thickness.toFixed(3);
  if (!outlineMaterials.has(key)) {
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { thickness: { value: thickness }, color: { value: new THREE.Color(0x231a3d) } }
      ]),
      vertexShader: OUTLINE_VERTEX,
      fragmentShader: OUTLINE_FRAGMENT,
      side: THREE.BackSide,
      fog: true
    });
    outlineMaterials.set(key, material);
  }
  return outlineMaterials.get(key);
}

export function addPart (parent, geometry, material, options = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  if (options.position) {
    mesh.position.set(options.position[0], options.position[1], options.position[2]);
  }
  if (options.rotation) {
    mesh.rotation.set(options.rotation[0], options.rotation[1], options.rotation[2]);
  }
  if (options.scale !== undefined) {
    if (Array.isArray(options.scale)) {
      mesh.scale.set(options.scale[0], options.scale[1], options.scale[2]);
    } else {
      mesh.scale.setScalar(options.scale);
    }
  }
  mesh.castShadow = options.castShadow !== false;
  if (options.outline !== false) {
    const outline = new THREE.Mesh(geometry, getOutlineMaterial(options.outlineThickness || 0.025));
    outline.userData.isOutline = true;
    outline.castShadow = false;
    outline.visible = outlinesEnabled;
    mesh.add(outline);
  }
  parent.add(mesh);
  if (options.collect) {
    options.collect.push(mesh);
  }
  return mesh;
}

export function setOutlineVisibility (root, visible) {
  root.traverse((object) => {
    if (object.userData.isOutline) {
      object.visible = visible;
    }
  });
}

export function setBlobOpacity (opacity) {
  if (blobMaterial) {
    blobMaterial.opacity = opacity;
  }
  blobOpacity = opacity;
}

let blobOpacity = 0.34;

export function createBlobShadow (radius = 0.8) {
  if (!blobGeometry) {
    blobGeometry = new THREE.CircleGeometry(1, 18);
    blobGeometry.rotateX(-Math.PI / 2);
    blobMaterial = new THREE.MeshBasicMaterial({ color: 0x3a2a70, transparent: true, opacity: blobOpacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  }
  const blob = new THREE.Mesh(blobGeometry, blobMaterial);
  blob.scale.setScalar(radius);
  blob.renderOrder = 1;
  return blob;
}

export function getOverrideMaterial (kind) {
  if (!overrideMaterials.has(kind)) {
    let material = null;
    if (kind === 'flash') {
      material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    } else if (kind === 'stealth') {
      material = new THREE.MeshBasicMaterial({ color: 0x1c2a40, transparent: true, opacity: 0.3, depthWrite: false });
    } else if (kind === 'ice') {
      material = new THREE.MeshToonMaterial({ color: 0xa8ecff, gradientMap: getGradientMap(), emissive: 0x2a6a8a, emissiveIntensity: 0.5 });
    } else {
      material = new THREE.MeshBasicMaterial({ color: 0xff3030 });
    }
    overrideMaterials.set(kind, material);
  }
  return overrideMaterials.get(kind);
}

export function applyMaterialOverride (model, kind) {
  if (model.currentOverride === kind) {
    return;
  }
  model.currentOverride = kind;
  const override = kind ? getOverrideMaterial(kind) : null;
  for (const mesh of model.meshes) {
    if (!mesh.userData.baseMaterial) {
      mesh.userData.baseMaterial = mesh.material;
    }
    mesh.material = override || mesh.userData.baseMaterial;
  }
}

function drawCanvasTexture (key, width, height, painter, repeat) {
  if (textureCache.has(key)) {
    return textureCache.get(key);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  painter(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  textureCache.set(key, texture);
  return texture;
}

function hexToCss (hex) {
  return `#${new THREE.Color(hex).getHexString()}`;
}

function shade (hex, amount) {
  const color = new THREE.Color(hex);
  color.offsetHSL(0, 0, amount);
  return `#${color.getHexString()}`;
}

export function makePatternTexture (kind, baseColor, accentColor) {
  const key = `pattern|${kind}|${baseColor}|${accentColor || 0}`;
  return drawCanvasTexture(key, 128, 128, (context, width, height) => {
    context.fillStyle = hexToCss(baseColor);
    context.fillRect(0, 0, width, height);
    if (kind === 'scales') {
      context.strokeStyle = shade(baseColor, -0.22);
      context.lineWidth = 3;
      for (let row = 0; row < 9; row += 1) {
        for (let column = 0; column < 9; column += 1) {
          const centerX = column * 16 + (row % 2) * 8;
          const centerY = row * 14;
          context.beginPath();
          context.arc(centerX, centerY, 9, 0, Math.PI);
          context.stroke();
          context.fillStyle = shade(baseColor, 0.12);
          context.fillRect(centerX - 2, centerY + 3, 4, 2);
        }
      }
    } else if (kind === 'plaid') {
      context.fillStyle = shade(baseColor, -0.18);
      for (let index = 0; index < 8; index += 1) {
        context.fillRect(index * 16, 0, 5, height);
        context.fillRect(0, index * 16, width, 5);
      }
      context.fillStyle = 'rgba(200, 40, 30, 0.45)';
      for (let index = 0; index < 4; index += 1) {
        context.fillRect(index * 32 + 10, 0, 2, height);
        context.fillRect(0, index * 32 + 10, width, 2);
      }
    } else if (kind === 'cow') {
      context.fillStyle = '#f4f1ea';
      context.fillRect(0, 0, width, height);
      context.fillStyle = '#141414';
      const spots = [[20, 22, 16, 11], [78, 30, 20, 14], [40, 80, 14, 18], [100, 96, 18, 12], [8, 110, 12, 9], [70, 120, 10, 8]];
      for (const spot of spots) {
        context.beginPath();
        context.ellipse(spot[0], spot[1], spot[2], spot[3], spot[0] * 0.05, 0, Math.PI * 2);
        context.fill();
      }
    } else if (kind === 'armor') {
      context.strokeStyle = shade(baseColor, -0.25);
      context.lineWidth = 3;
      context.strokeRect(8, 8, 112, 50);
      context.strokeRect(8, 70, 50, 50);
      context.strokeRect(70, 70, 50, 50);
      context.fillStyle = accentColor ? hexToCss(accentColor) : shade(baseColor, 0.18);
      context.fillRect(54, 10, 20, 46);
      context.fillRect(18, 80, 10, 30);
      context.fillRect(100, 80, 10, 30);
    } else if (kind === 'stone') {
      for (let index = 0; index < 40; index += 1) {
        context.fillStyle = index % 2 === 0 ? shade(baseColor, -0.1) : shade(baseColor, 0.08);
        context.beginPath();
        context.arc((index * 37) % width, (index * 53) % height, 6 + (index % 5) * 3, 0, Math.PI * 2);
        context.fill();
      }
    } else if (kind === 'checker') {
      context.fillStyle = hexToCss(accentColor || 0x111111);
      for (let row = 0; row < 8; row += 1) {
        for (let column = 0; column < 8; column += 1) {
          if ((row + column) % 2 === 0) {
            context.fillRect(column * 16, row * 16, 16, 16);
          }
        }
      }
    }
  }, [1, 1]);
}

export function makeGroundTexture (kind, baseColor, repeat) {
  const key = `ground|${kind}|${baseColor}`;
  return drawCanvasTexture(key, 256, 256, (context, width, height) => {
    context.fillStyle = hexToCss(baseColor);
    context.fillRect(0, 0, width, height);
    if (kind === 'city') {
      context.fillStyle = shade(baseColor, -0.06);
      for (let index = 0; index < 160; index += 1) {
        context.fillRect((index * 47) % width, (index * 83) % height, 3, 3);
      }
      context.fillStyle = '#f2c823';
      for (let index = 0; index < 4; index += 1) {
        context.fillRect(index * 64 + 8, 124, 40, 8);
      }
      context.strokeStyle = shade(baseColor, 0.12);
      context.lineWidth = 3;
      context.strokeRect(2, 2, width - 4, height - 4);
    } else if (kind === 'forest') {
      for (let index = 0; index < 260; index += 1) {
        context.fillStyle = index % 3 === 0 ? shade(baseColor, 0.1) : shade(baseColor, -0.08);
        const x = (index * 61) % width;
        const y = (index * 97) % height;
        context.fillRect(x, y, 2, 7);
        context.fillRect(x + 3, y + 2, 2, 5);
      }
      context.fillStyle = 'rgba(255, 240, 120, 0.6)';
      for (let index = 0; index < 18; index += 1) {
        context.beginPath();
        context.arc((index * 131) % width, (index * 71) % height, 3, 0, Math.PI * 2);
        context.fill();
      }
    } else if (kind === 'mountain') {
      for (let index = 0; index < 90; index += 1) {
        context.fillStyle = index % 2 === 0 ? shade(baseColor, -0.08) : shade(baseColor, 0.06);
        context.beginPath();
        context.arc((index * 59) % width, (index * 113) % height, 4 + (index % 6) * 3, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = 'rgba(240, 245, 255, 0.5)';
      for (let index = 0; index < 30; index += 1) {
        context.beginPath();
        context.ellipse((index * 89) % width, (index * 41) % height, 14, 6, 0, 0, Math.PI * 2);
        context.fill();
      }
    } else if (kind === 'chaos') {
      for (let row = 0; row < 8; row += 1) {
        for (let column = 0; column < 8; column += 1) {
          context.fillStyle = (row + column) % 2 === 0 ? '#1b1b22' : '#f4f4f8';
          context.fillRect(column * 32, row * 32, 32, 32);
        }
      }
      context.strokeStyle = '#ff4fd8';
      context.lineWidth = 4;
      context.strokeRect(2, 2, width - 4, height - 4);
    } else if (kind === 'hill') {
      for (let index = 0; index < 220; index += 1) {
        context.fillStyle = index % 2 === 0 ? shade(baseColor, -0.1) : shade(baseColor, 0.07);
        context.fillRect((index * 71) % width, (index * 37) % height, 4 + (index % 3) * 2, 3);
      }
      context.fillStyle = 'rgba(70, 110, 40, 0.65)';
      for (let index = 0; index < 40; index += 1) {
        context.fillRect((index * 97) % width, (index * 53) % height, 2, 8);
      }
    }
  }, repeat || [12, 12]);
}

export function makeLabelTexture (text, options = {}) {
  const key = `label|${text}|${options.background || ''}|${options.color || ''}|${options.shape || ''}`;
  const width = options.width || 256;
  const height = options.height || 128;
  return drawCanvasTexture(key, width, height, (context) => {
    if (options.background) {
      context.fillStyle = options.background;
      if (options.shape === 'badge') {
        context.beginPath();
        context.moveTo(width * 0.5, height * 0.04);
        context.lineTo(width * 0.94, height * 0.25);
        context.lineTo(width * 0.94, height * 0.7);
        context.lineTo(width * 0.5, height * 0.96);
        context.lineTo(width * 0.06, height * 0.7);
        context.lineTo(width * 0.06, height * 0.25);
        context.closePath();
        context.fill();
        context.lineWidth = width * 0.04;
        context.strokeStyle = '#ffffff';
        context.stroke();
      } else {
        context.fillRect(0, 0, width, height);
      }
    }
    context.fillStyle = options.color || '#ffffff';
    context.font = `${options.weight || 900} ${options.fontSize || Math.round(height * 0.55)}px ${options.font || 'Arial Black, Impact, sans-serif'}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    if (options.stroke) {
      context.lineWidth = options.strokeWidth || 6;
      context.strokeStyle = options.stroke;
      context.strokeText(text, width / 2, height / 2 + 2);
    }
    context.fillText(text, width / 2, height / 2 + 2);
  });
}

export function makeWindowTexture () {
  return drawCanvasTexture('windows', 128, 256, (context, width, height) => {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    for (let row = 0; row < 12; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        const lit = (row * 7 + column * 3) % 5 < 2;
        context.fillStyle = lit ? '#fff1a0' : '#3a3550';
        context.fillRect(10 + column * 29, 10 + row * 20, 18, 12);
      }
    }
  });
}

export function makeEnemyFaceTexture (kind) {
  return drawCanvasTexture(`face|${kind}`, 128, 128, (context) => {
    context.clearRect(0, 0, 128, 128);
    const eyeColor = kind === 'zombie' ? '#d9ff5a' : kind === 'rock' ? '#ffb020' : '#ffffff';
    context.fillStyle = eyeColor;
    context.strokeStyle = '#0b0710';
    context.lineWidth = 5;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.ellipse(64 + side * 22, 54, 13, kind === 'zombie' ? 9 : 14, 0, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.fillStyle = '#0b0710';
      context.beginPath();
      context.arc(64 + side * 20, 56, 5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = eyeColor;
      context.beginPath();
      context.moveTo(64 + side * 8, 34);
      context.lineTo(64 + side * 38, kind === 'goblin' ? 30 : 40);
      context.lineWidth = 7;
      context.stroke();
      context.lineWidth = 5;
    }
    context.beginPath();
    if (kind === 'zombie') {
      context.moveTo(42, 92);
      context.lineTo(54, 86);
      context.lineTo(66, 94);
      context.lineTo(78, 86);
      context.lineTo(88, 92);
    } else if (kind === 'goblin') {
      context.arc(64, 82, 22, 0.1 * Math.PI, 0.9 * Math.PI);
    } else {
      context.moveTo(44, 92);
      context.lineTo(84, 92);
    }
    context.lineWidth = 6;
    context.stroke();
  });
}

function limbGeometry (topRadius, bottomRadius, length, bulge) {
  return cachedGeometry(`limb-${topRadius}-${bottomRadius}-${length}-${bulge}`, () => {
    const points = [];
    const capSteps = 6;
    for (let step = 0; step <= capSteps; step += 1) {
      const angle = (step / capSteps) * (Math.PI / 2);
      points.push(new THREE.Vector2(Math.sin(angle) * topRadius, Math.cos(angle) * topRadius * 0.8));
    }
    const bodySteps = 8;
    for (let step = 1; step < bodySteps; step += 1) {
      const amount = step / bodySteps;
      const radius = topRadius + (bottomRadius - topRadius) * amount + Math.sin(amount * Math.PI) * bulge * (1.2 - amount);
      points.push(new THREE.Vector2(radius, -length * amount));
    }
    for (let step = 0; step <= capSteps; step += 1) {
      const angle = (step / capSteps) * (Math.PI / 2);
      points.push(new THREE.Vector2(Math.cos(angle) * bottomRadius, -length - Math.sin(angle) * bottomRadius * 0.8));
    }
    points[points.length - 1].x = 0;
    points.reverse();
    return new THREE.LatheGeometry(points, segments(16));
  });
}

function shoeGeometry () {
  return cachedGeometry('shoe', () => {
    const geometry = new THREE.CapsuleGeometry(0.105, 0.2, segments(4), segments(12));
    geometry.rotateX(Math.PI / 2);
    geometry.scale(1, 0.62, 1);
    const position = geometry.attributes.position;
    for (let index = 0; index < position.count; index += 1) {
      const z = position.getZ(index);
      const y = position.getY(index);
      if (z > 0.05 && y > 0) {
        position.setY(index, y * (1 - (z - 0.05) * 1.6));
      }
    }
    geometry.computeVertexNormals();
    return geometry;
  });
}

function torsoGeometry () {
  return cachedGeometry('torso-lathe', () => {
    const profile = [
      [0.0, 0.0], [0.2, 0.0], [0.235, 0.08], [0.22, 0.22], [0.235, 0.36], [0.27, 0.5], [0.3, 0.62], [0.285, 0.72], [0.2, 0.79], [0.1, 0.82], [0.0, 0.83]
    ].map((point) => new THREE.Vector2(point[0], point[1]));
    return new THREE.LatheGeometry(profile, segments(18));
  });
}

const faceMaterials = new Map();

export function faceMaterial (texture) {
  if (!faceMaterials.has(texture.uuid)) {
    const material = new THREE.MeshToonMaterial({ map: texture, gradientMap: getGradientMap(), transparent: true, alphaTest: 0.02 });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  float rimAmount = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);\n  totalEmissiveRadiance += diffuseColor.rgb * (0.12 + 0.45 * smoothstep(0.55, 0.95, rimAmount));'
      );
    };
    material.customProgramCacheKey = () => 'toon-face';
    faceMaterials.set(texture.uuid, material);
  }
  return faceMaterials.get(texture.uuid);
}

function faceGeometry () {
  return cachedGeometry('face-shell', () => new THREE.SphereGeometry(0.343, segments(32), segments(26), Math.PI / 2 - 1.25, 2.5, 0.3, 2.3));
}

function buildHair (head, look, collect) {
  const style = look.hairStyle || 'short';
  if (style === 'none') {
    return;
  }
  const hairMaterial = toonMaterial(look.hair || 0x1a120c);
  const capGeometry = cachedGeometry('hair-cap', () => new THREE.SphereGeometry(0.37, segments(14), segments(8), 0, Math.PI * 2, 0, 1.25));
  addPart(head, capGeometry, hairMaterial, { position: [0, 0.03, -0.04], rotation: [-0.35, 0, 0], collect, outlineThickness: 0.02 });
  if (style === 'long') {
    addPart(head, capsuleGeometry(0.2, 0.3), hairMaterial, { position: [0, -0.18, -0.22], scale: [1.55, 1, 0.8], collect });
    addPart(head, sphereGeometry(0.16), hairMaterial, { position: [0.27, -0.12, -0.06], scale: [0.7, 1.3, 1], collect, outline: false });
    addPart(head, sphereGeometry(0.16), hairMaterial, { position: [-0.27, -0.12, -0.06], scale: [0.7, 1.3, 1], collect, outline: false });
  } else if (style === 'curly') {
    const curls = [[0.25, 0.12, -0.12], [-0.25, 0.12, -0.12], [0.18, 0.28, -0.05], [-0.18, 0.28, -0.05], [0, 0.32, -0.15], [0.28, -0.1, -0.15], [-0.28, -0.1, -0.15], [0, -0.05, -0.3]];
    for (const curl of curls) {
      addPart(head, sphereGeometry(0.14), hairMaterial, { position: curl, collect, outlineThickness: 0.018 });
    }
  } else if (style === 'wavy') {
    addPart(head, sphereGeometry(0.2), hairMaterial, { position: [0.24, 0.06, -0.1], scale: [0.8, 1.2, 1.1], collect, outline: false });
    addPart(head, sphereGeometry(0.2), hairMaterial, { position: [-0.24, 0.06, -0.1], scale: [0.8, 1.2, 1.1], collect, outline: false });
    addPart(head, sphereGeometry(0.22), hairMaterial, { position: [0, 0.18, -0.18], scale: [1.4, 0.9, 1], collect });
  }
}

/**
 * Construye un humanoide articulado de proporción cómic con cabeza grande para que
 * la cara (textura fotográfica recortada del póster) sea legible en pantallas pequeñas.
 */
export function buildHumanoid (options) {
  const look = options.look;
  const meshes = [];
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = BODY_PIVOT;
  root.add(body);
  const hips = new THREE.Group();
  hips.position.y = HIP_HEIGHT - BODY_PIVOT;
  body.add(hips);
  const shoulderWidth = look.shoulder || 1;
  const belly = look.belly || 1;

  const torsoMap = look.torsoPattern ? makePatternTexture(look.torsoPattern, look.torso, look.torsoAccent) : null;
  const armsMap = look.armsPattern ? makePatternTexture(look.armsPattern, look.arms, look.torsoAccent) : null;
  const torsoMaterial = toonMaterial(torsoMap ? 0xffffff : look.torso, { map: torsoMap });
  const armsMaterial = toonMaterial(armsMap ? 0xffffff : look.arms, { map: armsMap });
  const skinMaterial = toonMaterial(look.skin);
  const handsMaterial = toonMaterial(look.hands);
  const legsMaterial = toonMaterial(look.legs);
  const bootsMaterial = toonMaterial(look.boots);

  addPart(hips, cachedGeometry('pelvis', () => new THREE.LatheGeometry([[0, -0.15], [0.14, -0.14], [0.22, -0.06], [0.245, 0.05], [0.235, 0.13], [0, 0.15]].map((point) => new THREE.Vector2(point[0], point[1])), segments(18))), toonMaterial(look.shorts || look.legs), { position: [0, 0.02, 0], scale: [1.08 * belly, 1, 0.82 * belly], collect: meshes });
  if (look.belt) {
    addPart(hips, cachedGeometry('belt', () => new THREE.TorusGeometry(0.25, 0.045, 6, segments(18))), toonMaterial(look.belt), { position: [0, 0.12, 0], rotation: [Math.PI / 2, 0, 0], scale: [1.02 * belly, 0.86 * belly, 1], collect: meshes, outline: false });
  }

  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);
  addPart(torso, torsoGeometry(), torsoMaterial, { position: [0, -0.03, 0], scale: [1.05 * shoulderWidth, 1, 0.8 * Math.max(1, belly * 0.92)], collect: meshes });
  if (look.muscles) {
    for (const side of [-1, 1]) {
      addPart(torso, sphereGeometry(0.14), torsoMaterial, { position: [side * 0.12 * shoulderWidth, 0.55, 0.17], scale: [1.2, 0.72, 0.55], collect: meshes, outline: false });
    }
    for (let row = 0; row < 3; row += 1) {
      for (const side of [-1, 1]) {
        addPart(torso, sphereGeometry(0.06), torsoMaterial, { position: [side * 0.06, 0.4 - row * 0.11, 0.19], scale: [1.1, 0.8, 0.5], collect: meshes, outline: false });
      }
    }
  }
  addPart(torso, cachedGeometry('collar', () => new THREE.TorusGeometry(0.13, 0.04, 6, segments(16))), torsoMaterial, { position: [0, 0.77, 0], rotation: [Math.PI / 2, 0, 0], collect: meshes, outline: false });
  if (belly > 1.1) {
    addPart(torso, sphereGeometry(0.27), torsoMaterial, { position: [0, 0.2, 0.07 * belly], scale: [belly * 0.95, 0.92, belly * 0.82], collect: meshes });
  }
  if (look.vest) {
    const vestGeometry = cachedGeometry('vest', () => new THREE.CylinderGeometry(0.3, 0.29, 0.6, segments(16), 1, true, 0.55, Math.PI * 2 - 1.1));
    addPart(torso, vestGeometry, toonMaterial(0xffffff, { map: makePatternTexture('cow', 0xffffff), side: THREE.DoubleSide }), { position: [0, 0.36, 0], scale: [1.12 * shoulderWidth, 1, 0.9], collect: meshes, outlineThickness: 0.015 });
  }
  if (look.straps) {
    const strapMaterial = toonMaterial(look.straps);
    for (const side of [-1, 1]) {
      addPart(torso, boxGeometry(0.07, 0.62, 0.05), strapMaterial, { position: [side * 0.13, 0.38, 0.2 * Math.max(1, belly * 0.85)], rotation: [0.12, 0, side * 0.08], collect: meshes, outline: false });
    }
  }
  if (options.emblemTexture) {
    const emblem = new THREE.Mesh(cachedGeometry('emblem', () => new THREE.PlaneGeometry(0.26, 0.22)), new THREE.MeshBasicMaterial({ map: options.emblemTexture, transparent: true, alphaTest: 0.3 }));
    emblem.position.set(0, 0.5, 0.235 * Math.max(1, belly * 0.95));
    torso.add(emblem);
    meshes.push(emblem);
  }

  if (look.belt && look.emblem) {
    addPart(hips, boxGeometry(0.12, 0.09, 0.04), toonMaterial(0xc8202c), { position: [0, 0.12, 0.24 * Math.max(1, belly * 0.9)], collect: meshes, outline: false });
  }
  const neck = new THREE.Group();
  neck.position.y = 0.78;
  torso.add(neck);
  addPart(neck, cylinderGeometry(0.1, 0.12, 0.16, 10), skinMaterial, { position: [0, 0.03, 0], collect: meshes, outline: false });
  const head = new THREE.Group();
  head.position.y = 0.3;
  head.scale.set(0.95, 1.06, 0.97);
  neck.add(head);
  addPart(head, cachedGeometry('head-hd', () => new THREE.SphereGeometry(0.34, segments(30), segments(24))), skinMaterial, { collect: meshes, outlineThickness: 0.022 });
  if (options.faceTexture) {
    const face = new THREE.Mesh(faceGeometry(), faceMaterial(options.faceTexture));
    face.rotation.x = options.faceTilt || 0;
    head.add(face);
    meshes.push(face);
  }
  buildHair(head, look, meshes);

  addPart(head, sphereGeometry(0.075), skinMaterial, { position: [0.335, -0.02, -0.02], scale: [0.45, 1, 0.8], collect: meshes, outline: false });
  addPart(head, sphereGeometry(0.075), skinMaterial, { position: [-0.335, -0.02, -0.02], scale: [0.45, 1, 0.8], collect: meshes, outline: false });

  const armored = look.torsoPattern === 'armor' || look.torsoPattern === 'scales';
  const accentMaterial = toonMaterial(look.torsoAccent || look.straps || look.belt || look.boots);
  const shoulderOffset = 0.3 * shoulderWidth + 0.06;
  const arms = {};
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1;
    const shoulder = new THREE.Group();
    shoulder.position.set(sign * shoulderOffset, 0.6, 0);
    torso.add(shoulder);
    addPart(shoulder, sphereGeometry(0.125), armsMaterial, { position: [sign * -0.01, 0.0, 0], scale: [1.05, 0.95, 1], collect: meshes, outline: false });
    addPart(shoulder, limbGeometry(0.108, 0.082, 0.4, 0.016), armsMaterial, { collect: meshes, outlineThickness: 0.018 });
    const elbow = new THREE.Group();
    elbow.position.y = -0.4;
    shoulder.add(elbow);
    addPart(elbow, limbGeometry(0.086, 0.066, 0.31, 0.012), armsMaterial, { collect: meshes, outlineThickness: 0.018 });
    if (armored) {
      addPart(elbow, sphereGeometry(0.07), accentMaterial, { position: [0, 0.0, -0.06], scale: [1, 1, 0.6], collect: meshes, outline: false });
    }
    if (look.hands !== look.arms) {
      addPart(elbow, cachedGeometry('cuff', () => new THREE.TorusGeometry(0.075, 0.022, 6, segments(14))), handsMaterial, { position: [0, -0.28, 0], rotation: [Math.PI / 2, 0, 0], collect: meshes, outline: false });
    }
    addPart(elbow, sphereGeometry(0.1), handsMaterial, { position: [0, -0.37, 0.008], scale: [0.82, 0.92, 0.56], collect: meshes, outlineThickness: 0.016 });
    addPart(elbow, sphereGeometry(0.085), handsMaterial, { position: [0, -0.455, 0.02], scale: [0.86, 0.8, 0.58], rotation: [0.3, 0, 0], collect: meshes, outline: false });
    addPart(elbow, sphereGeometry(0.04), handsMaterial, { position: [-sign * 0.065, -0.36, 0.05], scale: [1, 1.5, 1], rotation: [0, 0, sign * 0.4], collect: meshes, outline: false });
    if (options.emblemTexture && side === 'L') {
      const badge = new THREE.Mesh(cachedGeometry('arm-emblem', () => new THREE.PlaneGeometry(0.15, 0.13)), new THREE.MeshBasicMaterial({ map: options.emblemTexture, transparent: true, alphaTest: 0.3 }));
      badge.position.set(0.112, -0.17, 0);
      badge.rotation.y = Math.PI / 2;
      shoulder.add(badge);
      meshes.push(badge);
    }
    const socket = new THREE.Group();
    socket.position.y = -0.4;
    elbow.add(socket);
    arms[side] = { shoulder, elbow, socket };
  }

  addPart(torso, cachedGeometry('hem', () => new THREE.TorusGeometry(0.215, 0.035, 8, segments(22))), torsoMaterial, { position: [0, 0.0, 0], rotation: [Math.PI / 2, 0, 0], scale: [1.02 * shoulderWidth, 0.8 * Math.max(1, belly * 0.92), 1], collect: meshes, outline: false });
  if (armored) {
    addPart(torso, cachedGeometry('chest-plate', () => new THREE.SphereGeometry(0.3, segments(16), segments(10), Math.PI / 2 - 0.9, 1.8, 0.9, 1.0)), accentMaterial, { position: [0, 0.38, 0.0], scale: [1.02 * shoulderWidth, 1, 0.8 * Math.max(1, belly * 0.92)], collect: meshes, outline: false });
  }

  const legs = {};
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1;
    const hip = new THREE.Group();
    hip.position.set(sign * 0.125 * Math.max(1, belly * 0.9), -0.02, 0);
    hips.add(hip);
    addPart(hip, limbGeometry(0.142, 0.1, 0.46, 0.01), legsMaterial, { collect: meshes, outlineThickness: 0.018 });
    const knee = new THREE.Group();
    knee.position.y = -0.46;
    hip.add(knee);
    addPart(knee, limbGeometry(0.102, 0.078, 0.3, 0.014), legsMaterial, { collect: meshes, outlineThickness: 0.018 });
    if (armored) {
      addPart(knee, sphereGeometry(0.075), accentMaterial, { position: [0, -0.01, 0.075], scale: [1, 1.05, 0.55], collect: meshes, outline: false });
    }
    addPart(knee, limbGeometry(0.108, 0.112, 0.16, 0), bootsMaterial, { position: [0, -0.22, 0], collect: meshes, outlineThickness: 0.016 });
    addPart(knee, cachedGeometry('boot-cuff', () => new THREE.TorusGeometry(0.105, 0.02, 6, segments(14))), bootsMaterial, { position: [0, -0.215, 0], rotation: [Math.PI / 2, 0, 0], collect: meshes, outline: false });
    const boot = addPart(knee, shoeGeometry(), bootsMaterial, { position: [0, -0.43, 0.06], collect: meshes, outlineThickness: 0.016 });
    addPart(knee, boxGeometry(0.2, 0.035, 0.36), toonMaterial(0xf2efe8), { position: [0, -0.475, 0.07], collect: meshes, outline: false });
    legs[side] = { hip, knee, boot };
  }

  const rig = {
    kind: 'humanoid',
    root,
    body,
    hips,
    torso,
    neck,
    head,
    shoulderL: arms.L.shoulder,
    shoulderR: arms.R.shoulder,
    elbowL: arms.L.elbow,
    elbowR: arms.R.elbow,
    handL: arms.L.socket,
    handR: arms.R.socket,
    hipL: legs.L.hip,
    hipR: legs.R.hip,
    kneeL: legs.L.knee,
    kneeR: legs.R.knee,
    bootR: legs.R.boot,
    meshes,
    extras: {},
    weapon: null,
    weaponRest: 0,
    weaponForward: 0,
    weaponRaised: 0,
    pose: createPose(),
    target: createPose()
  };
  rig.animate = (anim, delta) => animateHumanoid(rig, anim, delta);
  return rig;
}

function createPose () {
  return {
    bodyY: BODY_PIVOT,
    bodyRotX: 0,
    bodyRotZ: 0,
    hipsY: HIP_HEIGHT - BODY_PIVOT,
    hipsRotX: 0,
    hipsRotY: 0,
    torsoRotX: 0,
    torsoRotY: 0,
    torsoRotZ: 0,
    headRotX: 0,
    headRotY: 0,
    shoulderLX: 0,
    shoulderLZ: 0,
    shoulderRX: 0,
    shoulderRZ: 0,
    elbowLX: 0,
    elbowRX: 0,
    hipLX: 0,
    hipRX: 0,
    hipLZ: 0,
    hipRZ: 0,
    kneeLX: 0,
    kneeRX: 0,
    weaponX: 0
  };
}

function smoothstep (edge0, edge1, value) {
  const amount = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return amount * amount * (3 - 2 * amount);
}

function lerp (from, to, amount) {
  return from + (to - from) * amount;
}

function resetTarget (rig, anim) {
  const target = rig.target;
  const breathing = Math.sin(anim.clock * 2.2);
  target.bodyY = BODY_PIVOT;
  target.bodyRotX = 0;
  target.bodyRotZ = 0;
  target.hipsY = HIP_HEIGHT - BODY_PIVOT + breathing * 0.012;
  target.hipsRotX = 0;
  target.hipsRotY = 0;
  target.torsoRotX = 0.04 + breathing * 0.015;
  target.torsoRotY = Math.sin(anim.clock * 0.9) * 0.05;
  target.torsoRotZ = Math.sin(anim.clock * 1.1) * 0.025;
  target.headRotX = Math.sin(anim.clock * 0.7) * 0.03;
  target.headRotY = Math.sin(anim.clock * 0.45) * 0.14;
  target.shoulderLX = 0.08;
  target.shoulderLZ = 0.14 + breathing * 0.02;
  target.shoulderRX = 0.08;
  target.shoulderRZ = -0.14 - breathing * 0.02;
  target.elbowLX = -0.3;
  target.elbowRX = -0.3;
  target.hipLX = 0;
  target.hipRX = 0;
  target.hipLZ = 0.03;
  target.hipRZ = -0.03;
  target.kneeLX = 0.06;
  target.kneeRX = 0.06;
  target.weaponX = rig.weaponRest;
  return target;
}


// Personalidad corporal: postura en reposo y forma de correr de cada personaje.
const MOTION_STYLES = {
  brawler: { stride: 1.05, lean: 1.15, armSwing: 0.8, bob: 1.1, sway: 1 },
  heavy: { stride: 0.75, lean: 0.7, armSwing: 0.55, bob: 1.35, sway: 2.6 },
  cool: { stride: 0.95, lean: 0.75, armSwing: 0.55, bob: 0.85, sway: 0.8 },
  swagger: { stride: 0.9, lean: 0.8, armSwing: 0.6, bob: 1, sway: 1.8, bowlegs: 0.12 },
  hero: { stride: 1.05, lean: 1.1, armSwing: 0.7, bob: 1, sway: 1 },
  royal: { stride: 0.95, lean: 0.85, armSwing: 0.7, bob: 0.9, sway: 1.1 },
  tech: { stride: 1, lean: 1.2, armSwing: 0.5, bob: 0.8, sway: 0.8 },
  phone: { stride: 0.9, lean: 0.8, armSwing: 0.45, bob: 0.9, sway: 1 },
  default: { stride: 1, lean: 1, armSwing: 1, bob: 1, sway: 1 }
};

function applyStance (rig, target, anim) {
  const clock = anim.clock;
  switch (rig.motion) {
    case 'brawler': {
      const bounce = Math.abs(Math.sin(clock * 5.2));
      target.hipsY += bounce * 0.035 - 0.06;
      target.shoulderLX = -1.05 + Math.sin(clock * 5.2) * 0.06;
      target.shoulderRX = -0.85 - Math.sin(clock * 5.2) * 0.06;
      target.shoulderLZ = 0.28;
      target.shoulderRZ = -0.28;
      target.elbowLX = -2;
      target.elbowRX = -1.95;
      target.torsoRotY = 0.28;
      target.torsoRotX = 0.12;
      target.headRotY = -0.12;
      target.hipLX = -0.28;
      target.hipRX = 0.12;
      target.kneeLX = 0.32;
      target.kneeRX = 0.3;
      break;
    }
    case 'heavy': {
      const breath = Math.sin(clock * 1.4);
      target.hipsY -= 0.04 - breath * 0.012;
      target.hipLZ = 0.15;
      target.hipRZ = -0.15;
      target.kneeLX = 0.12;
      target.kneeRX = 0.12;
      target.shoulderLZ = 0.42 + breath * 0.03;
      target.shoulderRZ = -0.42 - breath * 0.03;
      target.elbowLX = -0.55;
      target.elbowRX = -0.55;
      target.torsoRotZ = Math.sin(clock * 0.9) * 0.05;
      target.torsoRotX = 0.02;
      break;
    }
    case 'cool': {
      target.bodyRotZ = 0.045;
      target.torsoRotX = -0.06;
      target.torsoRotZ = -0.05;
      target.hipLZ = 0.09;
      target.hipRZ = 0.02;
      target.kneeRX = 0.22;
      target.shoulderLZ = 0.6;
      target.shoulderLX = 0.2;
      target.elbowLX = -1.45;
      target.shoulderRX = 0.12;
      target.shoulderRZ = -0.2;
      target.elbowRX = -0.25;
      target.headRotY = 0.22 + Math.sin(clock * 0.5) * 0.08;
      target.headRotX = -0.05;
      break;
    }
    case 'swagger': {
      target.torsoRotX = -0.09;
      target.headRotX = -0.06 + Math.max(0, Math.sin(clock * 1.6)) * 0.08;
      target.hipLZ = 0.11;
      target.hipRZ = -0.11;
      target.shoulderLX = 0.3;
      target.shoulderRX = 0.3;
      target.shoulderLZ = 0.34;
      target.shoulderRZ = -0.34;
      target.elbowLX = -1.05;
      target.elbowRX = -1.05;
      break;
    }
    case 'hero': {
      target.torsoRotY = 0.38;
      target.headRotY = -0.3;
      target.hipsY -= 0.06;
      target.hipLX = -0.38;
      target.hipRX = 0.22;
      target.kneeLX = 0.36;
      target.kneeRX = 0.34;
      target.shoulderLX = -0.95;
      target.shoulderLZ = 0.12;
      target.elbowLX = -1.3;
      target.shoulderRX = -0.35;
      target.shoulderRZ = -0.32;
      target.elbowRX = -0.65;
      break;
    }
    case 'royal': {
      target.torsoRotX = -0.1;
      target.headRotX = -0.12;
      target.headRotY = Math.sin(clock * 0.4) * 0.18;
      target.hipLZ = 0.08;
      target.hipRZ = -0.06;
      target.shoulderLZ = 0.62;
      target.shoulderLX = 0.15;
      target.elbowLX = -1.5;
      target.shoulderRX = -0.25;
      target.shoulderRZ = -0.3;
      target.elbowRX = -0.45;
      break;
    }
    case 'tech': {
      const hover = Math.sin(clock * 2.6);
      target.hipsY += hover * 0.02 - 0.03;
      target.shoulderLZ = 0.36;
      target.shoulderRZ = -0.36;
      target.shoulderLX = -0.35;
      target.shoulderRX = -0.35;
      target.elbowLX = -0.9;
      target.elbowRX = -0.9;
      target.kneeLX = 0.18;
      target.kneeRX = 0.18;
      target.torsoRotX = 0.08;
      break;
    }
    case 'phone': {
      target.torsoRotX = 0.14;
      target.headRotX = 0.32;
      target.headRotY = -0.18;
      target.shoulderLX = -1.05;
      target.shoulderLZ = 0.05;
      target.elbowLX = -1.75;
      target.shoulderRZ = -0.1;
      target.elbowRX = -0.2;
      target.hipRZ = -0.07;
      target.kneeLX = 0.16;
      break;
    }
    default:
      break;
  }
}

function applyRun (target, anim, motion) {
  const style = MOTION_STYLES[motion] || MOTION_STYLES.default;
  const amount = Math.min(1, anim.moveRatio);
  const phase = anim.runPhase;
  const swing = Math.sin(phase);
  const stride = 0.85 * style.stride;
  target.hipLX = -swing * stride * amount;
  target.hipRX = swing * stride * amount;
  target.kneeLX = 0.15 + Math.max(0, swing) * 1.15 * style.stride * amount;
  target.kneeRX = 0.15 + Math.max(0, -swing) * 1.15 * style.stride * amount;
  target.shoulderLX = swing * 0.75 * style.armSwing * amount;
  target.shoulderRX = -swing * 0.75 * style.armSwing * amount;
  target.elbowLX = -0.9 * amount - 0.3;
  target.elbowRX = -0.9 * amount - 0.3;
  target.hipsY += (Math.pow(Math.abs(Math.cos(phase)), 0.7) * 0.11 * amount - 0.05 * amount) * style.bob;
  target.torsoRotX = 0.08 + 0.3 * style.lean * amount;
  target.headRotX = -0.16 * amount + Math.cos(phase * 2) * 0.03 * amount;
  target.headRotY = 0;
  target.hipsRotY = swing * 0.14 * amount;
  target.torsoRotY = -swing * 0.2 * amount;
  target.torsoRotZ = Math.cos(phase) * 0.05 * style.sway * amount;
  target.shoulderLZ = 0.18 + 0.1 * amount + (motion === 'heavy' ? 0.2 : 0);
  target.shoulderRZ = -0.18 - 0.1 * amount - (motion === 'heavy' ? 0.2 : 0);
  if (style.bowlegs) {
    target.hipLZ = style.bowlegs;
    target.hipRZ = -style.bowlegs;
  }
}

function applyAttackPose (rig, target, anim) {
  const progress = anim.progress;
  const strike = progress < 0.35 ? progress / 0.35 : 1 - ((progress - 0.35) / 0.65) * 0.85;
  const swing = smoothstep(0.18, 0.5, progress);
  const leftSide = anim.combo % 2 === 1;
  switch (anim.pose) {
    case 'punch': {
      if (leftSide) {
        target.shoulderLX = -1.55 * strike - 0.1;
        target.elbowLX = -1.5 * (1 - strike);
        target.shoulderRX = -0.9;
        target.elbowRX = -1.9;
        target.torsoRotY = -0.5 * strike;
      } else {
        target.shoulderRX = -1.55 * strike - 0.1;
        target.elbowRX = -1.5 * (1 - strike);
        target.shoulderLX = -0.9;
        target.elbowLX = -1.9;
        target.torsoRotY = 0.5 * strike;
      }
      target.hipLX = -0.3;
      target.hipRX = 0.25;
      target.kneeLX = 0.35;
      target.torsoRotX = 0.15;
      break;
    }
    case 'thrust': {
      target.shoulderRX = -1.5 * strike - 0.15;
      target.shoulderLX = -1.25 * strike - 0.2;
      target.shoulderLZ = -0.25;
      target.elbowRX = -0.5 * (1 - strike);
      target.elbowLX = -0.9;
      target.weaponX = lerp(rig.weaponRest, rig.weaponForward, Math.min(1, strike * 1.6));
      target.torsoRotY = 0.35 * strike;
      target.hipLX = -0.45;
      target.hipRX = 0.3;
      target.kneeLX = 0.4;
      target.torsoRotX = 0.18;
      break;
    }
    case 'slash': {
      const direction = leftSide ? -1 : 1;
      target.shoulderRX = lerp(-2.7, -0.5, swing);
      target.shoulderRZ = lerp(-0.4, 0.2, swing) * direction;
      target.elbowRX = lerp(-0.8, -0.1, swing);
      target.torsoRotY = lerp(0.6, -0.65, swing) * direction;
      target.shoulderLX = -0.6;
      target.elbowLX = -1.2;
      target.hipLX = -0.4;
      target.kneeLX = 0.35;
      break;
    }
    case 'whip': {
      target.shoulderRX = lerp(-2.9, -1.1, swing);
      target.elbowRX = lerp(-1.6, 0, swing);
      target.torsoRotY = lerp(0.5, -0.3, swing);
      target.torsoRotX = lerp(-0.15, 0.2, swing);
      target.shoulderLX = -0.3;
      target.shoulderLZ = 0.5;
      target.hipLX = -0.35;
      target.kneeLX = 0.3;
      break;
    }
    case 'kick': {
      if (leftSide) {
        target.hipLX = -1.65 * strike;
        target.kneeLX = 1.5 * (1 - strike) + 0.05;
        target.hipRX = 0.15;
        target.kneeRX = 0.3;
      } else {
        target.hipRX = -1.65 * strike;
        target.kneeRX = 1.5 * (1 - strike) + 0.05;
        target.hipLX = 0.15;
        target.kneeLX = 0.3;
      }
      target.torsoRotX = -0.3 * strike;
      target.shoulderLZ = 0.9;
      target.shoulderRZ = -0.9;
      target.elbowLX = -0.6;
      target.elbowRX = -0.6;
      break;
    }
    default:
      break;
  }
  target.hipsY -= 0.05 * strike;
  target.bodyRotX = 0.07 * strike;
}

function applyHeavyPose (rig, target, anim) {
  const progress = anim.progress;
  const windup = 1 - smoothstep(0, 0.4, progress);
  const strike = smoothstep(0.3, 0.55, progress);
  switch (anim.pose) {
    case 'heavySwing': {
      target.torsoRotY = lerp(0.95, -0.95, strike);
      target.shoulderRX = lerp(-2.4, -1.2, strike);
      target.shoulderLX = lerp(-2.2, -1.2, strike);
      target.shoulderRZ = lerp(-0.4, 0.5, strike);
      target.weaponX = lerp(rig.weaponRaised, rig.weaponForward, strike);
      target.hipLX = -0.5;
      target.kneeLX = 0.5;
      target.kneeRX = 0.35;
      target.hipsY -= 0.08;
      break;
    }
    case 'kick': {
      target.hipRX = lerp(0.4, -1.7, strike);
      target.kneeRX = lerp(1.6, 0.05, strike);
      target.hipLX = 0.3;
      target.kneeLX = 0.9;
      target.torsoRotX = lerp(0.2, -0.45, strike);
      target.shoulderLZ = 1.1;
      target.shoulderRZ = -1.1;
      target.bodyRotX = -0.15 * strike;
      break;
    }
    case 'shoulder': {
      target.torsoRotX = 0.55;
      target.torsoRotY = 0.4;
      target.shoulderLX = -0.4;
      target.shoulderLZ = 0.35;
      target.elbowLX = -1.6;
      target.shoulderRX = 0.5;
      target.hipLX = Math.sin(anim.clock * 22) * 0.8;
      target.hipRX = -Math.sin(anim.clock * 22) * 0.8;
      target.kneeLX = 0.6;
      target.kneeRX = 0.6;
      break;
    }
    case 'spin': {
      target.shoulderLZ = 1.45;
      target.shoulderRZ = -1.45;
      target.shoulderRX = -0.3;
      target.elbowLX = 0;
      target.elbowRX = 0;
      target.kneeLX = 0.4;
      target.kneeRX = 0.4;
      target.hipsY -= 0.1;
      break;
    }
    case 'slam': {
      target.shoulderLX = lerp(-3.05, -0.9, strike);
      target.shoulderRX = lerp(-3.05, -0.9, strike);
      target.shoulderLZ = lerp(0.3, -0.2, strike);
      target.shoulderRZ = lerp(-0.3, 0.2, strike);
      target.elbowLX = lerp(-0.6, -0.2, strike);
      target.elbowRX = lerp(-0.6, -0.2, strike);
      target.torsoRotX = lerp(-0.3, 0.6, strike);
      target.kneeLX = lerp(0.1, 0.9, strike);
      target.kneeRX = lerp(0.1, 0.9, strike);
      target.hipLX = lerp(0, -0.6, strike);
      target.hipRX = lerp(0, -0.6, strike);
      target.hipsY -= 0.22 * strike;
      break;
    }
    case 'uppercut': {
      target.hipsY -= 0.25 * windup;
      target.kneeLX = 0.9 * windup + 0.1;
      target.kneeRX = 0.9 * windup + 0.1;
      target.hipLX = -0.7 * windup;
      target.hipRX = -0.5 * windup;
      target.shoulderRX = lerp(-0.2, -2.95, strike);
      target.elbowRX = lerp(-2.1, -0.4, strike);
      target.torsoRotX = lerp(0.4, -0.3, strike);
      target.shoulderLX = -0.8;
      target.elbowLX = -1.8;
      break;
    }
    case 'blast': {
      target.shoulderLX = -1.55;
      target.shoulderRX = -1.55;
      target.shoulderLZ = -0.15;
      target.shoulderRZ = 0.15;
      target.elbowLX = -0.1 * windup;
      target.elbowRX = -0.1 * windup;
      target.torsoRotX = lerp(0.1, -0.15, strike);
      target.hipLX = -0.35;
      target.kneeLX = 0.3;
      target.hipRX = 0.3;
      break;
    }
    case 'whip': {
      target.shoulderRX = lerp(-3, -0.9, strike);
      target.elbowRX = lerp(-1.4, 0, strike);
      target.torsoRotY = lerp(0.8, -0.6, strike);
      target.shoulderLZ = 0.6;
      target.hipLX = -0.4;
      target.kneeLX = 0.4;
      break;
    }
    default: {
      applyAttackPose(rig, target, anim);
      break;
    }
  }
}

function applySkillPose (rig, target, anim) {
  const progress = anim.progress;
  const amount = smoothstep(0, 0.35, progress);
  switch (anim.pose) {
    case 'throw': {
      target.shoulderRX = lerp(-2.9, -1.2, smoothstep(0.25, 0.5, progress));
      target.elbowRX = lerp(-1.4, 0, smoothstep(0.25, 0.5, progress));
      target.torsoRotY = lerp(0.6, -0.5, smoothstep(0.25, 0.5, progress));
      target.shoulderLX = -1.1;
      target.hipLX = -0.5;
      target.kneeLX = 0.4;
      target.weaponX = rig.weaponForward;
      break;
    }
    case 'raise': {
      target.shoulderLX = -2.9 * amount;
      target.shoulderRX = -2.9 * amount;
      target.shoulderLZ = 0.4;
      target.shoulderRZ = -0.4;
      target.elbowLX = -0.2;
      target.elbowRX = -0.2;
      target.torsoRotX = -0.2 * amount;
      target.headRotX = -0.3 * amount;
      target.weaponX = rig.weaponRaised;
      break;
    }
    case 'stomp': {
      target.hipRX = -1.3 * (1 - smoothstep(0.3, 0.55, progress));
      target.kneeRX = 1.2 * (1 - smoothstep(0.3, 0.55, progress));
      target.shoulderLZ = 1;
      target.shoulderRZ = -1;
      target.torsoRotX = 0.25;
      break;
    }
    case 'phone': {
      target.shoulderLX = -0.4;
      target.shoulderLZ = -0.6;
      target.elbowLX = -2.5;
      target.headRotY = 0.25;
      target.shoulderRZ = -0.5;
      break;
    }
    case 'taunt': {
      target.shoulderLZ = 1.2 + Math.sin(anim.clock * 14) * 0.25;
      target.shoulderRZ = -1.2 - Math.sin(anim.clock * 14) * 0.25;
      target.elbowLX = -1.4;
      target.elbowRX = -1.4;
      target.hipsY += Math.abs(Math.sin(anim.clock * 9)) * 0.12;
      target.torsoRotZ = Math.sin(anim.clock * 9) * 0.15;
      break;
    }
    default: {
      target.shoulderLX = -1.5 * amount;
      target.shoulderRX = -1.5 * amount;
      target.shoulderLZ = -0.2;
      target.shoulderRZ = 0.2;
      target.elbowLX = -0.15;
      target.elbowRX = -0.15;
      target.hipLX = -0.35;
      target.kneeLX = 0.3;
      break;
    }
  }
}

export function animateHumanoid (rig, anim, delta) {
  const target = resetTarget(rig, anim);
  let directSpin = null;
  let directRoll = null;
  let blendRate = 20;
  switch (anim.state) {
    case 'idle':
      applyStance(rig, target, anim);
      break;
    case 'run':
      applyRun(target, anim, rig.motion);
      break;
    case 'jump':
    case 'fall': {
      const rising = anim.verticalVelocity > 0;
      target.hipLX = -0.8;
      target.hipRX = rising ? -0.15 : 0.2;
      target.kneeLX = 1.2;
      target.kneeRX = rising ? 0.6 : 0.3;
      target.shoulderLX = rising ? -2.5 : -0.5;
      target.shoulderRX = rising ? -2.2 : -0.5;
      target.shoulderLZ = rising ? 0.3 : 1.1;
      target.shoulderRZ = rising ? -0.3 : -1.1;
      target.torsoRotX = rising ? -0.1 : 0.1;
      break;
    }
    case 'attack':
      applyAttackPose(rig, target, anim);
      blendRate = 28;
      break;
    case 'heavy':
      applyHeavyPose(rig, target, anim);
      blendRate = 26;
      if (anim.pose === 'spin') {
        directSpin = anim.progress * Math.PI * 3;
      }
      break;
    case 'skill':
    case 'ult':
      applySkillPose(rig, target, anim);
      if (anim.pose === 'spin') {
        directSpin = anim.clock * 18;
        target.shoulderLZ = 1.45;
        target.shoulderRZ = -1.45;
      }
      break;
    case 'spin':
      directSpin = anim.clock * 18;
      target.shoulderLZ = 1.45;
      target.shoulderRZ = -1.45;
      target.shoulderRX = -0.3;
      target.kneeLX = 0.4;
      target.kneeRX = 0.4;
      break;
    case 'block':
      target.shoulderLX = -1.35;
      target.shoulderLZ = -0.55;
      target.elbowLX = -1.7;
      target.shoulderRX = -1.35;
      target.shoulderRZ = 0.55;
      target.elbowRX = -1.7;
      target.torsoRotX = 0.18;
      target.hipsY -= 0.1;
      target.kneeLX = 0.45;
      target.kneeRX = 0.45;
      target.hipLX = -0.35;
      target.hipRX = 0.1;
      break;
    case 'dodge':
      directRoll = anim.progress * Math.PI * 2;
      target.hipLX = -1.6;
      target.hipRX = -1.6;
      target.kneeLX = 2.1;
      target.kneeRX = 2.1;
      target.shoulderLX = -1.6;
      target.shoulderRX = -1.6;
      target.elbowLX = -1.8;
      target.elbowRX = -1.8;
      target.hipsY -= 0.15;
      blendRate = 30;
      break;
    case 'dash':
      target.torsoRotX = 0.6;
      target.shoulderLX = 0.7;
      target.shoulderRX = 0.7;
      target.hipLX = -0.9;
      target.kneeLX = 0.8;
      target.hipRX = 0.6;
      target.kneeRX = 0.4;
      break;
    case 'fly':
      target.torsoRotX = 0.35;
      target.shoulderLX = 0.6;
      target.shoulderRX = 0.6;
      target.shoulderLZ = 0.25;
      target.shoulderRZ = -0.25;
      target.hipLX = 0.15;
      target.hipRX = 0.15;
      target.kneeLX = 0.2;
      target.kneeRX = 0.2;
      break;
    case 'hit':
      target.torsoRotX = -0.4;
      target.headRotX = -0.3;
      target.shoulderLZ = 0.8;
      target.shoulderRZ = -0.8;
      target.hipsY -= 0.06;
      target.kneeLX = 0.3;
      target.kneeRX = 0.3;
      blendRate = 30;
      break;
    case 'stunned':
      target.headRotY = Math.sin(anim.clock * 6) * 0.4;
      target.torsoRotZ = Math.sin(anim.clock * 3) * 0.12;
      target.shoulderLZ = 0.4;
      target.shoulderRZ = -0.4;
      break;
    case 'windup':
      target.shoulderLX = -2.5;
      target.shoulderRX = -2.5;
      target.shoulderLZ = 0.4;
      target.shoulderRZ = -0.4;
      target.torsoRotX = -0.25;
      target.hipsY -= 0.06;
      target.kneeLX = 0.3;
      target.kneeRX = 0.3;
      break;
    case 'enemyAttack':
      target.shoulderLX = -1.5;
      target.shoulderRX = -1.5;
      target.elbowLX = -0.1;
      target.elbowRX = -0.1;
      target.torsoRotX = 0.45;
      target.hipLX = -0.5;
      target.kneeLX = 0.4;
      blendRate = 30;
      break;
    case 'climb':
      target.shoulderLX = -2.3;
      target.shoulderRX = -2.3;
      target.elbowLX = -1.2;
      target.elbowRX = -1.2;
      target.hipLX = -1.3;
      target.hipRX = -1.3;
      target.kneeLX = 1.5;
      target.kneeRX = 1.5;
      target.shoulderRX += Math.sin(anim.clock * 30) * 0.6;
      break;
    case 'scared': {
      const hop = Math.sin(Math.min(1, anim.progress) * Math.PI);
      target.bodyY = BODY_PIVOT + hop * 0.7;
      target.shoulderLX = -2.8;
      target.shoulderRX = -2.8;
      target.shoulderLZ = 0.4 + Math.sin(anim.clock * 40) * 0.4;
      target.shoulderRZ = -0.4 - Math.sin(anim.clock * 40) * 0.4;
      target.hipLX = -1 + Math.sin(anim.clock * 30) * 0.5;
      target.hipRX = -0.2 - Math.sin(anim.clock * 30) * 0.5;
      target.kneeLX = 1.3;
      target.kneeRX = 1.1;
      target.headRotX = -0.4;
      break;
    }
    case 'victory':
      target.shoulderRX = -3;
      target.shoulderRZ = -0.2;
      target.shoulderLZ = 0.7;
      target.elbowLX = -2;
      target.bodyY = BODY_PIVOT + Math.abs(Math.sin(anim.clock * 5)) * 0.18;
      break;
    case 'dead':
      target.bodyRotX = -Math.PI / 2;
      target.bodyY = 0.3;
      target.shoulderLZ = 1.3;
      target.shoulderRZ = -1.3;
      target.hipLZ = 0.3;
      target.hipRZ = -0.3;
      blendRate = 9;
      break;
    default:
      break;
  }

  const pose = rig.pose;
  const blend = 1 - Math.exp(-delta * blendRate);
  for (const key in target) {
    pose[key] += (target[key] - pose[key]) * blend;
  }

  rig.body.position.y = pose.bodyY;
  rig.body.rotation.x = directRoll !== null ? directRoll : pose.bodyRotX;
  rig.body.rotation.z = pose.bodyRotZ;
  rig.hips.position.y = pose.hipsY;
  rig.hips.rotation.x = pose.hipsRotX;
  rig.hips.rotation.y = directSpin !== null ? directSpin : pose.hipsRotY;
  if (directSpin !== null) {
    pose.hipsRotY = 0;
  }
  rig.torso.rotation.set(pose.torsoRotX, pose.torsoRotY, pose.torsoRotZ);
  rig.head.rotation.set(pose.headRotX, pose.headRotY, 0);
  rig.shoulderL.rotation.set(pose.shoulderLX, 0, pose.shoulderLZ);
  rig.shoulderR.rotation.set(pose.shoulderRX, 0, pose.shoulderRZ);
  rig.elbowL.rotation.x = pose.elbowLX;
  rig.elbowR.rotation.x = pose.elbowRX;
  rig.hipL.rotation.set(pose.hipLX, 0, pose.hipLZ);
  rig.hipR.rotation.set(pose.hipRX, 0, pose.hipRZ);
  rig.kneeL.rotation.x = pose.kneeLX;
  rig.kneeR.rotation.x = pose.kneeRX;
  if (rig.weapon) {
    rig.weapon.rotation.x = pose.weaponX;
  }
  if (rig.onAnimate) {
    rig.onAnimate(anim, delta);
  }
}

export function makeLOD (levels) {
  const lod = new THREE.LOD();
  for (const level of levels) {
    lod.addLevel(level.object, level.distance);
  }
  return lod;
}

/**
 * Crea un InstancedMesh (una sola llamada de dibujo) para objetos repetidos del escenario.
 */
export function createInstanced (geometry, material, transforms, options = {}) {
  const group = new THREE.Group();
  const count = transforms.length;
  if (count === 0) {
    return group;
  }
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const helper = new THREE.Object3D();
  const color = new THREE.Color();
  transforms.forEach((transform, index) => {
    helper.position.set(transform.position[0], transform.position[1], transform.position[2]);
    if (transform.rotation) {
      helper.rotation.set(transform.rotation[0], transform.rotation[1], transform.rotation[2]);
    } else {
      helper.rotation.set(0, 0, 0);
    }
    if (Array.isArray(transform.scale)) {
      helper.scale.set(transform.scale[0], transform.scale[1], transform.scale[2]);
    } else {
      helper.scale.setScalar(transform.scale || 1);
    }
    helper.updateMatrix();
    mesh.setMatrixAt(index, helper.matrix);
    if (transform.color !== undefined) {
      mesh.setColorAt(index, color.setHex(transform.color));
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.castShadow = Boolean(options.castShadow);
  mesh.receiveShadow = Boolean(options.receiveShadow);
  mesh.computeBoundingSphere();
  group.add(mesh);
  group.userData.mesh = mesh;
  if (options.outline) {
    const outline = new THREE.InstancedMesh(geometry, getOutlineMaterial(options.outlineThickness || 0.05), count);
    outline.instanceMatrix.copy(mesh.instanceMatrix);
    outline.instanceMatrix.needsUpdate = true;
    outline.userData.isOutline = true;
    outline.visible = outlinesEnabled;
    outline.computeBoundingSphere();
    group.add(outline);
    group.userData.outline = outline;
  }
  return group;
}
