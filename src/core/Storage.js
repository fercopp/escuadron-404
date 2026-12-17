const STORAGE_KEY = 'escuadron404-save-v1';

const DEFAULT_SAVE = {
  settings: {
    quality: 'auto',
    music: 65,
    sfx: 85,
    voices: true,
    vibration: true,
    shake: true,
    showFps: false,
    aimAssist: true
  },
  profile: {
    name: '',
    clientId: ''
  },
  progress: {
    completedLevels: [],
    stars: {},
    selectedCharacter: 'dorado',
    unlockAll: false
  }
};

function cloneDefaults () {
  return JSON.parse(JSON.stringify(DEFAULT_SAVE));
}

export class SaveStore {
  constructor () {
    this.data = this.load();
  }

  load () {
    const defaults = cloneDefaults();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const data = {
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
        profile: { ...defaults.profile, ...(parsed.profile || {}) },
        progress: { ...defaults.progress, ...(parsed.progress || {}) }
      };
      return this.ensureClientId(data);
    } catch (error) {
      return this.ensureClientId(defaults);
    }
  }

  ensureClientId (data) {
    if (!data.profile.clientId) {
      data.profile.clientId = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
    }
    return data;
  }

  get profile () {
    return this.data.profile;
  }

  setPlayerName (name) {
    this.data.profile.name = name;
    this.save();
  }

  save () {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch (error) {
      // El almacenamiento puede no estar disponible (modo privado o marco aislado).
    }
  }

  get settings () {
    return this.data.settings;
  }

  get progress () {
    return this.data.progress;
  }

  setSetting (key, value) {
    this.data.settings[key] = value;
    this.save();
  }

  isLevelUnlocked (levelIndex) {
    if (this.progress.unlockAll || levelIndex === 0) {
      return true;
    }
    return this.progress.completedLevels.includes(levelIndex - 1);
  }

  isLevelCompleted (levelIndex) {
    return this.progress.completedLevels.includes(levelIndex);
  }

  isCharacterUnlocked (character) {
    if (this.progress.unlockAll || !character.unlockAfterLevel) {
      return true;
    }
    return this.progress.completedLevels.includes(character.unlockAfterLevel - 1);
  }

  completeLevel (levelIndex, stars) {
    if (!this.progress.completedLevels.includes(levelIndex)) {
      this.progress.completedLevels.push(levelIndex);
    }
    const previous = this.progress.stars[levelIndex] || 0;
    this.progress.stars[levelIndex] = Math.max(previous, stars);
    this.save();
  }

  selectCharacter (characterId) {
    this.progress.selectedCharacter = characterId;
    this.save();
  }

  unlockAll () {
    this.progress.unlockAll = true;
    this.save();
  }

  resetProgress () {
    this.data.progress = cloneDefaults().progress;
    this.save();
  }
}
