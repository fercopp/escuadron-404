import * as THREE from 'three';
import { toonMaterial, cachedGeometry, setBlobOpacity, swayUniform } from '../game/ModelKit.js';
import { cloudGeometry, Scenery } from '../world/Scenery.js';

const SKY_VERTEX = `
varying vec3 vDirection;
void main () {
  vDirection = normalize(position);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  gl_Position.z = gl_Position.w;
}
`;

const SKY_FRAGMENT = `
uniform vec3 topColor;
uniform vec3 bottomColor;
uniform vec3 sunColor;
uniform vec3 sunDirection;
uniform float bands;
varying vec3 vDirection;
void main () {
  vec3 direction = normalize(vDirection);
  float height = clamp(direction.y * 1.4 + 0.08, 0.0, 1.0);
  float stepped = floor(height * bands) / bands;
  vec3 color = mix(bottomColor, topColor, mix(height, stepped, 0.65));
  float sunAmount = max(dot(direction, normalize(sunDirection)), 0.0);
  color += sunColor * (pow(sunAmount, 48.0) * 0.6 + pow(sunAmount, 6.0) * 0.15);
  color = mix(color, vec3(1.0), smoothstep(0.9993, 0.9996, sunAmount));
  if (direction.y < 0.0) {
    color = mix(color, bottomColor * 0.55, clamp(-direction.y * 3.0, 0.0, 1.0));
  }
  gl_FragColor = vec4(color, 1.0);
}
`;

export class SceneManager {
  constructor (engine, host) {
    this.engine = engine;
    this.host = host;
    this.pixelRatio = 1;
    this.shadowsEnabled = false;
    this.quality = null;
    this.handleResize = this.handleResize.bind(this);
  }

  init (antialias = true) {
    const renderer = new THREE.WebGLRenderer({ antialias, powerPreference: 'high-performance', stencil: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.enabled = false;
    this.host.appendChild(renderer.domElement);
    this.renderer = renderer;

    renderer.domElement.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.engine.onContextLost();
    });
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      window.location.reload();
    });

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 320);
    this.camera.position.set(0, 6, 12);

    this.hemiLight = new THREE.HemisphereLight(0xc7a8ff, 0x403040, 1.1);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe2b8, 2.4);
    this.sunOffset = new THREE.Vector3(14, 30, 16);
    this.sunLight.position.copy(this.sunOffset);
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.radius = 3;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.camera.left = -20;
    this.sunLight.shadow.camera.right = 20;
    this.sunLight.shadow.camera.top = 20;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 80;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9fd8ff, 1.1);
    this.rimLight.position.set(-16, 12, -18);
    this.scene.add(this.rimLight);

    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x2c1460) },
      bottomColor: { value: new THREE.Color(0xff8a5c) },
      sunColor: { value: new THREE.Color(0xffd9a0) },
      sunDirection: { value: this.sunOffset.clone().normalize() },
      bands: { value: 400 }
    };
    const skyMaterial = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(250, 24, 14), skyMaterial);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    this.scene.fog = new THREE.Fog(0xd5ecf7, 45, 150);
    this.buildClouds();

    this.levelRoot = new THREE.Group();
    this.levelRoot.name = 'level-root';
    this.scene.add(this.levelRoot);

    this.showcaseRoot = new THREE.Group();
    this.showcaseRoot.name = 'showcase-root';
    this.scene.add(this.showcaseRoot);
    this.buildShowcase();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this.handleResize);
    }
    this.handleResize();
  }

  buildClouds () {
    const data = new Uint8Array([175, 175, 255, 255]);
    const gradient = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
    this.cloudMaterial = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: gradient, fog: false });
    this.cloudMaterial.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  float rimAmount = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);\n  totalEmissiveRadiance += diffuseColor.rgb * (0.12 + 0.5 * smoothstep(0.5, 0.9, rimAmount));'
      );
    };
    this.cloudMaterial.customProgramCacheKey = () => 'toon-cloud';
    this.clouds = new THREE.Group();
    const count = 14;
    for (let index = 0; index < count; index += 1) {
      const cloud = new THREE.Mesh(cloudGeometry(index % 5), this.cloudMaterial);
      const angle = (index / count) * Math.PI * 2 + Math.sin(index * 7.3) * 0.25;
      const distance = 135 + (index % 4) * 20;
      cloud.position.set(Math.cos(angle) * distance, 32 + (index % 5) * 9, Math.sin(angle) * distance);
      cloud.rotation.y = -angle + Math.PI / 2;
      cloud.scale.setScalar(1.3 + (index % 3) * 0.45);
      cloud.renderOrder = -5;
      cloud.frustumCulled = false;
      this.clouds.add(cloud);
    }
    this.scene.add(this.clouds);
  }

  tickWind (delta) {
    swayUniform.value += delta;
  }

  updateClouds (delta) {
    if (this.clouds) {
      this.clouds.rotation.y += delta * 0.004;
    }
  }

  buildShowcase () {
    const stageMaterial = toonMaterial(0xffd21f);
    const ringMaterial = toonMaterial(0x0b0710);
    const stage = new THREE.Mesh(cachedGeometry('showcase-stage', () => new THREE.CylinderGeometry(3.2, 3.6, 0.5, 40)), stageMaterial);
    stage.position.y = -0.25;
    stage.receiveShadow = true;
    this.showcaseRoot.add(stage);
    const ring = new THREE.Mesh(cachedGeometry('showcase-ring', () => new THREE.TorusGeometry(3.25, 0.12, 6, 48)), ringMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    this.showcaseRoot.add(ring);
    const floor = new THREE.Mesh(cachedGeometry('showcase-floor', () => new THREE.CircleGeometry(60, 32)), toonMaterial(0xe6dccd));
    floor.receiveShadow = true;
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.5;
    this.showcaseRoot.add(floor);
    const pillarGeometry = cachedGeometry('showcase-pillar', () => new THREE.BoxGeometry(1.2, 14, 1.2));
    const pillarMaterial = toonMaterial(0x8fb8f0);
    for (let index = 0; index < 10; index += 1) {
      const angle = (index / 10) * Math.PI * 2;
      const pillar = new THREE.Mesh(pillarGeometry, pillarMaterial);
      pillar.position.set(Math.cos(angle) * 22, 6, Math.sin(angle) * 22 - 6);
      pillar.scale.y = 0.6 + (index % 3) * 0.3;
      this.showcaseRoot.add(pillar);
    }
    this.showcaseSlot = new THREE.Group();
    this.showcaseRoot.add(this.showcaseSlot);
    const decor = new Scenery({ root: this.showcaseRoot, density: 0.8, addCollider () {}, scatterInside () { return []; } });
    const palms = [];
    for (let index = 0; index < 9; index += 1) {
      const angle = (index / 9) * Math.PI * 2 + 0.3;
      const distance = 11 + (index % 3) * 4;
      const point = { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance - 6 };
      if (Math.abs(point.x) < 7 && point.z < 0) {
        continue;
      }
      palms.push(point);
    }
    decor.palms(palms, [1.0, 1.4]);
    const behindStage = (point) => point.z < -1.5 || Math.abs(point.x) > 9;
    decor.grass(5, 20, 200, undefined, behindStage);
    decor.flowers(5.5, 18, 70, undefined, behindStage);
    decor.mountains(12, 120, 160, 0x9aa0d8, 0xc4c8f0, [26, 46]);
  }

  setShowcaseVisible (visible) {
    this.showcaseRoot.visible = visible;
    if (visible) {
      this.setPalette({ skyTop: 0x1f8fd6, skyBottom: 0xc6ecff, fog: 0xd5ecf7, fogNear: 40, fogFar: 160, sun: 0xfff1dc, sunIntensity: 3.0, hemiSky: 0xbcd4ff, hemiGround: 0xb9a4d9, hemiIntensity: 1.5, clouds: 0xffffff });
      this.sunLight.target.position.set(0, 0, 0);
      this.sunLight.position.copy(this.sunOffset);
    }
  }

  setPalette (palette) {
    this.skyUniforms.topColor.value.setHex(palette.skyTop);
    this.skyUniforms.bottomColor.value.setHex(palette.skyBottom);
    this.skyUniforms.sunColor.value.setHex(palette.sun || 0xffffff);
    this.scene.fog.color.setHex(palette.fog);
    this.scene.fog.near = palette.fogNear;
    this.scene.fog.far = palette.fogFar;
    this.sunLight.color.setHex(palette.sun || 0xffffff);
    this.sunLight.intensity = palette.sunIntensity || 2.2;
    this.baseSunIntensity = this.sunLight.intensity;
    this.hemiLight.color.setHex(palette.hemiSky);
    this.hemiLight.groundColor.setHex(palette.hemiGround);
    this.hemiLight.intensity = palette.hemiIntensity || 1.1;
    if (this.clouds) {
      this.clouds.visible = palette.clouds !== undefined;
      this.cloudMaterial.color.setHex(palette.clouds || 0xffffff);
    }
    this.baseHemiIntensity = this.hemiLight.intensity;
  }

  pulseLight (amount) {
    this.hemiLight.intensity = this.baseHemiIntensity + amount;
  }

  relaxLight (delta) {
    if (this.baseHemiIntensity === undefined) {
      return;
    }
    this.hemiLight.intensity += (this.baseHemiIntensity - this.hemiLight.intensity) * Math.min(1, delta * 6);
  }

  applyQuality (preset) {
    this.quality = preset;
    const wantShadows = Boolean(preset.shadows);
    if (wantShadows !== this.shadowsEnabled) {
      this.shadowsEnabled = wantShadows;
      this.renderer.shadowMap.enabled = wantShadows;
      this.sunLight.castShadow = wantShadows;
      this.scene.traverse((object) => {
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            material.needsUpdate = true;
          }
        }
      });
    }
    this.host.classList.toggle('is-graded', Boolean(preset.filter));
    setBlobOpacity(wantShadows ? 0.12 : 0.34);
    this.sunLight.shadow.mapSize.set(preset.shadowSize || 1024, preset.shadowSize || 1024);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
  }

  setPixelRatio (ratio) {
    const clamped = Math.max(0.75, Math.min(ratio, 3));
    if (Math.abs(clamped - this.pixelRatio) < 0.01 && this.renderer.getPixelRatio() === clamped) {
      return;
    }
    this.pixelRatio = clamped;
    this.renderer.setPixelRatio(clamped);
    this.handleResize();
  }

  handleResize () {
    const width = this.host.clientWidth || window.innerWidth;
    const height = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.fov = this.camera.aspect < 1 ? 64 : 50;
    this.camera.updateProjectionMatrix();
    this.engine.onResize(width, height);
  }

  followShadow (position) {
    this.sunLight.target.position.copy(position);
    this.sunLight.position.copy(position).add(this.sunOffset);
  }

  clearLevel () {
    while (this.levelRoot.children.length > 0) {
      this.levelRoot.remove(this.levelRoot.children[0]);
    }
  }

  render () {
    this.sky.position.copy(this.camera.position);
    this.clouds.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.renderer.render(this.scene, this.camera);
  }

  get drawCalls () {
    return this.renderer.info.render.calls;
  }
}
