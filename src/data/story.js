/**
 * Diálogos de la campaña. El hablante 'player' se sustituye por el personaje elegido.
 * Si el personaje elegido coincide con un hablante fijo, se usa el siguiente integrante disponible.
 */
export const DIALOGUES = {
  'local-intro': {
    title: 'NIVEL 1: EL DESASTRE EN EL LOCAL',
    lines: [
      { who: 'sabio', text: 'Escuadrón 404 de CT Internacional, tenemos un problema. Alguien hizo deploy un viernes a las seis de la tarde.' },
      { who: 'vaquero', text: 'Con el calor que hace en Hermosillo, hasta los servidores se rinden.' },
      { who: 'tanque', text: '¿Otra vez? Yo, Minivan, nomás vine por los tacos.' },
      { who: 'dorado', text: 'La realidad se está rompiendo. Hay bugs saliendo de las impresoras.' },
      { who: 'player', text: 'Tranquilos. En mi local sí jalaba.' },
      { who: 'sabio', text: 'Soy San Nava, el que ascendió y todo lo sabe, y les digo: esa frase abrió una falla dimensional. Limpien el local y averigüen quién la dijo primero.' }
    ]
  },
  'local-outro': {
    title: 'SERVIDOR REINICIADO',
    lines: [
      { who: 'player', text: 'Listo. ¿Alguien probó apagarlo y prenderlo otra vez?' },
      { who: 'azul2', text: 'Ya revisé los logs: apuntan a un reino lleno de pasto. Los míos ya los borré, por si acaso.' },
      { who: 'rojo', text: '¿Y nadie me va a felicitar a mí?' },
      { who: 'tanque', text: '¿Quién invitó a Topo?' },
      { who: 'vaquero', text: 'Yo no fui. Buen trabajo, Gerry. Buen trabajo, Joseluiki.' },
      { who: 'azul1', text: 'Joseluiki, ¿viste que yo también ayudé?' },
      { who: 'azul2', text: 'Tú no hiciste nada, Fermin. Como siempre.' },
      { who: 'dorado', text: 'Ya, no se peleen por mí.' },
      { who: 'tanque', text: 'Fermin trabajando... eso sí sería una falla dimensional.' },
      { who: 'azul1', text: 'Para qué trabajo si tengo dinero. Los tacos de hoy los pago yo.' },
      { who: 'vaquero', text: 'Mientras no haya serpientes, todo bien.' },
      { who: 'tanque', text: 'Ramiro, todos sabemos que la serpiente es tuya.' },
      { who: 'vaquero', text: '...Sí. Es que no cabe en otra bota.' },
      { who: 'azul2', text: '¿Me la presentas?' }
    ]
  },
  'reino-intro': {
    title: 'NIVEL 2: EL CAOS DE HYRULE',
    lines: [
      { who: 'gorro', text: 'Tata conoce Hyrule. Una vez se perdió tres días buscando una llave pequeña.' },
      { who: 'sabio', text: 'La falla trajo criaturas mágicas y trampas. Cuidado con los picos del suelo.' },
      { who: 'rojo', text: '¡Síganme los buenos! Joseluiki, tú vienes junto a mí.' },
      { who: 'azul1', name: 'FERMIN Y ABRAHAM', text: '¡NOOO! ¡ERA NUESTRO!' },
      { who: 'dorado', text: 'Topo, suéltame. Me estás despeinando.' },
      { who: 'tanque', text: 'Tata, tú pelea. Yo te cuido... desde aquí atrás.' },
      { who: 'gorro', text: 'Como siempre, Minivan. Ya te hice un meme.' },
      { who: 'player', text: 'Vamos. Antes de que el pasto también pida aumento.' }
    ]
  },
  'reino-outro': {
    title: 'BOSQUE A SALVO',
    lines: [
      { who: 'player', text: 'El gólem quedó en modo solo lectura.' },
      { who: 'espia', text: 'Intercepté una llamada. Alguien en la montaña pide más rayos.' },
      { who: 'tanque', text: 'Gerry y yo vamos juntos al frente. Por estrategia.' },
      { who: 'espia', text: 'Sí. Pura estrategia.' },
      { who: 'azul2', text: 'Ajá... estrategia.' },
      { who: 'telefono', text: 'Soy Grabriel. Sí, Grabriel. Con R. Luego les explico.' },
      { who: 'azul2', text: 'Grabriel, despierta. Estás hablando dormido otra vez.' },
      { who: 'telefono', text: 'Zzz... ¿ya nació mi hijo? ¿Ya empezó Bob Esponja?' }
    ]
  },
  'montana-intro': {
    title: 'NIVEL 3: LA MONTAÑA DE LAS TORMENTAS',
    lines: [
      { who: 'sabio', text: 'Los rayos caen donde hay pruebas sin correr. Muévanse cuando vean el círculo rojo.' },
      { who: 'azul1', text: 'Mis propulsores no son a prueba de agua. Nadie toque nada.' },
      { who: 'mini', text: 'Yo paso entre las gotas. Ventajas de medir lo que mido. Lástima que ni así me pelan las morras.' },
      { who: 'dorado', text: 'Ay, Fermin, ¿te conté lo que me pasó con la lluvia?' },
      { who: 'azul1', text: 'Cuéntame todo. De todos modos no iba a hacer nada.' },
      { who: 'espia', text: 'Fermin, yo te enseñé a trabajar. ¿En qué momento se nos olvidó?' },
      { who: 'espia', text: 'Esta montaña parece sacada de El Señor de los Anillos. Faltan las águilas.' },
      { who: 'player', text: 'Arriba, escuadrón. La tormenta no se va a depurar sola.' }
    ]
  },
  'montana-outro': {
    title: 'TORMENTA DESPEJADA',
    lines: [
      { who: 'player', text: 'El titán se quedó sin batería.' },
      { who: 'tanque', text: 'Encontré esto en su bolsillo: un pase a otra dimensión. Caduca hoy.' },
      { who: 'sabio', text: 'La Dimensión del Caos. Allí el tiempo corre en bucles y los patos de hule hablan.' }
    ]
  },
  'caos-intro': {
    title: 'NIVEL 4: LA DIMENSIÓN DEL CAOS',
    lines: [
      { who: 'dorado', text: '¿Por qué el piso está flotando?' },
      { who: 'espia', text: 'Porque alguien dejó un while true sin break.' },
      { who: 'azul2', text: '¿Sin break? Así me gustan.' },
      { who: 'gorro', text: 'Esta dimensión tiene menos sentido que Dragon Ball GT. Y GT no es canon.' },
      { who: 'sabio', text: 'Usen los portales para moverse entre plataformas. Si caen al vacío regresan, pero duele.' },
      { who: 'player', text: 'Patos de hule gigantes. Claro. ¿Por qué no?' }
    ]
  },
  'caos-outro': {
    title: 'BUCLE ROTO',
    lines: [
      { who: 'player', text: 'Bucle roto. Ya podemos salir de aquí.' },
      { who: 'rojo', text: '¿Me esperan?' },
      { who: 'sabio', text: 'No.' },
      { who: 'cerro', name: '???', text: 'Impresionante. Pero mi código sí compila. En mi local.' },
      { who: 'dorado', text: 'Esa voz... es Roberto. Viene del Cerro de la Campana.' },
      { who: 'azul1', text: '¿R-Roberto? Yo estaba trabajando, lo juro. Que no me vea, que no me vea...' },
      { who: 'tanque', text: 'Ya decía yo que nadie lo había extrañado.' }
    ]
  },
  'cerro-intro': {
    title: 'NIVEL 5: CERRO DE LA CAMPANA',
    lines: [
      { who: 'cerro', text: '¡¿Qué hacen aquí y no trabajando?! Sí, soy Roberto. Yo hice el deploy. Y lo volvería a hacer.' },
      { who: 'player', text: '¡Roberto! ¡Subiste a producción sin pruebas!' },
      { who: 'cerro', text: 'Las pruebas son para los que dudan. ¡EN MI LOCAL SÍ JALABA!' },
      { who: 'azul2', text: '¡Roberto! Yo te seguía a todos lados... ¿seguimos siendo amigos? ¿Vamos al gym después?' },
      { who: 'cerro', text: 'Abraham, tú sí eres de los míos. Joseluiki, tú me caes bien. A los demás los reporto.' },
      { who: 'dorado', text: 'Ay, Roberto, gracias. Pero igual te vamos a ganar.' },
      { who: 'cerro', text: 'Y a Topo ni lo reporto. Ni sabía que trabajaba aquí.' },
      { who: 'vaquero', text: 'Roberto, ni en Linux te instalaría. Gerry, Joseluiki: conmigo.' },
      { who: 'espia', text: 'Por fin. Llevo más capítulos que One Piece queriendo pelear contra Roberto.' },
      { who: 'tanque', text: 'Roberto, yo llegué a esta empresa antes que tú.' },
      { who: 'cerro', text: 'Y en todos esos años no has hecho nada, Minivan.' },
      { who: 'azul1', text: '(Fermin se esconde detrás de una antena.)' },
      { who: 'cerro', text: 'San Nava, ¿y tú no vas a hacer nada?' },
      { who: 'sabio', text: 'Yo no me meto en problemas con nadie, Roberto. Pero ya sé cómo termina esto.' },
      { who: 'azul1', text: 'San Nava, jefe, usted no me va a regañar, ¿verdad?' },
      { who: 'sabio', text: 'No, Fermin. Pero cuando acabe esto, ponte a trabajar.' },
      { who: 'sabio', text: 'Es ahora o nunca, escuadrón. Hagan el revert.' }
    ]
  },
  'cerro-outro': {
    title: 'REALIDAD RESTAURADA',
    lines: [
      { who: 'cerro', text: '¡NOOO! ¡Era nuestro release! ¡Todos están reportados!' },
      { who: 'sabio', text: 'Revert completado. La realidad y CT Internacional vuelven a la normalidad.' },
      { who: 'azul2', text: 'Roberto, cuando salgas del castigo te invito al gym. Te presto mi perfume.' },
      { who: 'tanque', text: '¿Ya podemos ir por los tacos?' },
      { who: 'mini', text: '¡No mames, salvamos la realidad! ¿Ahora sí alguien me presenta a una amiga? Y luego unas retas de Smash.' },
      { who: 'telefono', text: 'Ya salvamos la realidad. Ahora sí, a prepararme para ser papá. Después de una siesta.' },
      { who: 'player', text: 'Escuadrón 404: misión... encontrada.' }
    ]
  }
};

export const TUTORIAL_STEPS = [
  { action: 'move', text: 'Muévete con el joystick izquierdo (WASD en teclado).' },
  { action: 'light', text: 'Toca PUM varias veces para hacer un combo (J).' },
  { action: 'heavy', text: 'PAF es el ataque fuerte (K).' },
  { action: 'jump', text: 'SALTO para brincar (Espacio).' },
  { action: 'dodge', text: 'ESQUIVA te hace invulnerable un instante (Shift).' },
  { action: 'block', text: 'Mantén BLOQ para bloquear golpes de frente (L).' },
  { action: 'skill', text: 'Las habilidades gastan energía (U e I).' },
  { action: 'done', text: 'Llena la energía golpeando y usa ESPECIAL (O).' }
];

export const BARKS = {
  levelStart: ['¡A darle!', '¡Escuadrón, formación!', 'Esto no estaba en el sprint.', '¿Quién rompió producción?'],
  lowHealth: ['¡Necesito un taco!', '¡Ayuda, me estoy cayendo como servidor!', '¡Esto duele más que un merge!'],
  bossDown: ['¡Reiniciado!', '¡Ticket cerrado!', '¡Y sin rollback!']
};
