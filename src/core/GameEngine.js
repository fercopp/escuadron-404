import { SaveStore } from './Storage.js';
import { Leaderboard, computeScore, computeGrade } from './Leaderboard.js';
import { AssetLoader } from './AssetLoader.js';
import { SceneManager } from './SceneManager.js';
import { InputManager } from './InputManager.js';
import { AudioManager } from '../audio/AudioManager.js';
import { EffectsManager } from '../fx/EffectsManager.js';
import { CameraController } from '../game/CameraController.js';
import { CharacterManager } from '../game/CharacterManager.js';
import { CombatSystem } from '../game/CombatSystem.js';
import { EnemyAI } from '../game/EnemyAI.js';
import { LevelManager } from '../game/LevelManager.js';
import { PlayerController } from '../game/PlayerController.js';
import { MobileControls } from '../ui/MobileControls.js';
import { UIManager } from '../ui/UIManager.js';
import { CHARACTERS, NPCS, FACE_IDS, getCharacter } from '../data/characters.js';
import { LEVELS } from '../data/levels.js';
import { BARKS } from '../data/story.js';
import { setModelDetail, setOutlinesEnabled, setOutlineVisibility } from '../game/ModelKit.js';

const QUALITY_PRESETS = {
  low: { name: 'low', detail: 0, maxPixelRatio: 1.75, minPixelRatio: 1.2, shadows: false, outlines: false, particles: 130, overlay: false, filter: false, propDensity: 0.55, rain: 120 },
  medium: { name: 'medium', detail: 1, maxPixelRatio: 2.5, minPixelRatio: 1.6, shadows: true, shadowSize: 1024, outlines: true, particles: 240, overlay: false, filter: false, propDensity: 0.8, rain: 260 },
  high: { name: 'high', detail: 2, maxPixelRatio: 3, minPixelRatio: 2, shadows: true, shadowSize: 2048, outlines: true, particles: 420, overlay: false, filter: false, propDensity: 1, rain: 420 }
};

const MENU_MUSIC = { root: 50, tempo: 112, mode: 'major', melody: 'menu' };

function nextFrame () {
  // Si la pestaña está en segundo plano no hay cuadros; el temporizador evita quedarse en la pantalla de carga.
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, 400);
    window.requestAnimationFrame(() => {
      window.clearTimeout(timer);
      resolve();
    });
  });
}

export class GameEngine {
  constructor (root) {
    this.root = root;
    this.save = new SaveStore();
    this.leaderboard = new Leaderboard(this.save);
    this.state = 'loading';
    this.time = 0;
    this.timeScale = 1;
    this.slowTimer = 0;
    this.hitStopTime = 0;
    this.deathTimer = 0;
    this.lastFrameTime = 0;
    this.performanceWindow = { frames: 0, time: 0, slowStreak: 0, fastStreak: 0, lowStreak: 0 };
    this.currentLevelIndex = 0;
    this.pendingLevelIndex = 0;
    this.currentCharacterId = this.save.progress.selectedCharacter;
    this.selectMode = 'play';
    this.selectReturn = 'menu';
    this.settingsReturn = 'menu';
    this.speechVoice = null;

    this.assets = new AssetLoader();
    this.input = new InputManager();
    this.audio = new AudioManager(this);
    this.scene = new SceneManager(this, document.getElementById('canvas-host'));
    this.effects = new EffectsManager(this);
    this.characters = new CharacterManager(this);
    this.combat = new CombatSystem(this);
    this.enemies = new EnemyAI(this);
    this.levels = new LevelManager(this);
    this.player = new PlayerController(this);
    this.ui = new UIManager(this);
    this.mobile = null;
    this.frame = this.frame.bind(this);
  }

  async boot () {
    this.ui.setLoading(0.08, 'Preparando el escenario...');
    this.applyQuality(true);
    this.scene.init(true);
    this.assets.maxAnisotropy = Math.min(8, this.scene.renderer.capabilities.getMaxAnisotropy());
    this.camera = new CameraController(this, this.scene.camera);
    this.effects.init(this.scene.scene);
    this.combat.init(this.scene.scene);
    this.applyQuality();
    this.mobile = new MobileControls(this);
    this.ui.setTouchMode(this.mobile.isTouchDevice);
    this.input.attachMouseCamera(document.getElementById('canvas-host'));
    this.applyAudioSettings();
    this.bindLifecycle();

    this.ui.setLoading(0.2, 'Cargando al escuadrón...');
    await this.assets.loadFaces(FACE_IDS, (progress) => {
      this.ui.setLoading(0.2 + progress * 0.4, 'Cargando al escuadrón...');
    });
    // Solo el personaje del menú bloquea la carga; el resto llega en segundo plano para que el celular abra rápido.
    const firstCharacterId = this.save.progress.selectedCharacter || this.currentCharacterId;
    this.ui.setLoading(0.62, 'Esculpiendo a los personajes...');
    await this.assets.loadModels(this.modelEntriesFor([firstCharacterId]), (progress) => {
      this.ui.setLoading(0.62 + progress * 0.26, 'Esculpiendo a los personajes...');
    });
    this.assets.onModelReady = (modelId) => {
      if (this.state !== 'playing' && this.characters.showcaseCharacterId === modelId && !this.characters.showcaseModel.root.userData.hasGlb) {
        this.characters.showcaseCharacterId = null;
        this.characters.showShowcase(modelId);
      }
    };
    this.ui.setLoading(0.9, 'Calentando los servidores...');
    this.ui.renderMenuFaces();
    this.characters.showShowcase(this.currentCharacterId);
    this.camera.setMode('showcase');
    this.lastFrameTime = performance.now();
    window.requestAnimationFrame(this.frame);
    await nextFrame();
    this.ui.setLoading(1, '¡Listo!');
    window.__escuadronReady = true;
    window.clearTimeout(window.__escuadronWatchdog);
    this.showMainMenu();
    if (!this.save.profile.name) {
      this.ui.showNameScreen('menu');
    }
    this.assets.loadModels(this.modelEntriesFor(CHARACTERS.map((character) => character.id).concat(Object.keys(NPCS))));
  }

  modelEntriesFor (ids) {
    const all = CHARACTERS.concat(Object.values(NPCS));
    return ids.map((id) => all.find((character) => character.id === id)).filter((character) => character && character.model).map((character) => ({ id: character.id, path: character.model.path, textures: character.model.textures }));
  }

  bindLifecycle () {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.audio.suspend();
        this.stopSpeech();
        if (this.state === 'playing') {
          this.pause();
        }
      } else {
        this.audio.resume();
        this.lastFrameTime = performance.now();
      }
    });
    document.addEventListener('pointerdown', () => this.audio.unlock(), { passive: true });
    document.addEventListener('keydown', () => this.audio.unlock());
    if (window.speechSynthesis) {
      const pickVoice = () => {
        try {
          const voices = window.speechSynthesis.getVoices();
          const normalized = (voice) => String(voice.lang || '').replace('_', '-').toLowerCase();
          const preferredNames = ['paulina', 'juan', 'sabina', 'raul', 'google español de estados unidos'];
          const mexican = voices.filter((voice) => normalized(voice) === 'es-mx');
          const latin = voices.filter((voice) => ['es-us', 'es-419', 'es-co', 'es-ar', 'es-cl'].includes(normalized(voice)));
          const ranked = mexican.concat(latin);
          this.speechVoice = ranked.find((voice) => preferredNames.some((name) => voice.name.toLowerCase().includes(name))) || ranked[0] || voices.find((voice) => normalized(voice).startsWith('es') && normalized(voice) !== 'es-es') || voices.find((voice) => normalized(voice).startsWith('es')) || null;
        } catch (error) {
          this.speechVoice = null;
        }
      };
      pickVoice();
      window.speechSynthesis.onvoiceschanged = pickVoice;
    }
  }

  get qualityName () {
    return this.quality ? this.quality.name : 'medium';
  }

  detectQuality () {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4;
    const memory = navigator.deviceMemory || 4;
    if (touch && (cores <= 2 || memory <= 2)) {
      return 'low';
    }
    if (touch) {
      return cores >= 6 ? 'high' : 'medium';
    }
    return cores >= 6 ? 'high' : 'medium';
  }

  applyQuality (beforeInit = false) {
    const setting = this.save.settings.quality;
    const name = setting === 'auto' ? (this.autoQuality || this.detectQuality()) : setting;
    const preset = QUALITY_PRESETS[name] || QUALITY_PRESETS.medium;
    this.quality = preset;
    setModelDetail(preset.detail);
    setOutlinesEnabled(preset.outlines);
    if (beforeInit) {
      return;
    }
    this.scene.applyQuality(preset);
    this.effects.setMaxParticles(preset.particles);
    setOutlineVisibility(this.scene.scene, preset.outlines);
    document.getElementById('fx-overlay').classList.toggle('has-halftone', preset.overlay);
    this.pixelRatioMax = Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio);
    this.pixelRatioMin = Math.min(this.pixelRatioMax, preset.minPixelRatio);
    this.scene.setPixelRatio(this.pixelRatioMax);
  }

  applyAudioSettings () {
    this.audio.setVolumes(this.save.settings.music / 100, this.save.settings.sfx / 100);
  }

  trackPerformance (rawDelta) {
    if (this.state !== 'playing') {
      return;
    }
    const stats = this.performanceWindow;
    stats.frames += 1;
    stats.time += rawDelta;
    if (stats.time < 1.5) {
      return;
    }
    const fps = stats.frames / stats.time;
    stats.frames = 0;
    stats.time = 0;
    let ratio = this.scene.pixelRatio;
    if (fps < 30) {
      stats.fastStreak = 0;
      stats.slowStreak += 1;
      if (ratio > this.pixelRatioMin + 0.01) {
        ratio = Math.max(this.pixelRatioMin, ratio - 0.1);
        this.scene.setPixelRatio(ratio);
      } else if (fps < 22 && this.save.settings.quality === 'auto') {
        stats.lowStreak += 1;
        if (stats.lowStreak >= 2 && this.quality.name !== 'low') {
          stats.lowStreak = 0;
          this.autoQuality = this.quality.name === 'high' ? 'medium' : 'low';
          this.applyQuality();
        }
      }
    } else if (fps > 57) {
      stats.slowStreak = 0;
      stats.lowStreak = 0;
      stats.fastStreak += 1;
      if (stats.fastStreak >= 2 && ratio < this.pixelRatioMax - 0.01) {
        stats.fastStreak = 0;
        this.scene.setPixelRatio(Math.min(this.pixelRatioMax, ratio + 0.06));
      }
    }
  }

  frame (now) {
    window.requestAnimationFrame(this.frame);
    const rawDelta = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.trackPerformance(rawDelta);
    try {
      if (this.slowTimer > 0) {
        this.slowTimer -= rawDelta;
        if (this.slowTimer <= 0) {
          this.timeScale = 1;
        }
      }
      let delta = rawDelta * this.timeScale;
      if (this.hitStopTime > 0) {
        this.hitStopTime -= rawDelta;
        delta *= 0.06;
      }
      const playing = this.state === 'playing';
      if (playing) {
        this.update(delta);
        this.effects.update(delta);
      } else if (this.state !== 'paused') {
        this.characters.updateShowcase(rawDelta);
        this.effects.update(rawDelta);
        if (this.state === 'dialogue' && this.player.fighter) {
          this.player.fighter.updateVisual(rawDelta);
        }
      }
      if (this.state !== 'paused') {
        this.camera.update(rawDelta);
        this.scene.updateClouds(rawDelta);
        this.scene.tickWind(rawDelta);
        if (this.levels.scenery) {
          this.levels.scenery.update(rawDelta);
        }
      }
      this.ui.updateFrame(rawDelta, playing);
      this.scene.render();
    } catch (error) {
      console.error(error);
      this.reportError(error);
    }
  }

  update (delta) {
    this.time += delta;
    this.player.update(delta);
    if (this.state !== 'playing') {
      return;
    }
    this.enemies.update(delta);
    this.combat.update(delta);
    this.levels.update(delta);
    if (this.deathTimer > 0) {
      this.deathTimer -= delta;
      if (this.deathTimer <= 0) {
        this.showGameOver();
      }
    }
  }

  reportError (error) {
    if (this.errorReported) {
      return;
    }
    this.errorReported = true;
    const fatal = document.getElementById('fatal');
    document.getElementById('fatal-text').textContent = `Algo se rompió (${error && error.message ? error.message : 'error desconocido'}). Recarga la página para seguir jugando.`;
    fatal.classList.add('is-active');
  }

  onResize () {
    if (this.ui) {
      this.ui.hudCache = {};
    }
  }

  onContextLost () {
    if (this.state === 'playing') {
      this.pause();
    }
    document.getElementById('fatal-text').textContent = 'El navegador liberó la memoria gráfica. Recargando el juego...';
    document.getElementById('fatal').classList.add('is-active');
  }

  hitStop (duration) {
    this.hitStopTime = Math.max(this.hitStopTime, duration);
  }

  slowMotion (scale, duration) {
    this.timeScale = scale;
    this.slowTimer = duration;
  }

  vibrate (milliseconds) {
    if (!this.save.settings.vibration || !navigator.vibrate) {
      return;
    }
    try {
      navigator.vibrate(milliseconds);
    } catch (error) {
      // La vibración puede estar bloqueada por el navegador.
    }
  }

  speak (text, pitch = 1) {
    if (!text || !this.save.settings.voices || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance === 'undefined') {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = 'es-MX';
      if (this.speechVoice) {
        utterance.voice = this.speechVoice;
      }
      utterance.rate = 1.02;
      utterance.pitch = Math.max(0.1, Math.min(2, pitch));
      utterance.volume = Math.max(0.2, this.save.settings.sfx / 100);
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      // La síntesis de voz es opcional.
    }
  }

  stopSpeech () {
    try {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch (error) {
      // Sin síntesis de voz disponible.
    }
  }

  bark (kind, fighter) {
    const lines = BARKS[kind];
    if (!lines || !fighter) {
      return;
    }
    const line = lines[Math.floor(Math.random() * lines.length)];
    const position = fighter.position.clone();
    position.y += fighter.height + 0.6;
    this.ui.popupWord(position, line, { small: true });
    if (fighter.character) {
      this.speak(line, fighter.character.voicePitch);
    }
  }

  requestImmersive () {
    if (!this.mobile || !this.mobile.isTouchDevice) {
      return;
    }
    try {
      const element = document.documentElement;
      if (!document.fullscreenElement && element.requestFullscreen) {
        element.requestFullscreen({ navigationUI: 'hide' }).then(() => {
          if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(() => {});
          }
        }).catch(() => {});
      }
    } catch (error) {
      // El marco puede no permitir pantalla completa; el juego se adapta igual.
    }
  }

  showMainMenu () {
    this.state = 'menu';
    this.scene.setShowcaseVisible(true);
    this.camera.setMode('showcase');
    this.characters.showShowcase(this.save.progress.selectedCharacter);
    this.ui.setHudVisible(false);
    this.mobile.setVisible(false);
    this.ui.showScreen('menu');
    this.ui.updatePlayerLabel();
    this.audio.startMusic(MENU_MUSIC);
  }

  continueCampaign () {
    let index = LEVELS.findIndex((level, levelIndex) => !this.save.isLevelCompleted(levelIndex));
    if (index < 0) {
      index = LEVELS.length - 1;
    }
    this.pendingLevelIndex = index;
    this.selectReturn = 'menu';
    this.openCharacterSelect('play');
  }

  openLevelSelect () {
    this.state = 'menu';
    this.ui.renderLevelList();
    this.ui.showScreen('levels');
  }

  selectLevel (index) {
    this.pendingLevelIndex = index;
    this.selectReturn = 'levels';
    this.openCharacterSelect('play');
  }

  openCharacterSelect (mode) {
    this.selectMode = mode;
    if (mode === 'browse') {
      this.selectReturn = 'menu';
    }
    this.ui.renderCharacterGrid(mode);
    this.ui.showScreen('select');
  }

  confirmCharacter (characterId) {
    const character = getCharacter(characterId);
    if (!this.save.isCharacterUnlocked(character)) {
      this.audio.play('denied');
      return;
    }
    this.save.selectCharacter(character.id);
    if (this.selectMode === 'browse') {
      this.showMainMenu();
      return;
    }
    this.requestImmersive();
    this.startLevel(this.pendingLevelIndex, character.id, false);
  }

  openSettings (fromPause) {
    this.settingsReturn = fromPause ? 'pause' : 'menu';
    this.ui.showScreen('settings');
  }

  back () {
    const screen = this.ui.activeScreen;
    if (screen === 'settings' && this.settingsReturn === 'pause') {
      this.ui.showScreen('pause');
      return;
    }
    if (screen === 'select' && this.selectMode === 'play' && this.selectReturn === 'levels') {
      this.openLevelSelect();
      return;
    }
    this.showMainMenu();
  }

  cleanupLevel () {
    this.stopSpeech();
    this.combat.reset();
    this.effects.clearAll();
    this.player.despawn();
    this.levels.unload();
    this.input.clear();
    this.mobile.reset();
    this.timeScale = 1;
    this.slowTimer = 0;
    this.hitStopTime = 0;
    this.deathTimer = 0;
  }

  async startLevel (levelIndex, characterId, skipDialogue) {
    const level = LEVELS[levelIndex];
    const character = getCharacter(characterId);
    this.currentLevelIndex = levelIndex;
    this.currentCharacterId = character.id;
    this.cleanupLevel();
    this.ui.setHudVisible(false);
    this.mobile.setVisible(false);
    if (!skipDialogue) {
      this.state = 'dialogue';
      this.scene.setShowcaseVisible(true);
      this.camera.setMode('showcase');
      this.characters.showShowcase(character.id);
      this.audio.startMusic(level.music);
      this.audio.setMusicIntensity(0);
      await this.ui.showDialogue(level.intro, character);
    }
    this.state = 'loading';
    this.ui.showScreen('loading');
    this.ui.setLoading(0.3, `Cargando ${level.name}...`);
    await this.assets.loadModels(this.modelEntriesFor([character.id, 'sabio', 'cerro']), (progress) => {
      this.ui.setLoading(0.3 + progress * 0.2, `Cargando ${level.name}...`);
    });
    this.ui.setLoading(0.5, `Cargando ${level.name}...`);
    await nextFrame();
    this.levels.load(levelIndex);
    this.player.spawn(character, this.levels.spawnPoint);
    this.camera.setMode('play');
    this.camera.resetBehind(0);
    this.camera.snapToPlayer();
    this.ui.setLoading(1, '¡A pelear!');
    await nextFrame();
    this.ui.setupHud(character);
    this.ui.hideScreens();
    this.ui.setHudVisible(true);
    this.mobile.setVisible(true);
    this.audio.startMusic(level.music);
    this.audio.setMusicIntensity(1);
    this.time = 0;
    this.performanceWindow.frames = 0;
    this.performanceWindow.time = 0;
    this.state = 'playing';
    this.ui.banner(`NIVEL ${level.number}`, level.name);
    if (character.startBarks) {
      const line = character.startBarks[Math.floor(Math.random() * character.startBarks.length)];
      this.ui.popupWord(this.player.fighter.position.clone().setY(this.player.fighter.height + 0.6), line, { small: true });
      this.speak(line, character.voicePitch);
    } else {
      this.bark('levelStart', this.player.fighter);
    }
  }

  pause () {
    if (this.state !== 'playing') {
      return;
    }
    this.state = 'paused';
    this.input.clear();
    this.mobile.reset();
    this.stopSpeech();
    this.ui.showScreen('pause');
  }

  resume () {
    if (this.state !== 'paused') {
      return;
    }
    this.input.clear();
    this.ui.hideScreens();
    this.lastFrameTime = performance.now();
    this.state = 'playing';
  }

  restartLevel () {
    this.startLevel(this.currentLevelIndex, this.currentCharacterId, true);
  }

  quitToMenu () {
    this.cleanupLevel();
    this.showMainMenu();
  }

  onPlayerDeath () {
    this.deathTimer = 1.8;
    this.slowMotion(0.4, 1);
    this.audio.play('ko');
    this.ui.popupWord(this.player.fighter.position.clone().setY(this.player.fighter.position.y + 2.5), '¡NOOO!', { big: true });
  }

  showGameOver () {
    this.state = 'gameover';
    this.mobile.setVisible(false);
    this.ui.setHudVisible(false);
    this.audio.stopMusic();
    this.ui.showGameOver();
  }

  async completeLevel () {
    const index = this.currentLevelIndex;
    const level = LEVELS[index];
    const character = getCharacter(this.currentCharacterId);
    const stats = this.combat.stats;
    const player = this.player.fighter;
    const tokens = this.levels.tokensCollected;
    const tokenTotal = this.levels.tokenTotal;
    let stars = 1;
    if (tokens >= Math.ceil(tokenTotal / 2)) {
      stars += 1;
    }
    if (player && stats.damageTaken < player.maxHealth * 0.6) {
      stars += 1;
    }
    const unlockedBefore = CHARACTERS.filter((entry) => this.save.isCharacterUnlocked(entry)).map((entry) => entry.id);
    const levelWasUnlocked = this.save.isLevelUnlocked(index + 1);
    this.save.completeLevel(index, stars);
    const newCharacters = CHARACTERS.filter((entry) => this.save.isCharacterUnlocked(entry) && !unlockedBefore.includes(entry.id));
    const messages = [];
    if (newCharacters.length > 0) {
      messages.push(`¡Nuevo integrante desbloqueado: ${newCharacters.map((entry) => entry.name).join(', ')}!`);
    }
    if (index + 1 < LEVELS.length && !levelWasUnlocked) {
      messages.push(`Nivel desbloqueado: ${LEVELS[index + 1].name}.`);
    }
    if (character.id === 'rojo') {
      messages.push('Nadie vio tu victoria, Topo.');
    }
    if (index === LEVELS.length - 1) {
      messages.push('¡Campaña completada! La realidad está a salvo. Por ahora.');
    }
    const results = {
      stars,
      time: stats.time,
      kills: stats.kills,
      maxCombo: stats.maxCombo,
      hits: stats.hits,
      damageTaken: stats.damageTaken,
      tokens,
      tokenTotal,
      unlockText: messages.join(' '),
      hasNext: index + 1 < LEVELS.length
    };
    results.score = computeScore(results);
    results.grade = computeGrade(results);
    this.state = 'dialogue';
    this.ui.setHudVisible(false);
    this.mobile.setVisible(false);
    this.input.clear();
    if (player) {
      player.setState('victory', 99);
    }
    this.audio.setMusicIntensity(0);
    await this.ui.showDialogue(level.outro, character);
    this.state = 'results';
    this.ui.showResults(results);
    this.submitScore(index, character.id, results);
  }

  async submitScore (levelIndex, characterId, results) {
    if (!this.save.profile.name) {
      this.ui.setResultsRanking('Ponte un nombre en el menú para entrar al ranking.');
      return;
    }
    this.ui.setResultsRanking('Guardando en el ranking...');
    try {
      const outcome = await this.leaderboard.submit({ levelIndex, characterId, score: results.score, grade: results.grade, maxCombo: results.maxCombo, kills: results.kills, time: results.time, damageTaken: results.damageTaken });
      if (this.state === 'results') {
        this.ui.setResultsRanking(outcome.saved ? `¡Vas en el lugar #${outcome.place} de este nivel!` : 'No se guardó el puntaje.');
      }
    } catch (error) {
      if (this.state === 'results') {
        this.ui.setResultsRanking('Sin conexión al ranking: tu puntaje no se guardó.');
      }
    }
  }

  nextLevel () {
    const next = this.currentLevelIndex + 1;
    this.cleanupLevel();
    if (next >= LEVELS.length) {
      this.showMainMenu();
      return;
    }
    this.pendingLevelIndex = next;
    this.selectReturn = 'menu';
    this.scene.setShowcaseVisible(true);
    this.camera.setMode('showcase');
    this.state = 'menu';
    this.openCharacterSelect('play');
  }
}
