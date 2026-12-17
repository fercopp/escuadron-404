import * as THREE from 'three';
import { loadGlbModules, createEnvironment } from '../game/GlbCharacters.js';

/**
 * Carga progresiva de recursos. Las caras se cargan en WebP (texturas comprimidas y ligeras)
 * y si alguna falla se genera un respaldo con sus iniciales para que el juego nunca se bloquee.
 * Para agregar modelos GLTF en el futuro, registrar aquí un método loadModel con GLTFLoader.
 */
function withTimeout (promise, milliseconds) {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('tiempo agotado'));
    }, milliseconds);
    promise.then((value) => {
      window.clearTimeout(timer);
      resolve(value);
    }, (error) => {
      window.clearTimeout(timer);
      reject(error);
    });
  });
}

export class AssetLoader {
  constructor () {
    this.loader = new THREE.TextureLoader();
    this.textures = new Map();
    this.faceBasePath = 'faces/';
    this.maxAnisotropy = 1;
    this.models = new Map();
  }

  async loadModels (entries, onProgress) {
    if (!entries.length) {
      return;
    }
    if (!this.modelErrors) {
      this.modelErrors = [];
    }
    if (!this.pendingModels) {
      this.pendingModels = new Map();
    }
    if (!this.glbModules) {
      this.glbModules = await loadGlbModules();
    }
    const modules = this.glbModules;
    if (!modules) {
      this.modelErrors.push(`modulos GLTF: ${window.__escuadronGlbError || 'no disponibles'}`);
      return;
    }
    let finishedCount = 0;
    const tasks = entries.map((entry) => {
      if (!this.pendingModels.has(entry.id)) {
        const task = (async () => {
          try {
            const [gltf, textures] = await Promise.all([
              withTimeout(this.parseModel(modules.loader, entry.path), 30000),
              this.loadModelTextures(entry.textures || {})
            ]);
            this.models.set(entry.id, { scene: gltf.scene, clone: modules.clone, textures });
            if (this.onModelReady) {
              this.onModelReady(entry.id);
            }
          } catch (error) {
            console.warn('[Escuadron404] No se pudo cargar el modelo', entry.path, error);
            this.modelErrors.push(`${entry.id}: ${error && error.message ? error.message : error}`);
          }
        })();
        this.pendingModels.set(entry.id, task);
      }
      return this.pendingModels.get(entry.id).then(() => {
        finishedCount += 1;
        if (onProgress) {
          onProgress(finishedCount / entries.length);
        }
      });
    });
    await Promise.all(tasks);
  }

  async parseModel (loader, path) {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const encoded = (await response.text()).trim();
    const binary = window.atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new Promise((resolve, reject) => {
      loader.parse(bytes.buffer, '', resolve, reject);
    });
  }

  loadModelTextures (paths) {
    const names = Object.keys(paths);
    const textures = {};
    const tasks = names.map((name) => {
      return new Promise((resolve) => {
        this.loader.load(
          paths[name],
          (texture) => {
            texture.colorSpace = name.endsWith('-normal') ? THREE.NoColorSpace : THREE.SRGBColorSpace;
            texture.flipY = false;
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.anisotropy = this.maxAnisotropy;
            if (name.includes('scales')) {
              texture.repeat.set(0.55, 0.55);
            }
            texture.needsUpdate = true;
            textures[name] = texture;
            resolve();
          },
          undefined,
          () => {
            resolve();
          }
        );
      });
    });
    return Promise.all(tasks).then(() => textures);
  }

  async createEnvironment (renderer) {
    if (!this.models.size) {
      return null;
    }
    return createEnvironment(renderer);
  }

  getModel (id) {
    return this.models.get(id) || null;
  }

  facePath (faceId) {
    return `${this.faceBasePath}${faceId}.webp`;
  }

  loadFaces (faceIds, onProgress) {
    let loadedCount = 0;
    const tasks = faceIds.map((faceId) => {
      return new Promise((resolve) => {
        const finish = (texture) => {
          this.textures.set(faceId, texture);
          loadedCount += 1;
          if (onProgress) {
            onProgress(loadedCount / faceIds.length);
          }
          resolve(texture);
        };
        this.loader.load(
          this.facePath(faceId),
          (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.generateMipmaps = true;
            texture.anisotropy = this.maxAnisotropy;
            finish(texture);
          },
          undefined,
          () => {
            finish(this.createFallbackFace(faceId));
          }
        );
      });
    });
    return Promise.all(tasks);
  }

  getFace (faceId) {
    if (!faceId) {
      return null;
    }
    if (!this.textures.has(faceId)) {
      this.textures.set(faceId, this.createFallbackFace(faceId));
    }
    return this.textures.get(faceId);
  }

  createFallbackFace (faceId) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    context.fillStyle = '#e0a878';
    context.beginPath();
    context.ellipse(64, 64, 54, 60, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#1b1020';
    context.font = 'bold 44px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(faceId).slice(0, 2).toUpperCase(), 64, 68);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  dispose () {
    for (const texture of this.textures.values()) {
      texture.dispose();
    }
    this.textures.clear();
  }
}
