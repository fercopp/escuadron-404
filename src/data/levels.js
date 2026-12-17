export const LEVELS = [
  {
    id: 'local',
    number: 1,
    name: 'EL DESASTRE EN EL LOCAL',
    tagline: 'Oficinas de CT Internacional, Hermosillo, Sonora. Los bugs salieron de las impresoras.',
    theme: 'city',
    cardColors: ['#ff8a5c', '#3b1d6e'],
    palette: { skyTop: 0x1f8fd6, skyBottom: 0xc6ecff, fog: 0xd5ecf7, fogNear: 45, fogFar: 150, ground: 0xe6dccd, sun: 0xfff1dc, sunIntensity: 3.0, hemiSky: 0xbcd4ff, hemiGround: 0xb9a4d9, hemiIntensity: 1.5, clouds: 0xffffff },
    arenaRadius: 30,
    hazard: 'none',
    tutorial: true,
    music: { root: 45, tempo: 124, mode: 'minor', melody: 0 },
    waves: [
      { objective: 'Aplasta los bugs del local', enemies: [{ type: 'bug', count: 4 }] },
      { objective: 'Detén a los becarios zombi', enemies: [{ type: 'intern', count: 3 }, { type: 'bug', count: 3 }] },
      { objective: 'Cierra las ventanas emergentes', enemies: [{ type: 'popup', count: 3 }, { type: 'intern', count: 2 }, { type: 'bug', count: 2 }] }
    ],
    boss: 'serverBoss',
    tokens: 6,
    intro: 'local-intro',
    outro: 'local-outro'
  },
  {
    id: 'reino',
    number: 2,
    name: 'EL CAOS DE HYRULE',
    tagline: 'Bosque mágico, trampas de picos y criaturas que no pidieron estar aquí.',
    theme: 'forest',
    cardColors: ['#3bd16f', '#123a2a'],
    palette: { skyTop: 0x2a96e0, skyBottom: 0xd8f4ff, fog: 0xd0eef0, fogNear: 42, fogFar: 140, ground: 0x8fd06a, sun: 0xfff4dc, sunIntensity: 3.0, hemiSky: 0xc4dcff, hemiGround: 0xa8b8e0, hemiIntensity: 1.5, clouds: 0xffffff },
    arenaRadius: 31,
    hazard: 'spikes',
    music: { root: 50, tempo: 132, mode: 'dorian', melody: 1 },
    waves: [
      { objective: 'Limpia el claro de slimes', enemies: [{ type: 'slime', count: 5 }] },
      { objective: 'Los duendes lanceros atacan', enemies: [{ type: 'goblin', count: 3 }, { type: 'slime', count: 3 }] },
      { objective: 'Apaga los fuegos fatuos', enemies: [{ type: 'wisp', count: 3 }, { type: 'goblin', count: 3 }] }
    ],
    boss: 'mossGolem',
    tokens: 7,
    intro: 'reino-intro',
    outro: 'reino-outro'
  },
  {
    id: 'montana',
    number: 3,
    name: 'LA MONTAÑA DE LAS TORMENTAS',
    tagline: 'Rayos, lluvia y gigantes de roca. Muévete cuando veas el círculo rojo.',
    theme: 'mountain',
    cardColors: ['#7a8ab8', '#141a33'],
    palette: { skyTop: 0x2a3558, skyBottom: 0x8a9cc4, fog: 0x7d8db5, fogNear: 30, fogFar: 110, ground: 0x9aa0b4, sun: 0xd8e4ff, sunIntensity: 2.3, hemiSky: 0xa8b8e8, hemiGround: 0x6a6090, hemiIntensity: 1.35, clouds: 0x8a94b8 },
    arenaRadius: 30,
    hazard: 'lightning',
    music: { root: 43, tempo: 138, mode: 'phrygian', melody: 2 },
    waves: [
      { objective: 'Resiste a los diablillos de tormenta', enemies: [{ type: 'imp', count: 4 }] },
      { objective: 'Derriba a los gigantes de roca', enemies: [{ type: 'brute', count: 2 }, { type: 'imp', count: 3 }] },
      { objective: 'Silencia a los invocarrayos', enemies: [{ type: 'stormcaller', count: 3 }, { type: 'brute', count: 1 }, { type: 'imp', count: 2 }] }
    ],
    boss: 'thunderTitan',
    tokens: 7,
    intro: 'montana-intro',
    outro: 'montana-outro'
  },
  {
    id: 'caos',
    number: 4,
    name: 'LA DIMENSIÓN DEL CAOS',
    tagline: 'Plataformas flotantes, portales y patos de hule con intenciones.',
    theme: 'chaos',
    cardColors: ['#d24bff', '#1a0b33'],
    palette: { skyTop: 0x5a2fd0, skyBottom: 0xffb3e8, fog: 0xe0a8e8, fogNear: 50, fogFar: 160, ground: 0xf2f2f2, sun: 0xffffff, sunIntensity: 2.8, hemiSky: 0xffc8ff, hemiGround: 0x9a80d8, hemiIntensity: 1.5, clouds: 0xffe6fb },
    arenaRadius: 34,
    hazard: 'void',
    music: { root: 48, tempo: 140, mode: 'lydian', melody: 3 },
    waves: [
      { objective: 'Neutraliza a los patos de hule', enemies: [{ type: 'duck', count: 4 }] },
      { objective: 'Desconecta las cafeteras asesinas', enemies: [{ type: 'coffee', count: 3 }, { type: 'duck', count: 2 }] },
      { objective: 'Borra los cubos glitch', enemies: [{ type: 'glitch', count: 4 }, { type: 'coffee', count: 2 }] }
    ],
    boss: 'infiniteLoop',
    tokens: 8,
    intro: 'caos-intro',
    outro: 'caos-outro'
  },
  {
    id: 'cerro',
    number: 5,
    name: 'EL JEFE FINAL: CERRO DE LA CAMPANA',
    tagline: 'El cerro de las antenas en Hermosillo. Aquí empezó la falla dimensional.',
    theme: 'hill',
    cardColors: ['#ffb347', '#2a1020'],
    palette: { skyTop: 0x3a4aa8, skyBottom: 0xffb27a, fog: 0xf0b090, fogNear: 45, fogFar: 150, ground: 0xc89a72, sun: 0xffd4a0, sunIntensity: 2.9, hemiSky: 0xffc8a8, hemiGround: 0x9a7ac0, hemiIntensity: 1.4, clouds: 0xffe2cc },
    arenaRadius: 28,
    hazard: 'lightning',
    music: { root: 41, tempo: 146, mode: 'minor', melody: 4 },
    waves: [
      { objective: 'Abre paso hasta la cima', enemies: [{ type: 'intern', count: 3 }, { type: 'goblin', count: 2 }, { type: 'imp', count: 2 }] },
      { objective: 'La guardia personal de Roberto', enemies: [{ type: 'brute', count: 2 }, { type: 'coffee', count: 2 }, { type: 'popup', count: 2 }] }
    ],
    boss: 'lordDeploy',
    tokens: 6,
    intro: 'cerro-intro',
    outro: 'cerro-outro'
  }
];
