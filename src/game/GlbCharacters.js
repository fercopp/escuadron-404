import * as THREE from 'three';
import { toonMaterial, makePatternTexture } from './ModelKit.js';

const patternCache = new Map();

function repeatingPattern (kind, base, accent) {
  const key = `${kind}|${base}|${accent || 0}`;
  if (!patternCache.has(key)) {
    const texture = makePatternTexture(kind, base, accent).clone();
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(0.7, 0.7);
    texture.needsUpdate = true;
    patternCache.set(key, texture);
  }
  return patternCache.get(key);
}

/**
 * Personajes esculpidos en Blender (GLB con esqueleto).
 * El rig procedural sigue calculando la animación y cada hueso del GLB copia el movimiento
 * de su grupo equivalente, así todas las poses, combos y gags existentes funcionan sin cambios.
 */

const BONE_TO_RIG = {
  body: 'body',
  hips: 'hips',
  torso: 'torso',
  neck: 'neck',
  head: 'head',
  shoulderL: 'shoulderL',
  shoulderR: 'shoulderR',
  elbowL: 'elbowL',
  elbowR: 'elbowR',
  hipL: 'hipL',
  hipR: 'hipR',
  kneeL: 'kneeL',
  kneeR: 'kneeR'
};

const OUTLINE_SKINNED_VERTEX = `
uniform float thickness;
#include <common>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
void main () {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  transformed += normalize(objectNormal) * thickness;
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const OUTLINE_SKINNED_FRAGMENT = `
uniform vec3 color;
#include <fog_pars_fragment>
void main () {
  gl_FragColor = vec4(color, 1.0);
  #include <fog_fragment>
}
`;

// Small face details (eye shine, irises, teeth) read better without the inverted hull outline.
const NO_OUTLINE_MATERIALS = new Set(['eye-shine', 'iris', 'pupil', 'teeth', 'tongue', 'blush', 'lash']);

let outlineSkinnedMaterial = null;
let gradientMap = null;
const faceMaterialCache = new Map();
const toonCache = new Map();

function getOutlineSkinnedMaterial () {
  if (!outlineSkinnedMaterial) {
    outlineSkinnedMaterial = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { thickness: { value: 0.016 }, color: { value: new THREE.Color(0x1e1638) } }
      ]),
      vertexShader: OUTLINE_SKINNED_VERTEX,
      fragmentShader: OUTLINE_SKINNED_FRAGMENT,
      side: THREE.BackSide,
      fog: true
    });
  }
  return outlineSkinnedMaterial;
}

function getGradientMap () {
  if (!gradientMap) {
    const data = new Uint8Array([150, 150, 255, 255]);
    gradientMap = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.generateMipmaps = false;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

function faceToonMaterial (faceTexture, skinColor) {
  const key = `${faceTexture.uuid}|${skinColor}`;
  if (!faceMaterialCache.has(key)) {
    const texture = faceTexture.clone();
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    const material = new THREE.MeshToonMaterial({ color: skinColor, map: texture, gradientMap: getGradientMap() });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#ifdef USE_MAP\n  vec4 sampledDiffuseColor = texture2D( map, vMapUv );\n  diffuseColor.rgb = mix( diffuseColor.rgb, sampledDiffuseColor.rgb, sampledDiffuseColor.a );\n#endif'
      ).replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  float rimAmount = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);\n  totalEmissiveRadiance += diffuseColor.rgb * 0.4 * smoothstep(0.55, 0.95, rimAmount);'
      );
    };
    material.customProgramCacheKey = () => 'toon-face-blend';
    faceMaterialCache.set(key, material);
  }
  return faceMaterialCache.get(key);
}

function celMaterial (color, map, normalMap) {
  const material = new THREE.MeshToonMaterial({ color, gradientMap: getGradientMap() });
  if (map) {
    material.map = map;
  }
  if (normalMap) {
    material.normalMap = normalMap;
    material.normalScale.set(0.8, 0.8);
  }
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  float rimAmount = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);\n  totalEmissiveRadiance += diffuseColor.rgb * 0.38 * smoothstep(0.58, 0.92, rimAmount);'
    );
  };
  material.customProgramCacheKey = () => 'toon-glb';
  return material;
}

function convertMaterial (source, options) {
  const named = options.textures || {};
  if (source.name === 'face' && !named.face && options.faceTexture) {
    return faceToonMaterial(options.faceTexture, options.skinColor);
  }
  let map = source.map || null;
  let color = source.color.clone();
  if (named[source.name]) {
    map = named[source.name];
    color = new THREE.Color(0xffffff);
  }
  if (source.name === 'face' && named.face) {
    map = named.face;
    color = new THREE.Color(0xffffff);
  }
  const look = options.look || {};
  const patternKey = `${source.name}Pattern`;
  if (!map && look[patternKey]) {
    map = repeatingPattern(look[patternKey], look[source.name], look.torsoAccent);
    color = new THREE.Color(0xffffff);
  }
  if (!map && source.name === 'vest') {
    map = repeatingPattern('cow', 0xffffff);
    color = new THREE.Color(0xffffff);
  }
  const normalMap = source.name.includes('scales') ? named['scales-normal'] || null : null;
  return celMaterial(color, map, normalMap);
}

/**
 * Luz de estudio para los materiales físicos de los personajes de Blender.
 */
export async function createEnvironment (renderer) {
  try {
    const module = await import('three/addons/environments/RoomEnvironment.js');
    const generator = new THREE.PMREMGenerator(renderer);
    const texture = generator.fromScene(new module.RoomEnvironment(), 0.04).texture;
    generator.dispose();
    return texture;
  } catch (error) {
    console.warn('[Escuadron404] Sin entorno de luz.', error);
    return null;
  }
}

/**
 * Carga los módulos de GLTF bajo demanda. Si el CDN no responde, el juego sigue con los modelos procedurales.
 */
export async function loadGlbModules () {
  try {
    const [loaderModule, meshoptModule, skeletonModule] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
      import('three/addons/utils/SkeletonUtils.js')
    ]);
    await meshoptModule.MeshoptDecoder.ready;
    const loader = new loaderModule.GLTFLoader();
    loader.setMeshoptDecoder(meshoptModule.MeshoptDecoder);
    return { loader, clone: skeletonModule.clone };
  } catch (error) {
    console.warn('[Escuadron404] Sin modelos GLB, se usan los procedurales.', error);
    window.__escuadronGlbError = String(error && error.message ? error.message : error);
    return null;
  }
}

/**
 * Reemplaza las mallas del rig procedural por el personaje esculpido y conecta sus huesos.
 */
export function attachGlbCharacter (rig, template, options) {
  options.textures = template.textures || {};
  const spread = THREE.MathUtils.degToRad(options.armSpread || 0);
  rig.armSpread = spread;

  const removable = [];
  rig.root.traverse((object) => {
    if (object.isMesh) {
      removable.push(object);
    }
  });
  for (const mesh of removable) {
    mesh.parent.remove(mesh);
  }
  rig.meshes.length = 0;

  rig.shoulderL.rotation.set(0, 0, spread);
  rig.shoulderR.rotation.set(0, 0, -spread);
  rig.root.updateMatrixWorld(true);

  const scene = template.clone(template.scene);
  rig.root.add(scene);
  rig.root.updateMatrixWorld(true);

  const rootInverse = new THREE.Matrix4().copy(rig.root.matrixWorld).invert();
  const links = [];
  const relative = (object) => new THREE.Matrix4().multiplyMatrices(rootInverse, object.matrixWorld);

  scene.traverse((object) => {
    if (object.isSkinnedMesh) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const converted = materials.map((material) => convertMaterial(material, options));
      object.material = converted.length === 1 ? converted[0] : converted;
      object.castShadow = true;
      object.receiveShadow = false;
      object.frustumCulled = false;
      rig.meshes.push(object);
      const sourceName = materials[0] && materials[0].name ? materials[0].name : '';
      const isFineDetail = NO_OUTLINE_MATERIALS.has(sourceName);
      if (options.withOutline !== false && !isFineDetail) {
        const outline = new THREE.SkinnedMesh(object.geometry, getOutlineSkinnedMaterial());
        outline.bind(object.skeleton, object.bindMatrix);
        outline.userData.isOutline = true;
        outline.castShadow = false;
        outline.frustumCulled = false;
        outline.visible = options.outlines !== false;
        object.parent.add(outline);
      }
    }
    if (object.isBone && BONE_TO_RIG[object.name] && rig[BONE_TO_RIG[object.name]]) {
      const group = rig[BONE_TO_RIG[object.name]];
      const groupRest = relative(group);
      links.push({
        bone: object,
        group,
        offset: new THREE.Matrix4().copy(groupRest).invert().multiply(relative(object)),
        desired: new THREE.Matrix4()
      });
    }
  });

  const linkByBone = new Map(links.map((link) => [link.bone, link]));
  const parentRest = new Map();
  for (const link of links) {
    if (!linkByBone.has(link.bone.parent)) {
      parentRest.set(link.bone, relative(link.bone.parent));
    }
  }
  const order = [];
  scene.traverse((object) => {
    if (linkByBone.has(object)) {
      order.push(linkByBone.get(object));
    }
  });

  const rootInverseNow = new THREE.Matrix4();
  const parentInverse = new THREE.Matrix4();
  const local = new THREE.Matrix4();

  rig.glbUpdate = () => {
    rig.shoulderL.rotation.z += spread;
    rig.shoulderR.rotation.z -= spread;
    rig.root.updateMatrixWorld(true);
    rootInverseNow.copy(rig.root.matrixWorld).invert();
    for (const link of order) {
      link.desired.multiplyMatrices(rootInverseNow, link.group.matrixWorld).multiply(link.offset);
      const parentLink = linkByBone.get(link.bone.parent);
      if (parentLink) {
        parentInverse.copy(parentLink.desired).invert();
      } else {
        parentInverse.copy(parentRest.get(link.bone)).invert();
      }
      local.multiplyMatrices(parentInverse, link.desired);
      local.decompose(link.bone.position, link.bone.quaternion, link.bone.scale);
    }
  };

  rig.shoulderL.rotation.set(0, 0, 0);
  rig.shoulderR.rotation.set(0, 0, 0);
  rig.isGlb = true;
  rig.glbScene = scene;
  return rig;
}

/**
 * Atajo para rigs que no pasan por CharacterManager (San Nava y Roberto): conecta el GLB y envuelve la animación.
 */
export function upgradeRigWithModel (rig, template, options) {
  if (!template) {
    return rig;
  }
  attachGlbCharacter(rig, template, options);
  const baseAnimate = rig.animate;
  rig.animate = (anim, delta) => {
    baseAnimate(anim, delta);
    rig.glbUpdate();
  };
  rig.glbUpdate();
  return rig;
}
