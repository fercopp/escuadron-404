const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11]
};

const PROGRESSIONS = {
  major: [0, 4, 5, 3],
  minor: [0, 5, 2, 6],
  dorian: [0, 3, 0, 4],
  phrygian: [0, 1, 0, 6],
  lydian: [0, 1, 4, 0]
};

const MELODIES = {
  menu: [0, -1, 4, -1, 7, -1, 6, 4, 5, -1, 4, -1, 2, -1, -1, -1, 0, -1, 4, -1, 7, -1, 9, 8, 7, -1, -1, -1, -1, -1, -1, -1],
  0: [7, -1, 7, 4, -1, 4, 5, -1, 4, -1, 2, -1, 0, -1, -1, -1, 7, -1, 7, 9, -1, 9, 10, -1, 9, -1, 7, -1, 4, -1, -1, -1],
  1: [4, 5, 7, -1, 7, -1, 8, 7, 5, -1, 4, -1, 2, -1, 4, -1, 4, 5, 7, -1, 9, -1, 8, 7, 5, 4, 2, -1, 0, -1, -1, -1],
  2: [0, 1, 0, -1, 4, -1, 3, 1, 0, -1, -1, -1, 7, -1, 8, -1, 7, -1, 5, 4, 3, -1, 1, 0, -1, -1, 1, -1, 0, -1, -1, -1],
  3: [0, 4, 7, 11, -1, 10, 7, -1, 3, -1, 5, -1, 4, 2, 0, -1, 0, 4, 7, 11, 14, -1, 12, 11, 9, -1, 7, -1, 4, -1, -1, -1],
  4: [0, -1, 0, 2, 3, -1, 2, 0, 7, -1, 6, -1, 4, -1, -1, -1, 0, -1, 0, 2, 3, -1, 5, 7, 8, -1, 7, -1, 4, -1, 2, -1]
};

const HOLD_MUSIC = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84];

function midiToFrequency (note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/**
 * Música épica original y efectos sintetizados en tiempo real con Web Audio.
 * No usa archivos de audio: todo se genera con osciladores y ruido.
 */
export class AudioManager {
  constructor (engine) {
    this.engine = engine;
    this.context = null;
    this.musicVolume = 0.65;
    this.sfxVolume = 0.85;
    this.theme = null;
    this.intensity = 1;
    this.step = 0;
    this.nextNoteTime = 0;
    this.timer = null;
    this.lastPlayed = new Map();
  }

  unlock () {
    try {
      if (!this.context) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) {
          return;
        }
        this.context = new AudioContextClass();
        this.master = this.context.createGain();
        this.master.connect(this.context.destination);
        this.compressor = this.context.createDynamicsCompressor();
        this.compressor.threshold.value = -12;
        this.compressor.ratio.value = 4;
        this.compressor.connect(this.master);
        this.reverb = this.context.createConvolver();
        this.reverb.buffer = this.createImpulse(2.2, 2.6);
        this.reverbGain = this.context.createGain();
        this.reverbGain.gain.value = 0.32;
        this.reverb.connect(this.reverbGain);
        this.reverbGain.connect(this.compressor);
        this.musicGain = this.context.createGain();
        this.musicGain.connect(this.compressor);
        this.musicGain.connect(this.reverb);
        this.sfxGain = this.context.createGain();
        this.sfxGain.connect(this.compressor);
        this.sfxReverbSend = this.context.createGain();
        this.sfxReverbSend.gain.value = 0.35;
        this.sfxGain.connect(this.sfxReverbSend);
        this.sfxReverbSend.connect(this.reverb);
        this.noiseBuffer = this.createNoiseBuffer();
        this.applyVolumes();
      }
      if (this.context.state === 'suspended') {
        this.context.resume().catch(() => {});
      }
    } catch (error) {
      this.context = null;
    }
  }

  createImpulse (seconds, decay) {
    const rate = this.context.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = this.context.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let index = 0; index < length; index += 1) {
        data[index] = (Math.random() * 2 - 1) * Math.pow(1 - index / length, decay);
      }
    }
    return buffer;
  }

  createNoiseBuffer () {
    const length = this.context.sampleRate;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      data[index] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setVolumes (music, sfx) {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    this.applyVolumes();
  }

  applyVolumes () {
    if (!this.context) {
      return;
    }
    this.musicGain.gain.value = this.musicVolume * 0.5;
    this.sfxGain.gain.value = this.sfxVolume * 0.9;
  }

  suspend () {
    if (this.context && this.context.state === 'running') {
      this.context.suspend().catch(() => {});
    }
  }

  resume () {
    if (this.context && this.context.state === 'suspended') {
      this.context.resume().catch(() => {});
    }
  }

  startMusic (theme) {
    this.unlock();
    this.theme = theme;
    this.intensity = theme.melody === 'menu' ? 0 : 1;
    if (!this.context) {
      return;
    }
    this.step = 0;
    this.nextNoteTime = this.context.currentTime + 0.1;
    if (!this.timer) {
      this.timer = window.setInterval(() => this.scheduler(), 25);
    }
  }

  stopMusic () {
    this.theme = null;
    if (this.timer) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  setMusicIntensity (level) {
    this.intensity = level;
  }

  scheduler () {
    if (!this.context || !this.theme || this.context.state !== 'running') {
      return;
    }
    const tempo = this.theme.tempo * (this.intensity >= 2 ? 1.12 : 1);
    const stepDuration = 60 / tempo / 4;
    while (this.nextNoteTime < this.context.currentTime + 0.12) {
      this.scheduleStep(this.step, this.nextNoteTime, stepDuration);
      this.nextNoteTime += stepDuration;
      this.step += 1;
    }
  }

  scaleNote (degree) {
    const scale = SCALES[this.theme.mode] || SCALES.minor;
    const octave = Math.floor(degree / 7);
    const index = ((degree % 7) + 7) % 7;
    return this.theme.root + 12 * octave + scale[index];
  }

  scheduleStep (step, time, stepDuration) {
    const beat = step % 16;
    const bar = Math.floor(step / 16);
    const progression = PROGRESSIONS[this.theme.mode] || PROGRESSIONS.minor;
    const chordDegree = progression[bar % progression.length];
    const intensity = this.intensity;
    const output = this.musicGain;

    if (beat === 0 || beat === 8 || (intensity >= 2 && (beat === 4 || beat === 12)) || (intensity === 1 && beat === 10)) {
      this.kick(time, output);
    }
    if (intensity >= 1 && (beat === 4 || beat === 12)) {
      this.snare(time, output, 0.32);
    }
    if (intensity >= 2 && bar % 4 === 3 && beat >= 13) {
      this.snare(time, output, 0.18);
    }
    if ((intensity >= 1 && beat % 2 === 0) || (intensity === 0 && beat % 4 === 2)) {
      this.hat(time, output, beat % 4 === 2 ? 0.08 : 0.05);
    }
    if (beat % 2 === 0) {
      const pattern = [0, 0, 7, 0, 0, 7, 5, 7];
      const bassNote = this.scaleNote(chordDegree) - 12 + (pattern[(beat / 2) % 8] === 7 ? 12 : 0);
      this.tone(time, midiToFrequency(bassNote), stepDuration * 1.8, 'sawtooth', intensity === 0 ? 0.05 : 0.09, output, 600);
    }
    if (beat === 0) {
      for (const offset of [0, 2, 4]) {
        const note = this.scaleNote(chordDegree + offset) + 12;
        this.tone(time, midiToFrequency(note), stepDuration * 15, 'sawtooth', 0.022, output, 1400, 0.25);
        this.tone(time, midiToFrequency(note) * 1.006, stepDuration * 15, 'sawtooth', 0.016, output, 1400, 0.25);
      }
      if (intensity >= 2) {
        for (const offset of [0, 2, 4]) {
          this.tone(time, midiToFrequency(this.scaleNote(chordDegree + offset) + 12), stepDuration * 2, 'square', 0.04, output, 2200);
        }
      }
    }
    if (intensity >= 1) {
      const arpeggio = [0, 2, 4, 7, 4, 2, 4, 7];
      const arpeggioNote = this.scaleNote(chordDegree + arpeggio[beat % 8]) + 24;
      this.tone(time, midiToFrequency(arpeggioNote), stepDuration * 0.8, 'triangle', 0.022, output, 3500);
    }
    if (intensity >= 1 && (beat === 0 || beat === 6 || beat === 10) && bar % 2 === 1) {
      for (const offset of [0, 2, 4]) {
        this.brass(time, midiToFrequency(this.scaleNote(chordDegree + offset) + 12), stepDuration * (beat === 0 ? 3 : 1.5), output);
      }
    }
    if (beat === 0 && bar % 8 === 0) {
      this.noise(time, 1.4, intensity >= 1 ? 0.12 : 0.06, output, 'highpass', 5000);
    }
    if (intensity >= 1 && bar % 4 === 3 && beat >= 12) {
      this.sweep(time, 180 - (beat - 12) * 25, 70, 0.18, 'sine', 0.35, output);
    }
    const melody = MELODIES[this.theme.melody] || MELODIES[0];
    const degree = melody[(bar % 2) * 16 + beat];
    if (degree >= 0 && (intensity >= 1 || bar % 4 < 2)) {
      let length = 1;
      for (let lookahead = 1; lookahead < 4; lookahead += 1) {
        if (melody[((bar % 2) * 16 + beat + lookahead) % 32] === -1) {
          length += 1;
        } else {
          break;
        }
      }
      const note = this.scaleNote(degree) + 24;
      this.lead(time, midiToFrequency(note), stepDuration * length * 0.95, intensity === 0 ? 0.035 : 0.05, output);
      this.tone(time, midiToFrequency(note) * 0.5, stepDuration * length * 0.95, 'triangle', 0.035, output, 3000);
    }
  }

  tone (time, frequency, duration, type, volume, output, cutoff = 4000, attack = 0.005) {
    const context = this.context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(attack + 0.02, duration));
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(output);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.05);
  }

  sweep (time, from, to, duration, type, volume, output) {
    const context = this.context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, time);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), time + duration);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    oscillator.connect(gain);
    gain.connect(output);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.05);
  }

  noise (time, duration, volume, output, filterType, frequency, frequencyEnd) {
    const context = this.context;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, time);
    if (frequencyEnd) {
      filter.frequency.exponentialRampToValueAtTime(frequencyEnd, time + duration);
    }
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(output);
    source.start(time, Math.random() * 0.5);
    source.stop(time + duration + 0.05);
  }

  lead (time, frequency, duration, volume, output) {
    const context = this.context;
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.linearRampToValueAtTime(3200, time + 0.05);
    filter.frequency.exponentialRampToValueAtTime(1400, time + Math.max(0.1, duration));
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.08, duration));
    const vibrato = context.createOscillator();
    const vibratoDepth = context.createGain();
    vibrato.frequency.value = 5.5;
    vibratoDepth.gain.value = frequency * 0.006;
    vibrato.connect(vibratoDepth);
    for (const detune of [-7, 7]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      oscillator.detune.value = detune;
      vibratoDepth.connect(oscillator.frequency);
      oscillator.connect(filter);
      oscillator.start(time);
      oscillator.stop(time + duration + 0.05);
    }
    filter.connect(gain);
    gain.connect(output);
    vibrato.start(time);
    vibrato.stop(time + duration + 0.05);
  }

  brass (time, frequency, duration, output) {
    const context = this.context;
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.value = frequency;
    filter.type = 'lowpass';
    filter.Q.value = 4;
    filter.frequency.setValueAtTime(400, time);
    filter.frequency.linearRampToValueAtTime(2400, time + 0.06);
    filter.frequency.exponentialRampToValueAtTime(700, time + duration);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.045, time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(output);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.05);
  }

  kick (time, output) {
    this.sweep(time, 160, 40, 0.26, 'sine', 0.65, output);
    this.noise(time, 0.02, 0.25, output, 'lowpass', 3000);
  }

  snare (time, output, volume) {
    this.noise(time, 0.2, volume, output, 'bandpass', 2200);
    this.noise(time, 0.12, volume * 0.6, output, 'highpass', 5000);
    this.sweep(time, 260, 160, 0.09, 'triangle', volume * 0.7, output);
  }

  hat (time, output, volume) {
    this.noise(time, 0.04, volume, output, 'highpass', 7000);
  }

  play (name) {
    if (!this.context || this.context.state !== 'running') {
      return;
    }
    const now = this.context.currentTime;
    const last = this.lastPlayed.get(name) || 0;
    if (now - last < 0.035) {
      return;
    }
    this.lastPlayed.set(name, now);
    const output = this.sfxGain;
    const time = now + 0.005;
    switch (name) {
      case 'hitLight':
        this.noise(time, 0.08, 0.35, output, 'bandpass', 2400);
        this.sweep(time, 320, 120, 0.08, 'sine', 0.35, output);
        break;
      case 'hitMedium':
        this.noise(time, 0.12, 0.45, output, 'bandpass', 1500);
        this.sweep(time, 240, 70, 0.12, 'sine', 0.5, output);
        break;
      case 'hitHeavy':
        this.noise(time, 0.22, 0.55, output, 'lowpass', 1800, 300);
        this.sweep(time, 160, 40, 0.25, 'sine', 0.8, output);
        this.noise(time, 0.05, 0.4, output, 'highpass', 3500);
        this.sweep(time + 0.02, 900, 300, 0.12, 'square', 0.06, output);
        break;
      case 'hitMetal':
        this.noise(time, 0.1, 0.35, output, 'bandpass', 3000);
        this.tone(time, 1240, 0.18, 'triangle', 0.12, output);
        this.sweep(time, 220, 80, 0.1, 'sine', 0.45, output);
        break;
      case 'slash':
        this.noise(time, 0.12, 0.3, output, 'highpass', 3000);
        this.tone(time, 1800, 0.2, 'triangle', 0.08, output);
        break;
      case 'whip':
        this.noise(time, 0.06, 0.5, output, 'highpass', 4000);
        this.sweep(time, 2400, 600, 0.05, 'square', 0.12, output);
        break;
      case 'swing':
      case 'throw':
        this.noise(time, 0.12, 0.16, output, 'bandpass', 600, 2400);
        break;
      case 'swingHeavy':
      case 'whoosh':
      case 'enemySwing':
        this.noise(time, 0.2, 0.18, output, 'bandpass', 300, 1600);
        break;
      case 'dodge':
      case 'dash':
        this.noise(time, 0.25, 0.25, output, 'bandpass', 1800, 300);
        break;
      case 'jump':
        this.sweep(time, 280, 640, 0.12, 'square', 0.1, output);
        break;
      case 'jet':
        this.noise(time, 0.6, 0.3, output, 'lowpass', 400, 2000);
        break;
      case 'block':
        this.tone(time, 900, 0.15, 'triangle', 0.2, output);
        this.tone(time, 1350, 0.12, 'triangle', 0.14, output);
        break;
      case 'hurt':
        this.sweep(time, 260, 110, 0.18, 'square', 0.18, output);
        break;
      case 'ko':
        this.sweep(time, 700, 120, 0.35, 'triangle', 0.3, output);
        break;
      case 'explosion':
        this.noise(time, 0.7, 0.7, output, 'lowpass', 1200, 80);
        this.sweep(time, 110, 30, 0.6, 'sine', 0.8, output);
        break;
      case 'thunder':
        this.noise(time, 1.4, 0.8, output, 'lowpass', 2400, 60);
        this.sweep(time, 80, 30, 1.0, 'sine', 0.6, output);
        break;
      case 'zap':
        this.sweep(time, 1400, 180, 0.22, 'sawtooth', 0.16, output);
        break;
      case 'coin':
        this.tone(time, 988, 0.08, 'square', 0.12, output);
        this.tone(time + 0.08, 1319, 0.22, 'square', 0.12, output);
        break;
      case 'heal':
        [660, 830, 990, 1320].forEach((frequency, index) => this.tone(time + index * 0.06, frequency, 0.15, 'sine', 0.18, output));
        break;
      case 'powerUp':
        this.sweep(time, 300, 1500, 0.3, 'square', 0.1, output);
        break;
      case 'denied':
        this.tone(time, 170, 0.08, 'square', 0.12, output);
        this.tone(time + 0.1, 150, 0.1, 'square', 0.12, output);
        break;
      case 'ultimate':
        this.noise(time, 0.9, 0.35, output, 'bandpass', 300, 5000);
        [0, 4, 7, 12].forEach((interval) => this.tone(time + 0.1, midiToFrequency(57 + interval), 0.9, 'sawtooth', 0.08, output, 2200));
        break;
      case 'portal':
        this.sweep(time, 200, 900, 0.35, 'sine', 0.18, output);
        this.sweep(time + 0.05, 260, 1100, 0.3, 'triangle', 0.1, output);
        break;
      case 'wave':
        [0, 7, 12].forEach((interval) => this.tone(time, midiToFrequency(50 + interval), 0.5, 'sawtooth', 0.1, output, 1800));
        break;
      case 'ding':
        this.tone(time, 1320, 0.35, 'sine', 0.2, output);
        break;
      case 'victory':
        [60, 64, 67, 72, 67, 72, 76].forEach((note, index) => this.tone(time + index * 0.11, midiToFrequency(note + 7), index === 6 ? 0.8 : 0.16, 'square', 0.12, output, 3000));
        break;
      case 'roar':
        this.noise(time, 1.0, 0.5, output, 'lowpass', 900, 200);
        this.sweep(time, 120, 60, 1.0, 'sawtooth', 0.3, output);
        break;
      case 'hiss':
        this.noise(time, 0.6, 0.25, output, 'highpass', 5000);
        break;
      case 'scream':
        this.sweep(time, 500, 1100, 0.25, 'sawtooth', 0.12, output);
        this.sweep(time + 0.25, 1100, 400, 0.35, 'sawtooth', 0.12, output);
        break;
      case 'squeak':
        this.sweep(time, 1500, 2400, 0.12, 'sine', 0.25, output);
        this.sweep(time + 0.12, 2400, 1600, 0.1, 'sine', 0.2, output);
        break;
      case 'charge':
        this.sweep(time, 200, 700, 0.4, 'sawtooth', 0.08, output);
        break;
      case 'enemyShot':
        this.sweep(time, 700, 260, 0.14, 'square', 0.08, output);
        break;
      case 'bite':
        this.noise(time, 0.04, 0.4, output, 'bandpass', 2000);
        this.noise(time + 0.07, 0.05, 0.4, output, 'bandpass', 1500);
        break;
      case 'water':
        this.noise(time, 0.6, 0.4, output, 'bandpass', 2200, 300);
        for (let bubble = 0; bubble < 5; bubble += 1) {
          this.sweep(time + bubble * 0.06, 400 + Math.random() * 400, 900, 0.06, 'sine', 0.1, output);
        }
        break;
      case 'poof':
        this.noise(time, 0.25, 0.35, output, 'lowpass', 1400, 200);
        break;
      case 'ring':
        for (let pulse = 0; pulse < 4; pulse += 1) {
          this.tone(time + pulse * 0.12, 440, 0.08, 'sine', 0.15, output);
          this.tone(time + pulse * 0.12, 480, 0.08, 'sine', 0.15, output);
        }
        break;
      case 'holdMusic':
        HOLD_MUSIC.forEach((note, index) => this.tone(time + index * 0.26, midiToFrequency(note), 0.24, 'triangle', 0.12, output, 2500));
        break;
      case 'taunt':
        this.sweep(time, 300, 520, 0.2, 'sawtooth', 0.12, output);
        this.sweep(time + 0.2, 520, 260, 0.3, 'sawtooth', 0.12, output);
        break;
      case 'magic':
        [1046, 1318, 1568, 2093].forEach((frequency, index) => this.tone(time + index * 0.05, frequency, 0.25, 'sine', 0.1, output));
        break;
      case 'wood':
        this.noise(time, 0.12, 0.4, output, 'bandpass', 500);
        break;
      case 'fall':
        this.sweep(time, 1200, 120, 0.7, 'sine', 0.2, output);
        break;
      case 'crickets':
        for (let chirp = 0; chirp < 6; chirp += 1) {
          this.tone(time + chirp * 0.09 + (chirp >= 3 ? 0.35 : 0), 4200, 0.05, 'sine', 0.08, output, 8000);
        }
        break;
      case 'click':
        this.tone(time, 880, 0.05, 'square', 0.08, output);
        break;
      default:
        break;
    }
  }
}
