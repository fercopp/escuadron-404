/**
 * Comportamientos disponibles en EnemyAI: melee, ranged, charger, flyer, brute, caster, boss.
 */
export const ENEMY_TYPES = {
  bug: { name: 'Bug', model: 'bug', behavior: 'melee', health: 28, speed: 4.4, damage: 6, range: 1.6, cooldown: 1.1, windup: 0.35, radius: 0.6, mass: 0.7, height: 1, words: ['¡CRUNCH!', '¡SPLAT!'] },
  intern: { name: 'Becario zombi', model: 'intern', behavior: 'melee', health: 46, speed: 3.1, damage: 10, range: 1.9, cooldown: 1.4, windup: 0.5, radius: 0.65, mass: 1, height: 2.2, words: ['¡UFF!', '¡PAF!'] },
  popup: { name: 'Ventana emergente', model: 'popup', behavior: 'ranged', health: 34, speed: 3.2, damage: 8, range: 11, cooldown: 2.3, windup: 0.5, radius: 0.75, mass: 0.6, height: 1.2, flying: true, hover: 2.3, projectile: 'ad', projectileSpeed: 11, color: 0xff3366, words: ['¡CERRADO!', '¡CLIC!'] },
  slime: { name: 'Slime', model: 'slime', behavior: 'melee', health: 38, speed: 3.7, damage: 9, range: 1.7, cooldown: 1.2, windup: 0.45, radius: 0.7, mass: 0.8, height: 1.1, words: ['¡BLOP!', '¡SPLASH!'] },
  goblin: { name: 'Duende lancero', model: 'goblin', behavior: 'charger', health: 52, speed: 3.9, damage: 14, range: 9, cooldown: 2.6, windup: 0.6, radius: 0.6, mass: 0.9, height: 1.8, dashSpeed: 17, words: ['¡JIJI!', '¡ZAS!'] },
  wisp: { name: 'Fuego fatuo', model: 'wisp', behavior: 'ranged', health: 36, speed: 3.6, damage: 9, range: 12, cooldown: 2.1, windup: 0.45, radius: 0.6, mass: 0.5, height: 1, flying: true, hover: 2.6, projectile: 'orb', projectileSpeed: 12, color: 0x7dff9a, words: ['¡FSSS!', '¡PUF!'] },
  brute: { name: 'Gigante de roca', model: 'brute', behavior: 'brute', health: 150, speed: 2.5, damage: 22, range: 3.6, cooldown: 2.4, windup: 0.95, radius: 1.15, mass: 3.5, height: 3.6, superArmor: true, words: ['¡CRAAACK!', '¡BOOM!'] },
  imp: { name: 'Diablillo de tormenta', model: 'imp', behavior: 'flyer', health: 40, speed: 5.4, damage: 10, range: 1.8, cooldown: 1.6, windup: 0.4, radius: 0.55, mass: 0.5, height: 1, flying: true, hover: 2.8, words: ['¡IIII!', '¡ZAP!'] },
  stormcaller: { name: 'Invocarrayos', model: 'stormcaller', behavior: 'caster', health: 62, speed: 2.8, damage: 18, range: 13, cooldown: 3.4, windup: 0.8, radius: 0.65, mass: 1, height: 2.2, words: ['¡KZZT!', '¡CRACK!'] },
  duck: { name: 'Pato de hule', model: 'duck', behavior: 'charger', health: 70, speed: 3.6, damage: 14, range: 10, cooldown: 2.4, windup: 0.55, radius: 0.85, mass: 1.2, height: 1.6, dashSpeed: 18, words: ['¡CUAC!', '¡SQUEAK!'] },
  coffee: { name: 'Cafetera asesina', model: 'coffee', behavior: 'ranged', health: 62, speed: 2.9, damage: 11, range: 11, cooldown: 2, windup: 0.5, radius: 0.75, mass: 1, height: 1.6, projectile: 'coffee', projectileSpeed: 13, color: 0x6b3b1a, words: ['¡GLUP!', '¡BLUB!'] },
  glitch: { name: 'Cubo glitch', model: 'glitch', behavior: 'flyer', health: 50, speed: 5.8, damage: 12, range: 1.9, cooldown: 1.5, windup: 0.35, radius: 0.65, mass: 0.6, height: 1.2, flying: true, hover: 2.6, words: ['¡GL1TCH!', '¡ERR!'] }
};

/**
 * Ataques de jefe implementados en EnemyAI: slam, charge, burst, aimed, summon, rings, strikes, rain404, teleport.
 */
export const BOSSES = {
  serverBoss: {
    name: 'EL SERVIDOR CAÍDO',
    title: 'Error 500 con patas',
    model: 'serverBoss',
    health: 520,
    speed: 2.7,
    damage: 18,
    radius: 1.9,
    mass: 9,
    height: 5,
    projectile: 'ad',
    color: 0xff3366,
    intro: '¡ERROR 500! ¡NADIE ME REINICIA!',
    words: ['¡BZZZT!', '¡ERROR!'],
    phases: [
      { threshold: 1, attacks: ['slam', 'burst', 'aimed'], speed: 1, cooldown: 2.3, summon: 'bug' },
      { threshold: 0.62, attacks: ['slam', 'charge', 'summon', 'burst'], speed: 1.15, cooldown: 1.9, summon: 'bug' },
      { threshold: 0.3, attacks: ['rings', 'burst', 'charge', 'aimed'], speed: 1.3, cooldown: 1.5, summon: 'bug' }
    ]
  },
  mossGolem: {
    name: 'EL GÓLEM DE MUSGO',
    title: 'Guardián del bosque, sin permisos de escritura',
    model: 'mossGolem',
    health: 700,
    speed: 2.4,
    damage: 22,
    radius: 2.1,
    mass: 11,
    height: 6,
    projectile: 'rock',
    color: 0x8a7a5a,
    intro: 'NADIE PISA MI PASTO.',
    words: ['¡GRRR!', '¡CRACK!'],
    phases: [
      { threshold: 1, attacks: ['slam', 'aimed', 'rings'], speed: 1, cooldown: 2.4, summon: 'slime' },
      { threshold: 0.6, attacks: ['slam', 'summon', 'aimed', 'charge'], speed: 1.15, cooldown: 2, summon: 'slime' },
      { threshold: 0.28, attacks: ['rings', 'burst', 'summon', 'slam'], speed: 1.3, cooldown: 1.6, summon: 'goblin' }
    ]
  },
  thunderTitan: {
    name: 'EL TITÁN DEL TRUENO',
    title: 'Corre pruebas con rayos',
    model: 'thunderTitan',
    health: 880,
    speed: 2.6,
    damage: 24,
    radius: 2.2,
    mass: 12,
    height: 7,
    projectile: 'bolt',
    color: 0x9ad8ff,
    intro: '¡SUS PRUEBAS FALLARON! ¡RAYOS PARA TODOS!',
    words: ['¡KRAKOOM!', '¡BZZT!'],
    phases: [
      { threshold: 1, attacks: ['strikes', 'slam', 'aimed'], speed: 1, cooldown: 2.2, summon: 'imp' },
      { threshold: 0.6, attacks: ['strikes', 'rings', 'summon', 'charge'], speed: 1.15, cooldown: 1.9, summon: 'imp' },
      { threshold: 0.3, attacks: ['strikes', 'burst', 'rings', 'slam'], speed: 1.3, cooldown: 1.45, summon: 'stormcaller' }
    ]
  },
  infiniteLoop: {
    name: 'EL BUCLE INFINITO',
    title: 'while (true) sin break',
    model: 'infiniteLoop',
    health: 920,
    speed: 3,
    damage: 20,
    radius: 2.2,
    mass: 12,
    height: 5,
    flying: true,
    hover: 3.2,
    projectile: 'orb',
    color: 0xff5cf2,
    intro: 'OTRA VEZ. Y OTRA VEZ. Y OTRA VEZ.',
    words: ['¡LOOP!', '¡OTRA VEZ!'],
    phases: [
      { threshold: 1, attacks: ['burst', 'aimed', 'teleport'], speed: 1, cooldown: 2.1, summon: 'duck' },
      { threshold: 0.6, attacks: ['burst', 'summon', 'teleport', 'rings'], speed: 1.15, cooldown: 1.8, summon: 'duck' },
      { threshold: 0.3, attacks: ['burst', 'aimed', 'rain404', 'teleport'], speed: 1.3, cooldown: 1.4, summon: 'glitch' }
    ]
  },
  lordDeploy: {
    name: 'ROBERTO, EL JEFE',
    title: 'Gruñón, jefe de todos y responsable de la falla',
    model: 'lordDeploy',
    health: 1450,
    speed: 3.3,
    damage: 24,
    radius: 1.6,
    mass: 10,
    height: 4.6,
    projectile: 'orb',
    color: 0x7dff7a,
    intro: '¡¿QUIÉN LES DIJO QUE DEJARAN DE TRABAJAR?!',
    words: ['¡A TRABAJAR!', '¡ESTÁS REPORTADO!', '¡SIN BONO!', '¡EN MI LOCAL SÍ JALABA!'],
    lines: { summon: '¡JUNTA URGENTE!', rings: '¡REGAÑO SÓNICO!', rain404: '¡TICKETS PARA TODOS!', strikes: '¡HORAS EXTRA!' },
    phases: [
      { threshold: 1, attacks: ['slam', 'charge', 'aimed'], speed: 1, cooldown: 2, summon: 'intern' },
      { threshold: 0.66, attacks: ['summon', 'strikes', 'burst', 'charge'], speed: 1.15, cooldown: 1.75, summon: 'popup' },
      { threshold: 0.33, attacks: ['rings', 'rain404', 'burst', 'strikes', 'charge'], speed: 1.35, cooldown: 1.3, summon: 'glitch' }
    ]
  }
};
