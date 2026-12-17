import * as THREE from 'three';
import { CHARACTERS, getSpeaker } from '../data/characters.js';
import { LEVELS } from '../data/levels.js';
import { DIALOGUES } from '../data/story.js';

const SCREEN_IDS = ['loading', 'menu', 'levels', 'select', 'settings', 'credits', 'ranking', 'name', 'pause', 'dialogue', 'results', 'gameover'];
const NAME_PATTERN = /^[\p{L}\p{N} ._-]{2,16}$/u;
const projected = new THREE.Vector3();

function element (id) {
  return document.getElementById(id);
}

function formatTime (seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function escapeText (value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

/**
 * Pantallas, HUD, onomatopeyas, números de daño, diálogos y resultados.
 * Toda escritura al DOM durante la partida se hace solo cuando el valor cambia.
 */
export class UIManager {
  constructor (engine) {
    this.engine = engine;
    this.app = element('app');
    this.screens = {};
    for (const id of SCREEN_IDS) {
      this.screens[id] = element(`screen-${id}`);
    }
    this.hud = element('hud');
    this.popupLayer = element('popup-layer');
    this.arrowLayer = element('arrow-layer');
    this.activeScreen = 'loading';
    this.hudCache = {};
    this.popups = [];
    this.numbers = [];
    this.arrows = [];
    this.selectedCharacterId = null;
    this.fpsFrames = 0;
    this.fpsTime = 0;
    this.createPools();
    this.bindActions();
  }

  createPools () {
    for (let index = 0; index < 14; index += 1) {
      const node = document.createElement('div');
      node.className = 'onomatopoeia';
      node.hidden = true;
      this.popupLayer.appendChild(node);
      this.popups.push({ node, active: false, position: new THREE.Vector3(), life: 0, maxLife: 1, rotation: 0 });
    }
    for (let index = 0; index < 22; index += 1) {
      const node = document.createElement('div');
      node.className = 'damage-number';
      node.hidden = true;
      this.popupLayer.appendChild(node);
      this.numbers.push({ node, active: false, position: new THREE.Vector3(), life: 0, maxLife: 1, drift: 0 });
    }
    for (let index = 0; index < 6; index += 1) {
      const node = document.createElement('div');
      node.className = 'edge-arrow';
      node.hidden = true;
      this.arrowLayer.appendChild(node);
      this.arrows.push(node);
    }
    this.npcNode = document.createElement('div');
    this.npcNode.className = 'npc-bubble';
    this.npcNode.hidden = true;
    this.popupLayer.appendChild(this.npcNode);
    this.npcPosition = null;
  }

  bindActions () {
    const engine = this.engine;
    this.app.addEventListener('click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target || target.classList.contains('touch-button')) {
        return;
      }
      engine.audio.unlock();
      engine.audio.play('click');
      const action = target.dataset.action;
      const handlers = {
        play: () => engine.continueCampaign(),
        characters: () => engine.openCharacterSelect('browse'),
        levels: () => engine.openLevelSelect(),
        settings: () => engine.openSettings(false),
        credits: () => this.showScreen('credits'),
        ranking: () => this.openRanking(null),
        'change-name': () => this.showNameScreen('menu'),
        back: () => engine.back(),
        'confirm-character': () => engine.confirmCharacter(this.selectedCharacterId),
        resume: () => engine.resume(),
        restart: () => engine.restartLevel(),
        'pause-settings': () => engine.openSettings(true),
        quit: () => engine.quitToMenu(),
        'next-level': () => engine.nextLevel()
      };
      if (handlers[action]) {
        handlers[action]();
      }
    });
    element('pause-button').addEventListener('click', (event) => {
      event.stopPropagation();
      engine.pause();
    });
    element('pause-button').addEventListener('pointerdown', (event) => event.stopPropagation());
    element('name-form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.submitName();
    });
    this.bindSettings();
  }

  bindSettings () {
    const engine = this.engine;
    const save = engine.save;
    const qualityButtons = element('quality-options').querySelectorAll('button');
    for (const button of qualityButtons) {
      button.addEventListener('click', () => {
        save.setSetting('quality', button.dataset.quality);
        engine.applyQuality();
        this.syncSettings();
        engine.audio.play('click');
      });
    }
    const bindRange = (id, key) => {
      element(id).addEventListener('input', (event) => {
        save.setSetting(key, Number(event.target.value));
        engine.applyAudioSettings();
      });
    };
    bindRange('setting-music', 'music');
    bindRange('setting-sfx', 'sfx');
    const bindToggle = (id, key, after) => {
      element(id).addEventListener('change', (event) => {
        save.setSetting(key, event.target.checked);
        if (after) {
          after();
        }
      });
    };
    bindToggle('setting-voices', 'voices');
    bindToggle('setting-vibration', 'vibration');
    bindToggle('setting-shake', 'shake');
    bindToggle('setting-aim', 'aimAssist');
    bindToggle('setting-fps', 'showFps', () => {
      element('hud-fps').textContent = '';
    });
    element('unlock-all').addEventListener('click', () => {
      save.unlockAll();
      element('settings-note').textContent = 'Modo fiesta activado: todos los niveles y personajes están disponibles.';
      engine.audio.play('powerUp');
    });
    let resetArmed = false;
    element('reset-progress').addEventListener('click', () => {
      if (!resetArmed) {
        resetArmed = true;
        element('settings-note').textContent = 'Toca BORRAR PROGRESO otra vez para confirmar.';
        window.setTimeout(() => {
          resetArmed = false;
        }, 4000);
        return;
      }
      resetArmed = false;
      save.resetProgress();
      element('settings-note').textContent = 'Progreso borrado.';
      engine.audio.play('ko');
    });
    element('settings-form').addEventListener('submit', (event) => event.preventDefault());
  }

  syncSettings () {
    const settings = this.engine.save.settings;
    for (const button of element('quality-options').querySelectorAll('button')) {
      button.classList.toggle('is-active', button.dataset.quality === settings.quality);
    }
    element('setting-music').value = settings.music;
    element('setting-sfx').value = settings.sfx;
    element('setting-voices').checked = settings.voices;
    element('setting-vibration').checked = settings.vibration;
    element('setting-shake').checked = settings.shake;
    element('setting-aim').checked = settings.aimAssist;
    element('setting-fps').checked = settings.showFps;
    const quality = this.engine.qualityName;
    element('settings-note').textContent = settings.quality === 'auto' ? `Calidad automática: ${{ low: 'baja', medium: 'media', high: 'alta' }[quality]}.` : '';
  }

  setTouchMode (enabled) {
    this.app.classList.toggle('is-touch', enabled);
  }

  showScreen (name) {
    for (const id of SCREEN_IDS) {
      this.screens[id].classList.toggle('is-active', id === name);
    }
    this.activeScreen = name;
    if (this.engine.camera) {
      this.engine.camera.showcaseShift = name === 'menu' ? -2.2 : 0;
    }
    if (name === 'settings') {
      this.syncSettings();
    }
  }

  hideScreens () {
    for (const id of SCREEN_IDS) {
      this.screens[id].classList.remove('is-active');
    }
    this.activeScreen = null;
  }

  setLoading (progress, text) {
    element('loading-fill').style.transform = `scaleX(${Math.max(0, Math.min(1, progress))})`;
    if (text) {
      element('loading-text').textContent = text;
    }
  }

  renderMenuFaces () {
    const container = element('menu-faces');
    container.innerHTML = CHARACTERS.map((character) => `<img src="${this.engine.assets.facePath(character.face)}" alt="${escapeText(character.name)}">`).join('');
    element('credits-cast').textContent = CHARACTERS.map((character) => character.name).join(', ') + ', San Nava y Roberto.';
    if (!window.matchMedia('(pointer: coarse)').matches) {
      element('menu-tip').textContent = 'Teclado: WASD para moverte, J/K para atacar. Arrastra el ratón para girar la cámara.';
    }
    const modelErrors = this.engine.assets.modelErrors || [];
    if (modelErrors.length) {
      element('menu-tip').textContent += ` [Modelos: ${modelErrors.join(' | ')}]`;
    }
  }

  renderLevelList () {
    const save = this.engine.save;
    const container = element('level-list');
    container.innerHTML = LEVELS.map((level, index) => {
      const unlocked = save.isLevelUnlocked(index);
      const stars = save.progress.stars[index] || 0;
      return `<button class="level-card ${unlocked ? '' : 'is-locked'}" data-level="${index}" ${unlocked ? '' : 'aria-disabled="true"'}>
        ${unlocked ? '' : '<span class="level-lock">BLOQUEADO</span>'}
        <span class="level-number">${level.number}</span>
        <span class="level-name">${escapeText(level.name)}</span>
        <span class="level-tagline">${escapeText(level.tagline)}</span>
        <span class="level-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>
      </button>`;
    }).join('');
    container.querySelectorAll('.level-card').forEach((card) => {
      const level = LEVELS[Number(card.dataset.level)];
      card.style.background = `linear-gradient(160deg, ${level.cardColors[0]} 0%, ${level.cardColors[1]} 85%)`;
      card.addEventListener('click', () => {
        const index = Number(card.dataset.level);
        this.engine.audio.unlock();
        if (!save.isLevelUnlocked(index)) {
          this.engine.audio.play('denied');
          return;
        }
        this.engine.audio.play('click');
        this.engine.selectLevel(index);
      });
    });
  }

  renderCharacterGrid (mode) {
    const save = this.engine.save;
    element('select-title').textContent = mode === 'browse' ? 'EL ESCUADRÓN' : 'ELIGE A TU HÉROE';
    element('select-confirm').textContent = mode === 'browse' ? 'ELEGIR' : '¡A PELEAR!';
    const container = element('character-grid');
    container.innerHTML = CHARACTERS.map((character) => {
      const unlocked = save.isCharacterUnlocked(character);
      return `<button class="character-card ${unlocked ? '' : 'is-locked'}" data-character="${character.id}">
        <img src="${this.engine.assets.facePath(character.face)}" alt="">
        ${unlocked ? '' : `<span class="card-lock">NIVEL ${character.unlockAfterLevel}</span>`}
        <span>${escapeText(character.name)}</span>
      </button>`;
    }).join('');
    container.querySelectorAll('.character-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.engine.audio.unlock();
        this.engine.audio.play('click');
        this.selectCharacter(card.dataset.character);
      });
    });
    const initial = save.isCharacterUnlocked(CHARACTERS.find((character) => character.id === save.progress.selectedCharacter) || CHARACTERS[0]) ? save.progress.selectedCharacter : CHARACTERS[0].id;
    this.selectCharacter(initial);
  }

  selectCharacter (characterId) {
    const character = CHARACTERS.find((entry) => entry.id === characterId) || CHARACTERS[0];
    const unlocked = this.engine.save.isCharacterUnlocked(character);
    this.selectedCharacterId = character.id;
    element('character-grid').querySelectorAll('.character-card').forEach((card) => {
      card.classList.toggle('is-selected', card.dataset.character === character.id);
    });
    const stats = character.stats;
    const statRows = [
      ['Vida', stats.health / 240],
      ['Velocidad', stats.speed / 9.5],
      ['Fuerza', stats.strength / 1.4],
      ['Defensa', stats.defense / 1.6],
      ['Energía', stats.energy / 130]
    ];
    const abilities = [
      ['PUM', `Combo de ${character.light.hits} golpes`],
      ['PAF', 'Ataque fuerte'],
      [character.skills[0].short, `${character.skills[0].name} (${character.skills[0].cost} energía)`],
      [character.skills[1].short, `${character.skills[1].name} (${character.skills[1].cost} energía)`],
      ['ESPECIAL', character.ultimate.name]
    ];
    element('character-detail').innerHTML = `
      <h3 class="detail-name">${escapeText(character.name)}</h3>
      ${unlocked ? '' : `<p class="detail-description">${escapeText(`Se desbloquea al completar el nivel ${character.unlockAfterLevel}.`)}</p>`}
      ${statRows.map((row) => `<div class="stat-row"><span>${row[0]}</span><div class="stat-track"><div class="stat-fill" data-value="${Math.min(1, row[1]).toFixed(2)}"></div></div></div>`).join('')}
      <ul class="ability-list">${abilities.map((ability) => `<li><strong>${escapeText(ability[0])}</strong> ${escapeText(ability[1])}</li>`).join('')}</ul>
    `;
    element('character-detail').querySelectorAll('.stat-fill').forEach((fill) => {
      fill.style.transform = `scaleX(${fill.dataset.value})`;
    });
    element('select-confirm').disabled = !unlocked;
    this.engine.characters.showShowcase(character.id);
  }

  setHudVisible (visible) {
    this.hud.classList.toggle('is-active', visible);
    this.app.classList.toggle('is-playing', visible);
    if (!visible) {
      this.clearPopups();
      this.npcBubble(null, '');
      for (const arrow of this.arrows) {
        arrow.hidden = true;
      }
    }
  }

  setupHud (character) {
    element('hud-portrait').src = this.engine.assets.facePath(character.face);
    element('hud-name').textContent = character.name;
    element('skill1-label').textContent = character.skills[0].short;
    element('skill2-label').textContent = character.skills[1].short;
    this.hudCache = {};
    this.hideBoss();
    this.updateCombo(0);
    this.setEnemyCount(0);
  }

  writeCached (key, value, writer) {
    if (this.hudCache[key] !== value) {
      this.hudCache[key] = value;
      writer(value);
    }
  }

  updateHud () {
    const player = this.engine.player.fighter;
    if (!player) {
      return;
    }
    const healthRatio = Math.max(0, player.health / player.maxHealth);
    this.writeCached('health', healthRatio.toFixed(3), (value) => {
      element('hud-health').style.transform = `scaleX(${value})`;
    });
    this.writeCached('healthText', `${Math.ceil(Math.max(0, player.health))}`, (value) => {
      element('hud-health-text').textContent = `${value}/${player.maxHealth}`;
    });
    this.writeCached('low', healthRatio < 0.3, (value) => {
      element('hud-health').parentElement.classList.toggle('is-low', value);
    });
    const energyRatio = player.energy / player.maxEnergy;
    this.writeCached('energy', energyRatio.toFixed(3), (value) => {
      element('hud-energy').style.transform = `scaleX(${value})`;
    });
    const full = energyRatio >= 1;
    this.writeCached('full', full, (value) => {
      element('hud-energy').parentElement.classList.toggle('is-full', value);
      document.querySelector('.button-ultimate').classList.toggle('is-ready', value);
    });
    const character = player.character;
    for (let index = 0; index < 2; index += 1) {
      const key = index === 0 ? 'skill1' : 'skill2';
      const skill = character.skills[index];
      const ratio = skill.cooldown > 0 ? player.cooldowns[key] / skill.cooldown : 0;
      this.writeCached(`${key}-cool`, ratio.toFixed(2), (value) => {
        document.querySelector(`.button-${key} .touch-cooldown`).style.setProperty('--cooldown', value);
      });
      this.writeCached(`${key}-energy`, player.energy >= skill.cost, (value) => {
        document.querySelector(`.button-${key}`).classList.toggle('is-unavailable', !value);
      });
    }
    this.writeCached('ult-cool', (1 - energyRatio).toFixed(2), (value) => {
      document.querySelector('.button-ultimate .touch-cooldown').style.setProperty('--cooldown', value);
    });
  }

  setObjective (text) {
    this.writeCached('objective', text, (value) => {
      element('hud-objective').textContent = value;
    });
  }

  setEnemyCount (count) {
    this.writeCached('enemies', count, (value) => {
      element('hud-enemies').textContent = value > 0 ? `ENEMIGOS: ${value}` : '';
    });
  }

  setTokens (collected, total) {
    element('hud-tokens').textContent = total > 0 ? `404 × ${collected}/${total}` : '';
  }

  setHint (text) {
    element('hud-hint').textContent = text;
  }

  showBoss (name, phases) {
    element('hud-boss-name').textContent = name;
    element('hud-boss').classList.add('is-active');
    this.updateBossPhase(1, phases);
    this.updateBoss(1);
  }

  updateBoss (ratio) {
    this.writeCached('boss', ratio.toFixed(3), (value) => {
      element('hud-boss-fill').style.transform = `scaleX(${Math.max(0, value)})`;
    });
  }

  updateBossPhase (phase, total) {
    element('hud-boss-phase').textContent = `FASE ${phase}/${total}`;
  }

  hideBoss () {
    element('hud-boss').classList.remove('is-active');
  }

  updateCombo (count) {
    const container = element('hud-combo');
    if (count < 2) {
      container.classList.remove('is-active');
      return;
    }
    container.classList.add('is-active');
    element('hud-combo-count').textContent = `×${count}`;
    let label = '¡BIEN!';
    if (count >= 40) {
      label = '¡LEGENDARIO!';
    } else if (count >= 25) {
      label = '¡BRUTAL!';
    } else if (count >= 12) {
      label = '¡GENIAL!';
    } else if (count >= 6) {
      label = '¡DURO!';
    }
    element('hud-combo-label').textContent = `COMBO ${label}`;
    container.classList.remove('is-bump');
    void container.offsetWidth;
    container.classList.add('is-bump');
  }

  skillUsed (index) {
    const button = document.querySelector(index === 0 ? '.button-skill1' : '.button-skill2');
    if (button) {
      button.classList.add('is-pressed');
      window.setTimeout(() => button.classList.remove('is-pressed'), 120);
    }
  }

  popupWord (position, text, options = {}) {
    const popup = this.popups.find((entry) => !entry.active) || this.popups.reduce((oldest, entry) => (entry.life < oldest.life ? entry : oldest), this.popups[0]);
    popup.active = true;
    popup.position.copy(position);
    popup.maxLife = options.big ? 1.1 : 0.75;
    popup.life = popup.maxLife;
    popup.rotation = (Math.random() - 0.5) * 24;
    popup.scale = options.small ? 0.6 : 1;
    popup.node.textContent = text;
    popup.node.className = `onomatopoeia${options.big ? ' is-big' : ''}${options.blue ? ' is-blue' : ''}`;
    popup.node.hidden = false;
  }

  damageNumber (position, amount, kind) {
    const number = this.numbers.find((entry) => !entry.active) || this.numbers[0];
    number.active = true;
    number.position.copy(position);
    number.maxLife = 0.8;
    number.life = number.maxLife;
    number.drift = (Math.random() - 0.5) * 40;
    number.node.textContent = String(amount);
    number.node.className = `damage-number${kind === 'player' ? ' is-player' : ''}${kind === 'crit' ? ' is-crit' : ''}${kind === 'heal' ? ' is-heal' : ''}`;
    number.node.hidden = false;
  }

  npcBubble (position, text) {
    if (!position) {
      if (!this.npcNode.hidden) {
        this.npcNode.hidden = true;
      }
      this.npcPosition = null;
      return;
    }
    this.npcPosition = this.npcPosition || new THREE.Vector3();
    this.npcPosition.copy(position);
    if (this.npcNode.textContent !== text) {
      this.npcNode.textContent = text;
    }
    this.npcNode.hidden = false;
  }

  clearPopups () {
    for (const popup of this.popups) {
      popup.active = false;
      popup.node.hidden = true;
    }
    for (const number of this.numbers) {
      number.active = false;
      number.node.hidden = true;
    }
  }

  project (position) {
    const camera = this.engine.scene.camera;
    projected.copy(position).project(camera);
    const width = this.app.clientWidth;
    const height = this.app.clientHeight;
    return { x: (projected.x + 1) * 0.5 * width, y: (1 - projected.y) * 0.5 * height, visible: projected.z < 1 && projected.z > -1 };
  }

  updatePopups (rawDelta) {
    for (const popup of this.popups) {
      if (!popup.active) {
        continue;
      }
      popup.life -= rawDelta;
      if (popup.life <= 0) {
        popup.active = false;
        popup.node.hidden = true;
        continue;
      }
      const screen = this.project(popup.position);
      const age = 1 - popup.life / popup.maxLife;
      const pop = age < 0.15 ? 0.4 + (age / 0.15) * 0.8 : 1.2 - Math.min(0.2, (age - 0.15) * 0.4);
      popup.node.style.opacity = screen.visible ? String(Math.min(1, popup.life / (popup.maxLife * 0.35))) : '0';
      popup.node.style.transform = `translate3d(${screen.x}px, ${screen.y - age * 40}px, 0) translate(-50%, -50%) rotate(${popup.rotation}deg) scale(${pop * popup.scale})`;
    }
    for (const number of this.numbers) {
      if (!number.active) {
        continue;
      }
      number.life -= rawDelta;
      if (number.life <= 0) {
        number.active = false;
        number.node.hidden = true;
        continue;
      }
      const screen = this.project(number.position);
      const age = 1 - number.life / number.maxLife;
      number.node.style.opacity = screen.visible ? String(Math.min(1, number.life / (number.maxLife * 0.4))) : '0';
      number.node.style.transform = `translate3d(${screen.x + number.drift * age}px, ${screen.y - 30 - age * 50}px, 0) translate(-50%, -50%)`;
    }
    if (this.npcPosition && !this.npcNode.hidden) {
      const screen = this.project(this.npcPosition);
      this.npcNode.style.transform = `translate3d(${screen.x}px, ${screen.y}px, 0) translate(-50%, -100%)`;
      this.npcNode.style.opacity = screen.visible ? '1' : '0';
    }
  }

  updateArrows () {
    const enemies = this.engine.enemies.enemies;
    const width = this.app.clientWidth;
    const height = this.app.clientHeight;
    const margin = 34;
    let used = 0;
    for (const enemy of enemies) {
      if (!enemy.alive || used >= this.arrows.length) {
        continue;
      }
      projected.set(enemy.position.x, enemy.position.y + enemy.height * 0.5, enemy.position.z).project(this.engine.scene.camera);
      const behind = projected.z > 1;
      let x = projected.x;
      let y = projected.y;
      if (behind) {
        x = -x;
        y = -y;
      }
      if (!behind && Math.abs(x) < 0.95 && Math.abs(y) < 0.95) {
        continue;
      }
      const angle = Math.atan2(y, x);
      const scale = 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
      const screenX = width / 2 + Math.cos(angle) * scale * (width / 2 - margin);
      const screenY = height / 2 - Math.sin(angle) * scale * (height / 2 - margin);
      const arrow = this.arrows[used];
      arrow.hidden = false;
      arrow.className = `edge-arrow${enemy.isBoss ? ' is-boss' : ''}`;
      arrow.style.transform = `translate3d(${screenX}px, ${screenY}px, 0) translate(-50%, -50%) rotate(${90 - (angle * 180) / Math.PI}deg)`;
      used += 1;
    }
    for (let index = used; index < this.arrows.length; index += 1) {
      this.arrows[index].hidden = true;
    }
  }

  updateFrame (rawDelta, playing) {
    this.updatePopups(rawDelta);
    if (playing) {
      this.updateHud();
      this.updateArrows();
    }
    if (this.engine.save.settings.showFps) {
      this.fpsFrames += 1;
      this.fpsTime += rawDelta;
      if (this.fpsTime >= 0.5) {
        element('hud-fps').textContent = `${Math.round(this.fpsFrames / this.fpsTime)} FPS · ${this.engine.scene.pixelRatio.toFixed(2)}x · ${this.engine.scene.drawCalls} dc`;
        this.fpsFrames = 0;
        this.fpsTime = 0;
      }
    }
  }

  banner (text, subtitle = '') {
    const banner = element('banner');
    element('banner-text').textContent = text;
    element('banner-sub').textContent = subtitle;
    banner.classList.remove('is-active');
    void banner.offsetWidth;
    banner.classList.add('is-active');
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => banner.classList.remove('is-active'), 1900);
  }

  ultimateBanner (name) {
    this.banner(name, '¡ATAQUE ESPECIAL!');
    this.flash();
  }

  flash () {
    const flash = element('screen-flash');
    flash.classList.remove('is-active');
    void flash.offsetWidth;
    flash.classList.add('is-active');
  }

  speedLines (duration) {
    const lines = element('speed-lines');
    lines.classList.add('is-active');
    window.clearTimeout(this.speedTimer);
    this.speedTimer = window.setTimeout(() => lines.classList.remove('is-active'), duration * 1000);
  }

  showDialogue (dialogueId, playerCharacter) {
    const dialogue = DIALOGUES[dialogueId];
    if (!dialogue) {
      return Promise.resolve();
    }
    const engine = this.engine;
    this.showScreen('dialogue');
    element('dialogue-title').textContent = dialogue.title || '';
    return new Promise((resolve) => {
      let index = -1;
      let finished = false;
      const screen = this.screens.dialogue;
      const finish = () => {
        if (finished) {
          return;
        }
        finished = true;
        screen.removeEventListener('pointerup', advance);
        element('dialogue-skip').removeEventListener('click', skip);
        engine.stopSpeech();
        resolve();
      };
      const showLine = () => {
        const line = dialogue.lines[index];
        const speakerId = line.who === 'player' ? playerCharacter.id : line.who;
        const speaker = getSpeaker(speakerId);
        element('dialogue-portrait').src = speaker.face ? engine.assets.facePath(speaker.face) : '';
        element('dialogue-portrait').style.animation = 'none';
        void element('dialogue-portrait').offsetWidth;
        element('dialogue-portrait').style.animation = '';
        element('dialogue-speaker').textContent = line.name || speaker.name;
        element('dialogue-text').textContent = line.text;
        element('dialogue-panel').classList.toggle('is-right', index % 2 === 1);
        engine.speak(line.text, speaker.voicePitch || 1);
        engine.audio.play('click');
      };
      const advance = (event) => {
        if (event && event.target.closest('#dialogue-skip')) {
          return;
        }
        index += 1;
        if (index >= dialogue.lines.length) {
          finish();
          return;
        }
        showLine();
      };
      const skip = (event) => {
        event.stopPropagation();
        finish();
      };
      screen.addEventListener('pointerup', advance);
      element('dialogue-skip').addEventListener('click', skip);
      advance();
    });
  }

  showResults (results) {
    const stars = element('results-stars');
    stars.innerHTML = [0, 1, 2].map((index) => `<span class="${index < results.stars ? 'is-earned' : ''}">★</span>`).join('');
    const rows = [
      ['Tiempo', formatTime(results.time)],
      ['Enemigos derrotados', results.kills],
      ['Combo máximo', `×${results.maxCombo}`],
      ['Golpes conectados', results.hits],
      ['Daño recibido', Math.round(results.damageTaken)],
      ['Monedas 404', `${results.tokens}/${results.tokenTotal}`]
    ];
    element('results-score').innerHTML = results.score === undefined ? '' : `<span>${escapeText(results.score.toLocaleString('es-MX'))} PTS</span><span class="results-grade">RANGO ${escapeText(results.grade)}</span>`;
    element('results-ranking').textContent = '';
    element('results-stats').innerHTML = rows.map((row) => `<dt>${escapeText(row[0])}</dt><dd>${escapeText(row[1])}</dd>`).join('');
    element('results-unlock').textContent = results.unlockText || '';
    element('results-next').hidden = !results.hasNext;
    this.showScreen('results');
  }

  updatePlayerLabel () {
    const name = this.engine.save.profile.name;
    element('menu-player').textContent = name ? `Jugador: ${name} (cambiar)` : '';
  }

  showNameScreen (returnScreen) {
    this.nameReturn = returnScreen || 'menu';
    const input = element('name-input');
    input.value = this.engine.save.profile.name || '';
    element('name-error').textContent = '';
    this.showScreen('name');
    window.setTimeout(() => {
      try {
        input.focus();
      } catch (error) {
        // Algunos navegadores móviles no permiten enfocar sin gesto del usuario.
      }
    }, 60);
  }

  submitName () {
    const input = element('name-input');
    const name = input.value.replace(/\s+/g, ' ').trim();
    if (!NAME_PATTERN.test(name)) {
      element('name-error').textContent = 'Usa de 2 a 16 letras o números.';
      return;
    }
    input.blur();
    this.engine.save.setPlayerName(name);
    this.updatePlayerLabel();
    if (this.nameReturn === 'ranking') {
      this.openRanking(this.rankingLevel === undefined ? null : this.rankingLevel);
      return;
    }
    this.engine.showMainMenu();
  }

  openRanking (levelIndex) {
    this.rankingLevel = levelIndex;
    const tabs = element('ranking-tabs');
    const options = [[null, 'TOTAL']].concat(LEVELS.map((level, index) => [index, `NIVEL ${index + 1}`]));
    tabs.innerHTML = options.map((option) => `<button class="ranking-tab${option[0] === levelIndex ? ' is-active' : ''}" type="button" data-level="${option[0] === null ? 'total' : option[0]}">${escapeText(option[1])}</button>`).join('');
    tabs.querySelectorAll('button').forEach((button) => {
      button.addEventListener('click', () => {
        this.engine.audio.play('click');
        this.openRanking(button.dataset.level === 'total' ? null : Number(button.dataset.level));
      });
    });
    this.showScreen('ranking');
    this.loadRanking(levelIndex);
  }

  async loadRanking (levelIndex) {
    const list = element('ranking-list');
    const status = element('ranking-status');
    const token = (this.rankingToken || 0) + 1;
    this.rankingToken = token;
    list.innerHTML = '';
    status.textContent = 'Cargando ranking...';
    let rows;
    try {
      rows = await this.engine.leaderboard.top(levelIndex);
    } catch (error) {
      if (this.rankingToken === token) {
        status.textContent = 'No se pudo cargar el ranking. Revisa tu conexión.';
      }
      return;
    }
    if (this.rankingToken !== token) {
      return;
    }
    if (!rows || rows.length === 0) {
      status.textContent = levelIndex === null ? 'Todavía no hay puntajes. ¡Sé el primero!' : 'Nadie ha terminado este nivel todavía.';
      return;
    }
    status.textContent = '';
    const myName = (this.engine.save.profile.name || '').toLowerCase();
    list.innerHTML = rows.map((row, index) => {
      const isMe = row.player_name.toLowerCase() === myName;
      const score = levelIndex === null ? row.total_score : row.score;
      const character = CHARACTERS.find((entry) => entry.id === row.character_id);
      const face = character ? `<img class="ranking-face" src="${this.engine.assets.facePath(character.face)}" alt="">` : '<span class="ranking-face"></span>';
      const detail = levelIndex === null ? `${row.levels_played}/${LEVELS.length}` : row.grade;
      return `<li class="ranking-row${isMe ? ' is-me' : ''}"><span class="ranking-place">${index + 1}</span>${face}<span class="ranking-name">${escapeText(row.player_name)}</span><span class="ranking-grade">${escapeText(detail)}</span><span class="ranking-score">${escapeText(Number(score).toLocaleString('es-MX'))}</span></li>`;
    }).join('');
  }

  setResultsRanking (text) {
    element('results-ranking').textContent = text;
  }

  showGameOver () {
    const lines = ['El escuadrón cayó. Pero nadie hizo rollback.', 'Error 404: héroe no encontrado.', 'En tu local seguro sí ganabas.', 'Se cayó la conexión... y tú también.'];
    element('gameover-text').textContent = lines[Math.floor(Math.random() * lines.length)];
    this.showScreen('gameover');
  }
}
