/**
 * Datos de los integrantes del Escuadrón 404.
 * La lógica del juego solo lee estos objetos, así que agregar un integrante nuevo
 * consiste en añadir una entrada aquí y su textura de rostro en public/faces.
 */
export const CHARACTERS = [
  {
    id: 'dorado',
    motion: 'royal',
    trailColor: 0xffd24a,
    name: 'JOSELUIKI',
    role: 'El héroe dorado que le cae bien a todos',
    description: 'Disfrazado de Aquaman: armadura de escamas doradas, tridente y mucho estilo en cada gesto. El más poderoso y equilibrado del escuadrón. Se lleva bien con todos, hasta con Roberto, y siempre anda platicando con Fermin.',
    face: 'dorado',
    model: { path: 'models/dorado.txt', armSpread: 10, textures: { 'gold-scales': 'textures/gold-scales.webp', 'green-scales': 'textures/green-scales.webp', 'scales-normal': 'textures/scales-normal.webp' } },
    unlockAfterLevel: 0,
    voicePitch: 0.85,
    scale: 1.04,
    stats: { health: 165, speed: 7.1, strength: 1.18, defense: 1.15, energy: 100, critChance: 0.08 },
    look: { skin: 0xc88c69, torso: 0xd9a521, torsoPattern: 'scales', arms: 0xd9a521, armsPattern: 'scales', hands: 0x2e7d3b, legs: 0x1e7b3c, boots: 0x1a6a33, belt: 0xe8b93a, hair: 0x252221, hairStyle: 'wavy', muscles: true, shoulder: 1.12, belly: 1 },
    accessories: ['trident'],
    idleGag: 'chatty',
    startBarks: ['¡Ay, vamos, equipo!', 'Con estilo, por favor.', 'Fermin, luego te cuento lo que me pasó.'],
    light: { damage: 11, range: 2.6, arc: 1.15, knockback: 2.6, duration: 0.34, hits: 3, pose: 'thrust', sound: 'hitMedium', words: ['¡ZAS!', '¡AY, POR FAVOR!', '¡DIVINO!', '¡PAF!'] },
    heavy: { damage: 27, range: 3.2, arc: 1.0, knockback: 10, duration: 0.62, windup: 0.28, pose: 'heavySwing', sound: 'hitHeavy', words: ['¡KRAAK!', '¡CON ESTILO!'] },
    skills: [
      { id: 'tridentThrow', name: 'Lanzar tridente', short: 'TRIDENTE', type: 'projectile', cost: 18, cooldown: 2.4, damage: 34, speed: 24, count: 1, spread: 0, pierce: true, projectile: 'trident', color: 0xffd24a, range: 24, knockback: 6 },
      { id: 'waterWave', name: 'Onda expansiva de agua', short: 'ONDA', type: 'wave', cost: 28, cooldown: 6, damage: 30, radius: 6.5, knockback: 13, color: 0x3fb7ff }
    ],
    ultimate: { name: 'TSUNAMI 404', type: 'tsunami', damage: 72, color: 0x2fa8ff, shout: '¡Tsunami cuatro cero cuatro! ¡Con estilo!' },
    quote: 'El mar no hace deploy en viernes.'
  },
  {
    id: 'rojo',
    motion: 'brawler',
    trailColor: 0xff5a4a,
    name: 'TOPO',
    role: 'El que nadie invitó',
    description: 'Vestido de Chapulín Colorado. Nadie lo quiere, nadie lo invitó y nadie sabe quién le pasó el link. Solo Joseluiki le habla, y por educación. Es rápido y acrobático de tanto practicar cómo salirse de las fotos del grupo.',
    face: 'rojo',
    model: { path: 'models/rojo.txt', armSpread: 10 },
    unlockAfterLevel: 0,
    voicePitch: 1.25,
    scale: 0.96,
    stats: { health: 110, speed: 8.6, strength: 0.92, defense: 0.88, energy: 90, critChance: 0.15, doubleJump: true },
    look: { skin: 0xdaad7a, torso: 0xd8262b, arms: 0xd8262b, hands: 0xd8262b, legs: 0xd8262b, boots: 0xf2c823, shorts: 0xf2c823, hair: 0x2a1a12, hairStyle: 'short', shoulder: 0.92, belly: 1 },
    accessories: [],
    idleGag: 'ignored',
    startBarks: ['¿Hola? ¿Alguien?', '¿Por qué nadie me esperó?', 'Joseluiki, tú sí me quieres, ¿verdad?', 'Creo que me sacaron del grupo de WhatsApp.'],
    light: { damage: 7.5, range: 2.1, arc: 1.3, knockback: 1.6, duration: 0.2, hits: 4, pose: 'punch', sound: 'hitLight', words: ['¡PIM!', '¡¿ME VISTE?!', '¡NADIE ME VIO!'] },
    heavy: { damage: 21, range: 2.6, arc: 1.1, knockback: 9, duration: 0.5, windup: 0.18, lunge: 5, pose: 'kick', sound: 'hitHeavy', words: ['¡PATADA!', '¡ZAS!'] },
    skills: [
      { id: 'acroFlip', name: 'Salto acrobático', short: 'MORTAL', type: 'leap', cost: 18, cooldown: 3, damage: 26, radius: 3.6, distance: 7, height: 13, color: 0xff4a4a },
      { id: 'surprise', name: 'Ataque sorpresa', short: 'SORPRESA', type: 'teleportStrike', cost: 22, cooldown: 4, damage: 38, range: 15 }
    ],
    ultimate: { name: '¡NO CONTABAN CONMIGO!', type: 'chain', damage: 46, hits: 10, color: 0xff3b3b, shout: '¡No contaban conmigo! Bueno, nunca cuentan conmigo.' },
    quote: '¡Síganme los que compilan!'
  },
  {
    id: 'vaquero',
    motion: 'swagger',
    trailColor: 0xffb347,
    name: 'RAMIRO',
    role: 'El líder de la bota con sorpresa',
    description: 'Vestido de Woody, el vaquero. Jefe de Gerry y de Joseluiki, buen líder y con carisma. Tiene tatuajes, se sabe todas las canciones y usa Linux. Se lleva bien con todos menos con Topo y Roberto. Latigazos, embestidas y una serpiente dorada que vive en su bota y que, según todos, es de tamaño real.',
    face: 'vaquero',
    model: { path: 'models/vaquero.txt', armSpread: 10 },
    unlockAfterLevel: 0,
    voicePitch: 1.0,
    scale: 1.0,
    stats: { health: 135, speed: 7.0, strength: 1.05, defense: 1.0, energy: 100, critChance: 0.08 },
    look: { skin: 0xa57a62, torso: 0xf0b429, torsoPattern: 'plaid', arms: 0xf0b429, armsPattern: 'plaid', hands: 0xc79068, legs: 0x2f5fa8, boots: 0x9a5a2a, belt: 0x5a3418, hair: 0x100f12, hairStyle: 'long', shoulder: 1, belly: 1, vest: true },
    accessories: ['whip', 'bootSnake'],
    idleGag: 'sing',
    startBarks: ['Gerry, Joseluiki, conmigo. Los demás, como puedan.', 'sudo apt install victoria', 'Topo, ¿quién te invitó?', '¡Equipo, a darle!'],
    light: { damage: 9.5, range: 3.6, arc: 0.85, knockback: 2.2, duration: 0.3, hits: 3, pose: 'whip', sound: 'whip', words: ['¡CHAS!', '¡SUDO!', '¡KERNEL PANIC!'] },
    heavy: { damage: 23, range: 2.6, arc: 1.2, knockback: 11, duration: 0.6, windup: 0.22, lunge: 7, pose: 'shoulder', sound: 'hitHeavy', words: ['¡EMBESTIDA!', '¡BAM!'] },
    skills: [
      { id: 'snakeBite', name: 'Mordida de la bota', short: 'SERPIENTE', type: 'snake', cost: 20, cooldown: 3.2, damage: 34, radius: 4.8, arc: 1.1 },
      { id: 'lasso', name: 'Latigazo arrastre', short: 'LAZO', type: 'lasso', cost: 18, cooldown: 4, damage: 15, range: 10 }
    ],
    ultimate: { name: 'LA SERPIENTE DE LA BOTA', type: 'snakeKing', damage: 42, color: 0xffcc22, shout: '¡La serpiente de la bota! Y eso que no es la talla completa.' },
    quote: '¡No te sientes ahí!'
  },
  {
    id: 'gorro',
    motion: 'hero',
    trailColor: 0x7dff9a,
    name: 'TATA',
    role: 'El veterano de los memes',
    description: 'Disfrazado de Link. Tiene más de 40 años, es jefe de Minivan, hace memes de todo, es fanático de Zelda y sostiene que Dragon Ball GT no es canon. Espada, escudo y magia de Hyrule.',
    face: 'gorro',
    model: { path: 'models/gorro.txt', armSpread: 10 },
    unlockAfterLevel: 0,
    voicePitch: 0.95,
    scale: 1.0,
    stats: { health: 140, speed: 7.4, strength: 1.02, defense: 1.12, energy: 100, critChance: 0.1 },
    look: { skin: 0xc19784, torso: 0x34363f, arms: 0x2a2b31, hands: 0x5a3a22, legs: 0x2a2b31, boots: 0x5a3a22, straps: 0xb3262e, hair: 0x181819, hairStyle: 'none', hat: 0x2f9e3e, shoulder: 1.02, belly: 1.05 },
    accessories: ['sword', 'shield', 'hat'],
    idleGag: 'memer',
    startBarks: ['Esto ya es meme.', 'Dragon Ball GT no es canon. Punto.', 'Minivan, a trabajar.', 'En mis tiempos los Zelda eran en 2D.'],
    light: { damage: 10.5, range: 2.8, arc: 1.25, knockback: 2.4, duration: 0.3, hits: 3, pose: 'slash', sound: 'slash', words: ['¡HYAAA!', '¡MEME!', '¡NO CANON!'] },
    heavy: { damage: 25, range: 3.3, arc: 3.2, knockback: 9, duration: 0.65, windup: 0.15, pose: 'spin', sound: 'slash', words: ['¡GIRO!', '¡FIUUU!'] },
    skills: [
      { id: 'magicBolts', name: 'Proyectiles mágicos', short: 'MAGIA', type: 'projectile', cost: 16, cooldown: 2, damage: 17, speed: 20, count: 3, spread: 0.24, pierce: false, projectile: 'orb', color: 0x5dff7a, range: 20, knockback: 3 },
      { id: 'shield', name: 'Escudo reflector', short: 'ESCUDO', type: 'buff', kind: 'shield', cost: 20, cooldown: 7, duration: 4 }
    ],
    ultimate: { name: 'FURIA DE HYRULE', type: 'forestFury', damage: 64, color: 0x52ff8a, shout: '¡Furia de Hyrule!' },
    quote: 'Es peligroso ir solo. Mejor vamos todos.'
  },
  {
    id: 'tanque',
    motion: 'heavy',
    trailColor: 0x6aa6ff,
    name: 'MINIVAN',
    role: 'El veterano grandote de la empresa',
    description: 'Le dicen Minivan porque es grandote y le caben todos. Es el que más años lleva en la empresa y el que mejor se esconde para no hacer nada. Compañero de Tata, fan de Pokémon y, según todos, novio secreto de Gerry. Casi imposible de tumbar.',
    face: 'tanque',
    model: { path: 'models/tanque.txt', armSpread: 10 },
    unlockAfterLevel: 0,
    voicePitch: 0.7,
    scale: 1.12,
    stats: { health: 230, speed: 5.7, strength: 1.32, defense: 1.55, energy: 120, critChance: 0.05, superArmor: true },
    look: { skin: 0xdca692, torso: 0x1f3a6b, torsoPattern: 'armor', arms: 0x1f3a6b, hands: 0x18181c, legs: 0x1b2f55, boots: 0x18181c, belt: 0x7a1c22, straps: 0xb52430, hair: 0x252424, hairStyle: 'short', shoulder: 1.3, belly: 1.38, emblem: 'CT' },
    accessories: ['shoulderPads'],
    idleGag: 'slacker',
    startBarks: ['Tengo más años aquí que el servidor.', 'Ahorita no, estoy capturando un Pokémon raro.', 'Tata, cúbreme.', 'Súbanse, aquí caben todos.'],
    light: { damage: 13.5, range: 2.4, arc: 1.25, knockback: 4.5, duration: 0.42, hits: 2, pose: 'punch', sound: 'hitHeavy', words: ['¡PUM!', '¡BEEP BEEP!', '¡PLACAJE!'] },
    heavy: { damage: 31, range: 3.6, arc: 3.2, knockback: 12, duration: 0.75, windup: 0.35, pose: 'slam', sound: 'explosion', words: ['¡CRASH!', '¡TERREMOTO!'] },
    skills: [
      { id: 'charge', name: 'Modo minivan', short: 'MINIVAN', type: 'dash', cost: 20, cooldown: 3.5, damage: 30, distance: 10, duration: 0.5, knockback: 14 },
      { id: 'armor', name: 'Modo muralla', short: 'MURALLA', type: 'buff', kind: 'armor', cost: 25, cooldown: 9, duration: 6 }
    ],
    ultimate: { name: 'IMPACTO CT', type: 'impact', damage: 115, color: 0xff3b3b, shout: '¡Impacto C T!' },
    quote: 'Yo nomás vine por los tacos.'
  },
  {
    id: 'espia',
    motion: 'cool',
    trailColor: 0xc77dff,
    name: 'GERRY',
    role: 'El jefe fan de El Señor de los Anillos y One Piece',
    description: 'Jefe de Joseluiki y primer amigo de Fermin, al que le enseñó casi todo. Fan de El Señor de los Anillos y de One Piece. Se viste como Black Widow. Le cae mal Roberto y todos le hacen carrilla por su relación secreta con Minivan. Sigilo, críticos y acrobacias.',
    face: 'espia',
    model: { path: 'models/espia.txt', armSpread: 10 },
    unlockAfterLevel: 0,
    voicePitch: 1.05,
    scale: 1.0,
    stats: { health: 118, speed: 8.2, strength: 1.04, defense: 0.92, energy: 90, critChance: 0.26, doubleJump: true },
    look: { skin: 0xac7d6a, torso: 0x17171c, arms: 0x17171c, hands: 0x101014, legs: 0x17171c, boots: 0x101014, belt: 0x2c2c33, straps: 0x9a1b22, hair: 0x1a120e, hairStyle: 'wavy', shoulder: 0.98, belly: 1 },
    accessories: [],
    idleGag: 'fan',
    startBarks: ['Voy a ser el rey de los deploys, como Luffy.', '¿Y el segundo desayuno? Como buen hobbit.', 'Fermin, pon atención, esto te lo enseñé yo.', '¿Minivan viene? Digo... ¿vienen todos?'],
    light: { damage: 9, range: 2.3, arc: 1.25, knockback: 2, duration: 0.24, hits: 4, pose: 'kick', sound: 'hitLight', words: ['¡TAC!', '¡ESTILO PIRATA!', '¡POR LA COMARCA!'] },
    heavy: { damage: 23, range: 2.7, arc: 1.2, knockback: 9, duration: 0.55, windup: 0.18, lunge: 4, pose: 'uppercut', sound: 'hitHeavy', words: ['¡ZAS!', '¡KO!'] },
    skills: [
      { id: 'stealth', name: 'Sigilo', short: 'SIGILO', type: 'buff', kind: 'stealth', cost: 22, cooldown: 8, duration: 5 },
      { id: 'vault', name: 'Voltereta', short: 'VOLTERETA', type: 'leap', cost: 16, cooldown: 2.6, damage: 22, radius: 3.2, distance: 8, height: 12, color: 0xb31b2b }
    ],
    ultimate: { name: 'OPERACIÓN 404', type: 'chain', damage: 52, hits: 8, color: 0xd0213a, shout: 'Operación cuatro cero cuatro. Más larga que la versión extendida de El Señor de los Anillos.' },
    quote: 'Este mensaje se autodestruirá en producción.'
  },
  {
    id: 'mini',
    motion: 'brawler',
    trailColor: 0xff7a7a,
    name: 'RAÚL',
    role: 'El chaparro mal hablado',
    description: 'Chaparro, por eso le tocó el traje de Ant-Man. Mal hablado, se lleva bien con todos, es fan de Smash Bros. y anda urgido por conseguir novia. Se encoge todavía más y trepa a sus enemigos.',
    face: 'mini',
    model: { path: 'models/mini.txt', armSpread: 10 },
    unlockAfterLevel: 0,
    voicePitch: 1.6,
    scale: 0.52,
    stats: { health: 95, speed: 8.9, strength: 0.98, defense: 0.85, energy: 85, critChance: 0.2 },
    look: { skin: 0xa3806d, torso: 0xb3202a, torsoPattern: 'armor', arms: 0x141416, hands: 0x141416, legs: 0x141416, boots: 0xb3202a, belt: 0x3a3a40, straps: 0x141416, hair: 0x221a1a, hairStyle: 'short', shoulder: 1, belly: 1 },
    accessories: [],
    idleGag: 'romeo',
    startBarks: ['¡Qué pedo, banda!', '¡No mames, otra vez bugs!', '¿Alguien tiene el número de alguna amiga?', 'Esto se arregla con unas retas de Smash.'],
    light: { damage: 7.5, range: 1.9, arc: 1.4, knockback: 1.5, duration: 0.18, hits: 5, pose: 'punch', sound: 'hitLight', words: ['¡NO MAMES!', '¡#$%@!', '¡TOMA, GÜEY!'] },
    heavy: { damage: 19, range: 2.2, arc: 1.3, knockback: 8, duration: 0.48, windup: 0.15, lunge: 3, pose: 'uppercut', sound: 'hitHeavy', backstab: 1.8, words: ['¡SORPRESA!', '¡PUM!'] },
    skills: [
      { id: 'shrink', name: 'Encogerse más', short: 'ENCOGER', type: 'buff', kind: 'shrink', cost: 18, cooldown: 8, duration: 6 },
      { id: 'climb', name: 'Trepar enemigo', short: 'TREPAR', type: 'climb', cost: 20, cooldown: 4.5, damage: 8, hits: 8, duration: 2.4, range: 12 }
    ],
    ultimate: { name: 'MINI DESTRUCCIÓN', type: 'giant', damage: 40, duration: 7, color: 0xff4040, shout: '¡Mini destrucción! ¡Como en Smash, güey!' },
    quote: 'El tamaño no importa, importa el uptime.'
  },
  {
    id: 'azul1',
    motion: 'tech',
    trailColor: 0x5ee7ff,
    name: 'FERMIN',
    role: 'El rico que no hace nada (y le vale)',
    description: 'Armadura Coppel azul y amarilla, pagada de contado. Golpes mecánicos y propulsores. Tiene muchísimo dinero, en el trabajo no hace nada y le vale, todos le hacen carrilla, se pelea con Abraham por Joseluiki y le aterra que Roberto lo vea. Pasivo: si no hace nada, recarga energía.',
    face: 'azul1',
    model: { path: 'models/azul1.txt', armSpread: 10 },
    unlockAfterLevel: 0,
    voicePitch: 0.95,
    scale: 1.03,
    stats: { health: 148, speed: 6.9, strength: 1.12, defense: 1.25, energy: 110, critChance: 0.08 },
    look: { skin: 0xd3a490, torso: 0x1d5fd0, torsoPattern: 'armor', torsoAccent: 0xf2c41d, arms: 0x1d5fd0, armsPattern: 'armor', hands: 0xf2c41d, legs: 0x1d5fd0, boots: 0xf2c41d, belt: 0xf2c41d, hair: 0x282421, hairStyle: 'long', muscles: true, shoulder: 1.15, belly: 1 },
    accessories: ['jetpack', 'shoulderPads'],
    idleGag: 'nervous',
    passive: 'lazy',
    startBarks: ['Ahorita lo hago...', 'Ya me tocaba descanso.', 'Le vale.', '¿Hoy también hay que trabajar?', 'Le pago a alguien para que pelee por mí.'],
    hitColors: [0x3bd16f, 0xffd21f, 0xffffff],
    light: { damage: 12, range: 2.4, arc: 1.2, knockback: 3, duration: 0.32, hits: 3, pose: 'punch', sound: 'hitMetal', words: ['¡CLANK!', '¡CHA-CHING!', '¡PUM!'] },
    heavy: { damage: 25, range: 4.4, arc: 0.7, knockback: 11, duration: 0.6, windup: 0.25, pose: 'blast', sound: 'zap', words: ['¡FZZZT!', '¡CHA-CHING!', '¡YO INVITO!'] },
    skills: [
      { id: 'energyShot', name: 'Disparo de billetes', short: 'BILLETES', type: 'projectile', cost: 10, cooldown: 0.7, damage: 21, speed: 30, count: 1, spread: 0, pierce: false, projectile: 'beam', color: 0x5dff7a, range: 26, knockback: 3 },
      { id: 'thrusters', name: 'Propulsores', short: 'PROPULSOR', type: 'leap', cost: 20, cooldown: 3.5, damage: 30, radius: 4.5, distance: 6, height: 17, color: 0x5ee7ff, jet: true }
    ],
    ultimate: { name: 'SOBRECARGA', type: 'overload', damage: 26, color: 0x5ee7ff, shout: '¡Sobrecarga! ¡Yo invito!' },
    quote: 'Funciona con 12 parches y un reinicio.'
  },
  {
    id: 'azul2',
    motion: 'brawler',
    trailColor: 0xff7ad9,
    name: 'ABRAHAM EL MANIACO',
    role: 'Gym rat perfumado y maniaco',
    description: 'Su armadura Coppel la sigue pagando en abonos. Entrena todos los días, huele increíble desde tres cuadras, siempre anda detrás de Roberto y todo lo que le dices lo entiende en doble sentido.',
    face: 'azul2',
    model: { path: 'models/azul2.txt', armSpread: 10 },
    unlockAfterLevel: 2,
    voicePitch: 1.1,
    scale: 1.02,
    stats: { health: 150, speed: 7.3, strength: 1.18, defense: 1.12, energy: 100, critChance: 0.12 },
    look: { skin: 0xd9a77f, torso: 0xd9a77f, arms: 0xd9a77f, hands: 0xd9a77f, legs: 0x2c3b5a, boots: 0x2a2522, belt: 0x4a3322, hair: 0x151412, hairStyle: 'short', muscles: true, shoulder: 1.42, belly: 1 },
    accessories: ['dumbbell'],
    idleGag: 'perfume',
    light: { damage: 12, range: 2.4, arc: 1.2, knockback: 3.2, duration: 0.3, hits: 3, pose: 'punch', sound: 'hitMetal', words: ['¡CLANK!', '¡UNA MÁS!', '¡MÁS DURO!', '¡ASÍ MERO!'] },
    heavy: { damage: 27, range: 2.8, arc: 1.2, knockback: 11, duration: 0.55, windup: 0.2, lunge: 3, pose: 'uppercut', sound: 'hitHeavy', words: ['¡MANCUERNAZO!', '¡UY, QUÉ RICO!'] },
    skills: [
      { id: 'perfumeCloud', name: 'Nube de perfume', short: 'PERFUME', type: 'taunt', cost: 20, cooldown: 6, radius: 7, duration: 2.6, damage: 14, cloud: 0xff7ad9, popup: '¡PSST PSST!', voice: 'Huelan esto, mis amores.', pose: 'raise' },
      { id: 'pump', name: 'Día de pecho', short: 'PUMP', type: 'buff', kind: 'pump', cost: 22, cooldown: 9, duration: 7 }
    ],
    ultimate: { name: '¡SERIE AL FALLO!', type: 'chain', damage: 44, hits: 12, color: 0xff7ad9, shout: '¡Serie al fallo! ¡Más duro, más duro!' },
    quote: '¿Hueles eso? Es disciplina.'
  },
  {
    id: 'telefono',
    motion: 'phone',
    trailColor: 0xffe066,
    name: 'GRABRIEL',
    role: 'El dormilón que pronto será papá',
    description: 'Se queda dormido en todos lados, es compañero de Abraham, fan de Bob Esponja y tiene un hijo en camino. Cuando no está dormido está al teléfono: pide apoyo aéreo, confunde a todos con su nombre y pone en espera a la realidad.',
    face: 'telefono',
    model: { path: 'models/telefono.txt', armSpread: 10 },
    unlockAfterLevel: 3,
    voicePitch: 0.92,
    scale: 1.0,
    stats: { health: 130, speed: 7.3, strength: 1.02, defense: 1.08, energy: 95, critChance: 0.1 },
    look: { skin: 0xc79982, torso: 0x1d1d22, torsoPattern: 'armor', arms: 0x1d1d22, hands: 0x111114, legs: 0x1d1d22, boots: 0x111114, belt: 0x6e1a22, straps: 0x8c1c26, hair: 0x1c1410, hairStyle: 'short', shoulder: 1.05, belly: 1, emblem: 'CT' },
    accessories: ['phone'],
    idleGag: 'sleepy',
    startBarks: ['Zzz... ¿eh? ¡Ya llegué!', 'Soy Grabriel. Con R.', 'Esto es por mi hijo que viene en camino.', 'Abraham, despiértame si viene Roberto.'],
    light: { damage: 10, range: 2.3, arc: 1.25, knockback: 2.4, duration: 0.28, hits: 3, pose: 'punch', sound: 'hitMedium', words: ['¡RING!', '¡DESPIERTO!', '¡POR MI HIJO!'] },
    heavy: { damage: 22, range: 3.6, arc: 0.9, knockback: 9, duration: 0.55, windup: 0.2, pose: 'whip', sound: 'whip', words: ['¡CORDÓN!', '¡ZAS!'] },
    skills: [
      { id: 'airstrike', name: 'Apoyo aéreo', short: 'LLAMADA', type: 'airstrike', cost: 26, cooldown: 6, damage: 34, count: 5, radius: 2.8, delay: 1.1 },
      { id: 'taunt', name: '¡Soy Grabriel!', short: 'GRABRIEL', type: 'taunt', cost: 16, cooldown: 7, radius: 8, duration: 3.2 }
    ],
    ultimate: { name: 'LLAMADA EN ESPERA', type: 'freeze', damage: 85, duration: 3.5, color: 0x9ad8ff, shout: 'Su llamada es muy importante para nosotros.' },
    quote: 'Soy Grabriel. Sí, con R.'
  }
];

export const NPCS = {
  sabio: { id: 'sabio', name: 'SAN NAVA', title: 'El que ascendió y todo lo sabe', face: 'sabio', voicePitch: 0.8, model: { path: 'models/sabio.txt' } },
  cerro: { id: 'cerro', name: 'ROBERTO', face: 'cerro', voicePitch: 0.6, model: { path: 'models/cerro.txt' } }
};

export const FACE_IDS = ['dorado', 'rojo', 'vaquero', 'gorro', 'tanque', 'espia', 'mini', 'azul1', 'azul2', 'telefono', 'sabio', 'cerro'];

export function getCharacter (id) {
  return CHARACTERS.find((character) => character.id === id) || CHARACTERS[0];
}

export function getSpeaker (id) {
  const character = CHARACTERS.find((entry) => entry.id === id);
  if (character) {
    return { name: character.name, face: character.face, voicePitch: character.voicePitch };
  }
  if (NPCS[id]) {
    return NPCS[id];
  }
  return { name: id, face: null, voicePitch: 1 };
}
