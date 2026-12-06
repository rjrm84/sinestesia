// Lecturas curadas: qué PASA en cada obra (no solo sus colores). Cada escena es una zona del cuadro
// (bbox normalizado), con su emoción, sus acordes y los eventos sonoros de la acción (fx), según el
// dictamen de física acústica: amenaza que se acerca = riser + silencio + impacto (Neuhoff 1998,
// Huron/ITPRA); grito = cluster rugoso 30–150 Hz + Shepard descendente (Arnal 2015); tristeza =
// pedal grave, 2ª menor descendente, sin crescendo; calma = consonancia y oleaje lento de ruido rosa.
//
// fx: { kind, at (0..1 dentro de la escena), dur (s), ...parámetros }
//   riser | impact | shepard{dir:-1|1} | cluster | grains | drone | tick{bpm} | wind | doppler | bell{midi} | drops | beats{midi}

const sc = (name, description, bbox, emotion, chords, intensity, extra = {}) => ({
  name, description, bbox: { x: bbox[0], y: bbox[1], w: bbox[2], h: bbox[3] },
  emotion, mood: emotion, chords, beats: extra.beats || 16, intensity, brightness: extra.brightness ?? 0.4, fx: extra.fx || [],
});

export const READINGS = {
  'la-gran-ola-de-kanagawa': {
    title: 'La ola que va a caer', key: 'Re menor', mode: 'minor', tempo: 64, movement: 'ukiyoe', instrument: 'pad',
    reading: 'No es un paisaje: es un instante antes del desastre. Una ola gigante se alza con garras de espuma sobre tres barcas cuyos remeros se agachan sin poder huir. Al fondo, diminuto, el Fuji mira inmóvil. La música se acerca como la ola, contiene la respiración… y rompe.',
    scenes: [
      sc('El horizonte', 'Calma engañosa: el Fuji, pequeño y lejano, bajo un cielo pálido.', [0.55, 0.5, 0.3, 0.35], 'calma', ['Dsus2', 'Asus4'], 0.18, { beats: 8, brightness: 0.7, fx: [{ kind: 'drone', at: 0, dur: 9 }] }),
      sc('Las barcas', 'Tres barcas, remeros agachados: no pueden escapar.', [0.05, 0.55, 0.65, 0.35], 'miedo', ['Dm', 'Eb', 'Dm', 'C#dim'], 0.55, { fx: [{ kind: 'tick', at: 0, dur: 14, bpm: 128 }] }),
      sc('La ola se alza', 'La pared de agua crece sobre ellos y tapa el cielo.', [0.0, 0.05, 0.62, 0.75], 'miedo', ['Dm', 'Bbaug', 'Eb', 'A7'], 0.8, { fx: [{ kind: 'riser', at: 0.1, dur: 7 }, { kind: 'cluster', at: 0.55, dur: 4 }] }),
      sc('Las garras de espuma', 'La cresta se rompe en dedos de espuma que van a caer.', [0.28, 0.05, 0.38, 0.35], 'miedo', ['Eb', 'Dm'], 1, { beats: 8, fx: [{ kind: 'impact', at: 0.08 }, { kind: 'grains', at: 0.1, dur: 6 }] }),
      sc('El Fuji, inmóvil', 'Y la montaña sagrada, tan pequeña, sigue ahí.', [0.6, 0.58, 0.18, 0.2], 'incertidumbre', ['Dsus4', 'D5'], 0.3, { beats: 8, brightness: 0.6, fx: [{ kind: 'bell', at: 0.2, midi: 74 }] }),
    ],
  },
  'melencolia-i': {
    title: 'El genio que ya no encuentra sentido', key: 'Re menor', mode: 'minor', tempo: 50, movement: 'renacimiento', instrument: 'pad',
    reading: 'Un ángel alado, rodeado de instrumentos de medida, sostiene la cabeza en la mano y no hace nada. El reloj de arena corre, la campana espera, la escalera no lleva a ninguna parte y un cometa cae sobre el mar. Es la tristeza del que sabe demasiado. La música no crece: se queda quieta, como ella.',
    scenes: [
      sc('El cometa', 'Un cometa cae sobre el mar: un presagio bajo el arco iris.', [0.0, 0.0, 0.45, 0.28], 'misterio', ['Dm', 'Bb'], 0.3, { fx: [{ kind: 'shepard', dir: -1, at: 0.1, dur: 6 }, { kind: 'drone', at: 0, dur: 14 }] }),
      sc('La escalera', 'Una escalera apoyada en un muro que no lleva a ninguna parte.', [0.32, 0.0, 0.22, 0.5], 'incertidumbre', ['Gm', 'Asus4'], 0.4),
      sc('El poliedro', 'Un sólido imposible, enorme, que nadie sabe medir.', [0.03, 0.33, 0.38, 0.33], 'incertidumbre', ['Bbmaj7', 'Asus4', 'A'], 0.45),
      sc('El reloj de arena', 'La arena cae, la campana espera, el cuadrado mágico calla.', [0.6, 0.0, 0.36, 0.3], 'tristeza', ['Dm', 'C', 'Bb', 'A'], 0.55, { fx: [{ kind: 'grains', at: 0, dur: 12 }, { kind: 'tick', at: 0, dur: 12, bpm: 48 }, { kind: 'bell', at: 0.6, midi: 62 }] }),
      sc('El perro dormido', 'Un perro famélico duerme enroscado: ni él quiere despertar.', [0.0, 0.62, 0.32, 0.22], 'tristeza', ['Gm', 'Dm'], 0.35),
      sc('El ángel', 'La cabeza en la mano, la mirada perdida: el genio que ya no encuentra sentido.', [0.38, 0.28, 0.6, 0.62], 'tristeza', ['Dm', 'Gm', 'Eb', 'Dm'], 0.75, { beats: 24, fx: [{ kind: 'drone', at: 0, dur: 20 }] }),
    ],
  },
  'el-grito': {
    title: 'Un grito que atraviesa la naturaleza', key: 'Mi bemol menor', mode: 'minor', tempo: 80, movement: 'expresionismo', instrument: 'pad',
    reading: 'Sobre un puente, una figura se tapa los oídos con las manos y abre la boca. El cielo se vuelve sangre, el fiordo se retuerce y la baranda corre en diagonal sin salida. Detrás, dos paseantes siguen como si nada. Munch escribió que sintió «un grito infinito que atravesaba la naturaleza».',
    scenes: [
      sc('Los paseantes', 'Dos figuras siguen caminando, indiferentes.', [0.0, 0.28, 0.18, 0.28], 'misterio', ['Ebm', 'Bb'], 0.3, { fx: [{ kind: 'tick', at: 0, dur: 12, bpm: 70 }] }),
      sc('El cielo de sangre', 'El cielo se tiñe de rojo y ondula.', [0.0, 0.0, 1.0, 0.33], 'miedo', ['Ebm', 'E', 'Ebm', 'Adim'], 0.6, { fx: [{ kind: 'shepard', dir: -1, at: 0, dur: 12 }] }),
      sc('El fiordo', 'El agua se arremolina en curvas que no paran.', [0.15, 0.25, 0.85, 0.3], 'incertidumbre', ['Ebm', 'Bbaug', 'Adim'], 0.65),
      sc('La baranda', 'La baranda corre en diagonal: no hay salida.', [0.05, 0.42, 0.95, 0.55], 'miedo', ['Adim', 'E', 'Bb7'], 0.8, { fx: [{ kind: 'riser', at: 0.3, dur: 5 }] }),
      sc('El rostro', 'Las manos en la cara, la boca abierta: el grito.', [0.38, 0.48, 0.3, 0.34], 'miedo', ['E', 'Ebm', 'Adim', 'Ebm'], 1, { fx: [{ kind: 'cluster', at: 0, dur: 6 }, { kind: 'shepard', dir: -1, at: 0.1, dur: 7 }, { kind: 'impact', at: 0.02 }] }),
    ],
  },
  'la-noche-estrellada': {
    title: 'El cielo que gira', key: 'Mi bemol mayor', mode: 'major', tempo: 72, movement: 'postimpresionismo', instrument: 'pad',
    reading: 'Desde la ventana del asilo, Van Gogh pintó un cielo vivo: remolinos de viento, once estrellas que laten y una luna naranja. Abajo el pueblo duerme y un ciprés oscuro sube como una llama hacia el cielo.',
    scenes: [
      sc('El pueblo dormido', 'Casas pequeñas, una iglesia, luces encendidas.', [0.25, 0.62, 0.6, 0.33], 'calma', ['Eb', 'Abmaj7'], 0.25, { brightness: 0.3 }),
      sc('Los remolinos', 'El viento se enrosca en espirales enormes.', [0.2, 0.18, 0.55, 0.35], 'euforia', ['Ebmaj7', 'Fm7', 'Gm7', 'Abmaj7'], 0.75, { fx: [{ kind: 'wind', at: 0, dur: 10 }] }),
      sc('Las estrellas', 'Estrellas con halos que laten como corazones.', [0.0, 0.0, 1.0, 0.45], 'misterio', ['Abmaj7', 'Eb'], 0.6, { brightness: 0.8, fx: [{ kind: 'drops', at: 0, dur: 10 }] }),
      sc('La luna', 'Una luna naranja, casi un sol.', [0.72, 0.0, 0.28, 0.25], 'amor', ['Eb', 'Cm7', 'Abmaj7', 'Bb7'], 0.9, { brightness: 0.9, fx: [{ kind: 'bell', at: 0.1, midi: 79 }] }),
      sc('El ciprés', 'Un ciprés negro sube como una llama hacia el cielo.', [0.0, 0.05, 0.3, 0.9], 'nostalgia', ['Cm', 'Ab', 'Eb'], 0.5, { fx: [{ kind: 'drone', at: 0, dur: 12 }] }),
    ],
  },
  'el-caminante-sobre-el-mar-de-nubes': {
    title: 'Frente a lo sublime', key: 'Do menor', mode: 'minor', tempo: 58, movement: 'romanticismo', instrument: 'pad',
    reading: 'Un hombre de espaldas, de pie sobre una roca, contempla un mar de niebla del que asoman montañas. No vemos su cara: miramos con él. Es lo sublime romántico, la pequeñez y la grandeza a la vez.',
    scenes: [
      sc('La niebla', 'Un mar de nubes cubre los valles.', [0.0, 0.35, 1.0, 0.4], 'calma', ['Cm', 'Ab'], 0.3, { fx: [{ kind: 'wind', at: 0, dur: 14 }] }),
      sc('Las montañas', 'Picos que asoman entre la bruma, lejanos.', [0.0, 0.2, 1.0, 0.35], 'misterio', ['Ab', 'Fm', 'Cm'], 0.5),
      sc('La roca', 'Roca oscura bajo los pies: el borde del abismo.', [0.15, 0.6, 0.7, 0.4], 'incertidumbre', ['Fm', 'G7'], 0.55),
      sc('El caminante', 'De espaldas, el bastón en la mano, mira lo infinito.', [0.3, 0.15, 0.4, 0.6], 'euforia', ['Ab', 'Eb', 'Bb', 'C'], 0.95, { beats: 24, fx: [{ kind: 'wind', at: 0, dur: 16 }] }),
    ],
  },
  'impresion-sol-naciente': {
    title: 'El sol que aparece en la bruma', key: 'Re bemol mayor', mode: 'major', tempo: 60, movement: 'impresionismo', instrument: 'pad',
    reading: 'El puerto de Le Havre al amanecer, disuelto en niebla. Una barca pequeña cruza el agua y un sol naranja, apenas un punto, enciende el reflejo. El cuadro que dio nombre al impresionismo.',
    scenes: [
      sc('La bruma', 'Grúas y mástiles se disuelven en azul.', [0.0, 0.0, 1.0, 0.55], 'misterio', ['Dbmaj7', 'Ebm9'], 0.3, { fx: [{ kind: 'drone', at: 0, dur: 12 }] }),
      sc('Las barcas', 'Siluetas oscuras que reman despacio.', [0.15, 0.55, 0.5, 0.35], 'calma', ['Gbmaj7', 'Db'], 0.45, { fx: [{ kind: 'drops', at: 0, dur: 10 }] }),
      sc('El sol', 'Un disco naranja aparece y enciende el agua.', [0.35, 0.2, 0.3, 0.35], 'alegria', ['Dbadd9', 'Ab', 'Gbmaj7', 'Db'], 0.85, { brightness: 0.9, fx: [{ kind: 'bell', at: 0.15, midi: 80 }] }),
      sc('El reflejo', 'Pinceladas de luz sobre el agua que tiembla.', [0.35, 0.45, 0.35, 0.4], 'calma', ['Dbmaj7', 'Gbmaj7'], 0.5, { brightness: 0.7 }),
    ],
  },
  nenufares: {
    title: 'El estanque', key: 'Fa mayor', mode: 'major', tempo: 56, movement: 'impresionismo', instrument: 'pad',
    reading: 'Sin horizonte ni cielo: solo agua, hojas flotantes y el reflejo de las nubes. Monet pintó el tiempo detenido de su jardín de Giverny.',
    scenes: [
      sc('El agua', 'El cielo reflejado en el estanque.', [0.0, 0.0, 1.0, 0.5], 'calma', ['Fmaj7', 'Gadd9'], 0.3, { fx: [{ kind: 'drops', at: 0, dur: 12 }] }),
      sc('Los nenúfares', 'Islas verdes que flotan sin prisa.', [0.0, 0.4, 1.0, 0.5], 'calma', ['Fmaj7', 'Dm9', 'Bbmaj7'], 0.5),
      sc('Las flores', 'Puntos rosados y blancos que se abren.', [0.25, 0.35, 0.5, 0.35], 'amor', ['Fadd9', 'Am7', 'Bbmaj7', 'C'], 0.8, { brightness: 0.8 }),
    ],
  },
  'el-nacimiento-de-venus': {
    title: 'La diosa llega a la orilla', key: 'Sol mayor', mode: 'major', tempo: 66, movement: 'renacimiento', instrument: 'pad',
    reading: 'Venus nace del mar sobre una concha. A la izquierda los vientos soplan y la empujan entre rosas; a la derecha una ninfa corre a cubrirla con un manto. Es la belleza que llega al mundo.',
    scenes: [
      sc('Los vientos', 'Céfiro y Aura soplan, entre rosas que caen.', [0.0, 0.05, 0.38, 0.65], 'alegria', ['G', 'C', 'D'], 0.55, { fx: [{ kind: 'wind', at: 0, dur: 10 }] }),
      sc('El mar', 'Olas pequeñas, peinadas como un dibujo.', [0.0, 0.6, 1.0, 0.4], 'calma', ['G', 'Em'], 0.35, { fx: [{ kind: 'drops', at: 0, dur: 8 }] }),
      sc('La ninfa', 'Corre a cubrirla con un manto floreado.', [0.62, 0.1, 0.38, 0.75], 'amor', ['C', 'Am', 'D7'], 0.6),
      sc('Venus', 'De pie sobre la concha, el pelo al viento: la belleza nace.', [0.33, 0.05, 0.34, 0.85], 'amor', ['Gmaj7', 'Em7', 'Am7', 'D7'], 0.95, { brightness: 0.8, fx: [{ kind: 'beats', at: 0, dur: 8, midi: 67 }] }),
    ],
  },
  'la-joven-de-la-perla': {
    title: 'Una mirada que se vuelve', key: 'Si bemol mayor', mode: 'major', tempo: 62, movement: 'barroco', instrument: 'pad',
    reading: 'Sobre un fondo negro, una muchacha gira la cabeza y nos mira, los labios entreabiertos, una perla brillando bajo la oreja. No sabemos quién es: solo ese instante íntimo.',
    scenes: [
      sc('La oscuridad', 'Un fondo negro, sin lugar ni tiempo.', [0.0, 0.0, 0.4, 1.0], 'misterio', ['Gm', 'Eb'], 0.2, { fx: [{ kind: 'drone', at: 0, dur: 10 }] }),
      sc('El turbante', 'Azul ultramar y amarillo, la tela cae.', [0.2, 0.0, 0.6, 0.35], 'calma', ['Bb', 'F'], 0.45),
      sc('La perla', 'Una gota de luz bajo la oreja.', [0.4, 0.5, 0.2, 0.2], 'misterio', ['Ebmaj7', 'Dm7'], 0.6, { brightness: 0.9, fx: [{ kind: 'bell', at: 0.1, midi: 82 }] }),
      sc('La mirada', 'Gira la cabeza, los labios entreabiertos: nos mira.', [0.3, 0.15, 0.55, 0.55], 'amor', ['Bb', 'Gm7', 'Cm7', 'F7'], 0.9),
    ],
  },
  'el-jardin-de-las-delicias': {
    title: 'Paraíso, placer e infierno', key: 'Re menor', mode: 'minor', tempo: 70, movement: 'gotico', instrument: 'pad',
    reading: 'Tres tablas, una historia: a la izquierda el paraíso con Adán y Eva; en el centro, cientos de cuerpos entregados al placer entre frutas gigantes; a la derecha, el infierno de la música, donde arpas y laúdes son instrumentos de tortura.',
    scenes: [
      sc('El paraíso', 'Dios presenta a Eva a Adán; una fuente rosa en el centro.', [0.0, 0.0, 0.25, 1.0], 'calma', ['D5', 'A5', 'G5'], 0.3, { brightness: 0.7, fx: [{ kind: 'drone', at: 0, dur: 12 }] }),
      sc('El jardín', 'Cuerpos, frutas gigantes, pájaros, una ronda de jinetes.', [0.25, 0.05, 0.5, 0.9], 'euforia', ['D5', 'C5', 'D5', 'A5'], 0.65, { fx: [{ kind: 'tick', at: 0, dur: 12, bpm: 140 }] }),
      sc('El hombre árbol', 'Un cuerpo hueco con cara humana mira hacia atrás.', [0.78, 0.2, 0.18, 0.4], 'misterio', ['Dm', 'Eb'], 0.75),
      sc('El infierno musical', 'Arpas y laúdes torturan a los condenados entre llamas.', [0.75, 0.0, 0.25, 1.0], 'miedo', ['Dm', 'Eb', 'Adim', 'Dm'], 1, { fx: [{ kind: 'cluster', at: 0, dur: 6 }, { kind: 'impact', at: 0.05 }, { kind: 'grains', at: 0.1, dur: 8 }] }),
    ],
  },
  'lluvia-vapor-y-velocidad': {
    title: 'El tren que llega en la tormenta', key: 'Sol menor', mode: 'minor', tempo: 96, movement: 'romanticismo', instrument: 'pad',
    reading: 'Una locomotora negra cruza un puente bajo la lluvia, en medio de una niebla dorada. Delante, casi invisible, corre una liebre. Turner pintó la velocidad cuando era nueva y daba miedo.',
    scenes: [
      sc('La lluvia', 'Bruma dorada y lluvia que lo disuelve todo.', [0.0, 0.0, 1.0, 0.5], 'misterio', ['Gm', 'Eb'], 0.35, { fx: [{ kind: 'grains', at: 0, dur: 10 }, { kind: 'wind', at: 0, dur: 10 }] }),
      sc('El puente', 'El viaducto cruza el río en diagonal.', [0.4, 0.4, 0.6, 0.35], 'incertidumbre', ['Cm', 'D7'], 0.5),
      sc('La locomotora', 'Una máquina negra se acerca a toda velocidad.', [0.55, 0.45, 0.35, 0.3], 'euforia', ['Gm', 'Eb', 'F', 'D'], 1, { fx: [{ kind: 'doppler', at: 0, dur: 8 }, { kind: 'tick', at: 0, dur: 10, bpm: 192 }] }),
      sc('La liebre', 'Una liebre corre delante, más rápida que el tren.', [0.7, 0.62, 0.15, 0.12], 'alegria', ['Bb', 'F'], 0.6),
    ],
  },
  'cazadores-en-la-nieve': {
    title: 'Volver a casa sin presa', key: 'La menor', mode: 'minor', tempo: 60, movement: 'renacimiento', instrument: 'pad',
    reading: 'Tres cazadores vuelven al pueblo con sus perros cansados y un solo zorro. Abajo, en los estanques helados, la gente patina y juega. El invierno lo cubre todo de silencio.',
    scenes: [
      sc('Los cazadores', 'Cansados, cabizbajos, con un solo zorro.', [0.0, 0.25, 0.45, 0.5], 'tristeza', ['Am', 'Em', 'F', 'E'], 0.55, { fx: [{ kind: 'tick', at: 0, dur: 14, bpm: 54 }] }),
      sc('Los perros', 'Perros flacos que siguen el paso.', [0.1, 0.55, 0.35, 0.35], 'nostalgia', ['Dm', 'Am'], 0.45),
      sc('El fuego', 'Una hoguera frente a la posada.', [0.0, 0.2, 0.25, 0.3], 'calma', ['C', 'G'], 0.4),
      sc('Los patinadores', 'Allá abajo, en el hielo, la gente juega.', [0.45, 0.5, 0.55, 0.35], 'alegria', ['C', 'F', 'G', 'C'], 0.8, { brightness: 0.8 }),
      sc('Las montañas', 'Picos helados, un pájaro que vuela.', [0.5, 0.05, 0.5, 0.45], 'nostalgia', ['Am', 'Fmaj7', 'Esus4', 'E'], 0.6),
    ],
  },
  'el-beso': {
    title: 'Dos que se vuelven uno', key: 'Mi bemol mayor', mode: 'major', tempo: 66, movement: 'modernismo', instrument: 'pad',
    reading: 'Dos amantes envueltos en un manto de oro, al borde de un prado de flores. Él la besa; ella cierra los ojos. Los rectángulos de él y los círculos de ella se funden en una sola forma.',
    scenes: [
      sc('El prado', 'Flores al borde de un abismo dorado.', [0.1, 0.65, 0.6, 0.35], 'calma', ['Ebmaj7', 'Abmaj7'], 0.35, { fx: [{ kind: 'drops', at: 0, dur: 8 }] }),
      sc('El manto', 'Oro, rectángulos negros y círculos de colores.', [0.15, 0.1, 0.7, 0.75], 'euforia', ['Ebmaj7', 'Cm9', 'Fm7', 'Bb9'], 0.65),
      sc('Ella', 'Los ojos cerrados, la mejilla vuelta hacia él.', [0.3, 0.3, 0.35, 0.3], 'amor', ['Abmaj7', 'Gm7'], 0.75),
      sc('El beso', 'Dos cuerpos, una sola forma de oro.', [0.25, 0.05, 0.5, 0.5], 'amor', ['Eb', 'Cm7', 'Abmaj7', 'Bb7'], 1, { brightness: 0.9, fx: [{ kind: 'beats', at: 0, dur: 10, midi: 70 }] }),
    ],
  },
  'composicion-vii': {
    title: 'Una sinfonía de formas', key: 'Do mayor', mode: 'major', tempo: 92, movement: 'abstracto', instrument: 'pad',
    reading: 'Kandinsky creía que pintar era componer música. Composición VII es un torbellino sin objetos: manchas, líneas y colores que chocan como instrumentos en una orquesta. Amarillo trompeta, azul violonchelo.',
    scenes: [
      sc('El centro', 'Un remolino de negro y violeta: el ojo de la tormenta.', [0.3, 0.25, 0.4, 0.45], 'incertidumbre', ['Cmaj7', 'F#m7b5'], 0.7, { fx: [{ kind: 'cluster', at: 0.2, dur: 3 }] }),
      sc('Los amarillos', 'Manchas amarillas que suenan como trompetas.', [0.0, 0.0, 0.5, 0.5], 'euforia', ['C', 'D', 'E'], 0.8, { brightness: 0.8 }),
      sc('Los azules', 'Azules hondos, graves como un violonchelo.', [0.55, 0.5, 0.45, 0.5], 'misterio', ['Am9', 'Fmaj7'], 0.55, { fx: [{ kind: 'drone', at: 0, dur: 10 }] }),
      sc('Las líneas', 'Líneas negras que cortan todo como golpes.', [0.4, 0.0, 0.6, 1.0], 'ira', ['Bbsus4', 'Ebmaj7', 'F#m7b5'], 1, { fx: [{ kind: 'impact', at: 0.1 }, { kind: 'tick', at: 0, dur: 8, bpm: 168 }] }),
    ],
  },
  'saturno-devorando-a-su-hijo': {
    title: 'El tiempo que devora', key: 'Do menor', mode: 'minor', tempo: 54, movement: 'romanticismo', instrument: 'pad',
    reading: 'Goya lo pintó en la pared de su casa, ya sordo y viejo. Saturno, el dios del tiempo, temeroso de que sus hijos lo destronen, los devora. Los ojos desorbitados, la boca abierta, el cuerpo sin cabeza entre sus manos: el horror en la oscuridad total.',
    scenes: [
      sc('La oscuridad', 'Negro absoluto: no hay lugar, solo el vacío.', [0.0, 0.0, 1.0, 0.3], 'misterio', ['Cm', 'Db'], 0.25, { fx: [{ kind: 'drone', at: 0, dur: 12 }] }),
      sc('Las manos', 'Dedos que aprietan un cuerpo pequeño.', [0.15, 0.35, 0.7, 0.4], 'miedo', ['Cm', 'Db', 'Bdim', 'Cm'], 0.7, { fx: [{ kind: 'riser', at: 0.2, dur: 5 }] }),
      sc('Los ojos', 'Ojos desorbitados de locura y miedo.', [0.25, 0.05, 0.5, 0.25], 'miedo', ['Db', 'Cm', 'F#dim'], 1, { fx: [{ kind: 'impact', at: 0.02 }, { kind: 'cluster', at: 0.05, dur: 5 }, { kind: 'shepard', dir: -1, at: 0.1, dur: 6 }] }),
      sc('El cuerpo', 'Lo que queda del hijo, rojo en la penumbra.', [0.3, 0.4, 0.4, 0.45], 'tristeza', ['Fm', 'Cm', 'G7', 'Cm'], 0.6, { fx: [{ kind: 'tick', at: 0, dur: 12, bpm: 40 }] }),
    ],
  },
  'el-3-de-mayo-de-1808': {
    title: 'Los fusilamientos', key: 'Fa menor', mode: 'minor', tempo: 60, movement: 'romanticismo', instrument: 'pad',
    reading: 'De noche, en Madrid, un pelotón sin rostro apunta a un grupo de civiles. Un hombre de camisa blanca abre los brazos frente a los fusiles. A su lado, los muertos; detrás, los que esperan su turno tapándose la cara.',
    scenes: [
      sc('La ciudad', 'Al fondo, una iglesia y la noche sobre Madrid.', [0.25, 0.0, 0.5, 0.3], 'misterio', ['Fm', 'Db'], 0.25, { fx: [{ kind: 'bell', at: 0.2, midi: 53 }] }),
      sc('Los que esperan', 'Una fila que avanza tapándose la cara.', [0.15, 0.25, 0.3, 0.45], 'miedo', ['Fm', 'Gb', 'Fm'], 0.55, { fx: [{ kind: 'tick', at: 0, dur: 12, bpm: 56 }] }),
      sc('El pelotón', 'Soldados sin rostro, en fila, los fusiles alineados.', [0.55, 0.25, 0.45, 0.6], 'ira', ['Fm', 'Ddim', 'C7'], 0.8, { fx: [{ kind: 'riser', at: 0.2, dur: 6 }] }),
      sc('El hombre de blanco', 'Brazos abiertos frente a los fusiles: la luz cae sobre él.', [0.22, 0.25, 0.25, 0.5], 'miedo', ['Gb', 'Fm', 'C7', 'Fm'], 1, { brightness: 0.8, fx: [{ kind: 'impact', at: 0.35 }, { kind: 'cluster', at: 0.4, dur: 4 }] }),
      sc('Los caídos', 'En el suelo, los que ya no están.', [0.15, 0.65, 0.35, 0.35], 'tristeza', ['Fm', 'Db', 'Bbm', 'Fm'], 0.5),
    ],
  },
  'la-balsa-de-la-medusa': {
    title: 'Náufragos que ven un barco', key: 'Re menor', mode: 'minor', tempo: 62, movement: 'romanticismo', instrument: 'pad',
    reading: 'Tras el naufragio de la fragata Medusa, ciento cincuenta personas quedaron a la deriva en una balsa; sobrevivieron quince. Géricault pinta el instante en que ven un barco en el horizonte: abajo, la muerte; arriba, un hombre agita un trapo. Desesperación que se vuelve esperanza.',
    scenes: [
      sc('Los muertos', 'Cuerpos al borde de la balsa, un padre con su hijo muerto.', [0.0, 0.55, 0.5, 0.45], 'tristeza', ['Dm', 'Bb', 'Gm', 'A'], 0.45, { fx: [{ kind: 'drone', at: 0, dur: 12 }] }),
      sc('El mar', 'Olas oscuras y un cielo de tormenta.', [0.0, 0.0, 0.6, 0.6], 'miedo', ['Dm', 'Eb', 'Dm'], 0.55, { fx: [{ kind: 'wind', at: 0, dur: 12 }] }),
      sc('La pirámide', 'Los cuerpos se levantan unos sobre otros hacia la cima.', [0.4, 0.15, 0.45, 0.7], 'incertidumbre', ['Gm', 'A7', 'Dm', 'Bbaug'], 0.75, { fx: [{ kind: 'riser', at: 0.3, dur: 6 }] }),
      sc('El barco', 'Un punto diminuto en el horizonte.', [0.75, 0.35, 0.15, 0.12], 'euforia', ['F', 'C', 'Bb', 'D'], 0.95, { brightness: 0.7, fx: [{ kind: 'bell', at: 0.1, midi: 74 }] }),
      sc('El trapo', 'Un hombre agita un trapo: ¡que nos vean!', [0.72, 0.1, 0.2, 0.35], 'euforia', ['Bb', 'F', 'C', 'D'], 1),
    ],
  },
  'la-libertad-guiando-al-pueblo': {
    title: 'La revolución avanza', key: 'Do mayor', mode: 'major', tempo: 112, movement: 'romanticismo', instrument: 'pad',
    reading: 'Sobre una barricada de muertos, una mujer con gorro frigio levanta la bandera tricolor y el fusil, y avanza. La siguen un burgués de sombrero, un obrero, un niño con pistolas. París arde al fondo.',
    scenes: [
      sc('Los caídos', 'Cuerpos en la barricada, entre adoquines.', [0.0, 0.7, 1.0, 0.3], 'tristeza', ['Am', 'F', 'E'], 0.4, { fx: [{ kind: 'drone', at: 0, dur: 10 }] }),
      sc('El humo', 'París entre el humo, las torres de Notre Dame.', [0.55, 0.0, 0.45, 0.45], 'incertidumbre', ['Dm', 'E7'], 0.5, { fx: [{ kind: 'wind', at: 0, dur: 10 }] }),
      sc('El pueblo', 'Un burgués, un obrero, un niño con dos pistolas.', [0.0, 0.25, 0.4, 0.6], 'ira', ['Am', 'F', 'G', 'C'], 0.75, { fx: [{ kind: 'tick', at: 0, dur: 12, bpm: 112 }] }),
      sc('La Libertad', 'La bandera en alto: avanza y no mira atrás.', [0.33, 0.0, 0.35, 0.75], 'euforia', ['C', 'G', 'Am', 'F', 'C'], 1, { brightness: 0.8, fx: [{ kind: 'impact', at: 0.02 }, { kind: 'riser', at: 0.5, dur: 4 }] }),
    ],
  },
  'la-isla-de-los-muertos': {
    title: 'La última travesía', key: 'Si bemol menor', mode: 'minor', tempo: 48, movement: 'romanticismo', instrument: 'pad',
    reading: 'Un remero lleva una barca por aguas inmóviles hacia una isla de rocas y cipreses. De pie, una figura envuelta en blanco acompaña un ataúd. Nadie habla. Es el viaje sin regreso.',
    scenes: [
      sc('El agua', 'Agua negra e inmóvil, sin una ola.', [0.0, 0.65, 1.0, 0.35], 'calma', ['Bbm', 'Gb'], 0.2, { fx: [{ kind: 'drone', at: 0, dur: 14 }] }),
      sc('La barca', 'Un remero, una figura de blanco y un ataúd.', [0.25, 0.55, 0.3, 0.3], 'tristeza', ['Bbm', 'Ebm', 'F', 'Bbm'], 0.55, { fx: [{ kind: 'tick', at: 0, dur: 14, bpm: 30 }] }),
      sc('Las rocas', 'Paredes de roca con puertas excavadas: tumbas.', [0.2, 0.15, 0.7, 0.5], 'misterio', ['Gb', 'Bbm', 'Cdim'], 0.7),
      sc('Los cipreses', 'Cipreses negros en el centro, altos y quietos.', [0.45, 0.05, 0.2, 0.55], 'misterio', ['Ebm', 'Bbm', 'F7', 'Bbm'], 0.9, { fx: [{ kind: 'bell', at: 0.15, midi: 58 }, { kind: 'wind', at: 0, dur: 10 }] }),
    ],
  },
  ofelia: {
    title: 'Ofelia canta en el río', key: 'Mi mayor', mode: 'major', tempo: 56, movement: 'romanticismo', instrument: 'pad',
    reading: 'Ofelia, enloquecida por el dolor, flota en el río cantando, rodeada de flores, antes de hundirse. Millais pintó cada hoja con detalle de botánico: la naturaleza sigue, bella e indiferente.',
    scenes: [
      sc('La orilla', 'Sauces, ortigas y flores, pintados hoja por hoja.', [0.0, 0.0, 1.0, 0.45], 'calma', ['E', 'Amaj7'], 0.35, { fx: [{ kind: 'drops', at: 0, dur: 12 }] }),
      sc('Las flores', 'Amapolas, violetas y margaritas que flotan con ella.', [0.3, 0.5, 0.5, 0.3], 'nostalgia', ['C#m7', 'Amaj7', 'B'], 0.5),
      sc('Las manos', 'Las manos abiertas en el agua, sin resistirse.', [0.35, 0.45, 0.25, 0.25], 'tristeza', ['C#m', 'G#m', 'A', 'E'], 0.7),
      sc('El rostro', 'La boca entreabierta: sigue cantando.', [0.55, 0.42, 0.2, 0.2], 'tristeza', ['E', 'C#m', 'Am', 'E'], 0.9, { brightness: 0.6, fx: [{ kind: 'beats', at: 0, dur: 10, midi: 76 }] }),
    ],
  },
  'campo-de-trigo-con-cuervos': {
    title: 'Un camino que no lleva a ninguna parte', key: 'Do menor', mode: 'minor', tempo: 84, movement: 'postimpresionismo', instrument: 'pad',
    reading: 'Uno de los últimos cuadros de Van Gogh: un campo de trigo agitado por el viento bajo un cielo de tormenta, una bandada de cuervos negros y tres caminos que se pierden. Angustia y fuerza a la vez.',
    scenes: [
      sc('El cielo', 'Un cielo azul oscuro, casi negro, que se viene encima.', [0.0, 0.0, 1.0, 0.45], 'miedo', ['Cm', 'Db', 'Cm'], 0.6, { fx: [{ kind: 'riser', at: 0.2, dur: 6 }, { kind: 'wind', at: 0, dur: 10 }] }),
      sc('El trigo', 'Trigo dorado que se dobla con el viento.', [0.0, 0.4, 1.0, 0.45], 'euforia', ['Ab', 'Eb', 'Bb'], 0.7),
      sc('Los cuervos', 'Una bandada negra que alza el vuelo.', [0.2, 0.15, 0.6, 0.35], 'miedo', ['Db', 'Cm', 'Gdim'], 1, { fx: [{ kind: 'grains', at: 0, dur: 6 }, { kind: 'impact', at: 0.05 }] }),
      sc('Los caminos', 'Tres caminos que se pierden en el campo.', [0.3, 0.65, 0.4, 0.35], 'incertidumbre', ['Fm', 'Gsus4', 'Cm'], 0.5),
    ],
  },
  'un-domingo-en-la-grande-jatte': {
    title: 'Un domingo junto al río', key: 'Sol mayor', mode: 'major', tempo: 76, movement: 'postimpresionismo', instrument: 'pad',
    reading: 'Parisinos de domingo descansan junto al Sena: paraguas, perros, un mono con correa, barcas en el agua. Seurat lo pintó punto a punto durante dos años. Todo está quieto, ordenado, como un reloj tranquilo.',
    scenes: [
      sc('El río', 'Velas y remeros sobre el agua del Sena.', [0.0, 0.1, 0.35, 0.35], 'calma', ['G', 'D'], 0.35, { fx: [{ kind: 'drops', at: 0, dur: 10 }] }),
      sc('La sombra', 'Gente sentada a la sombra de los árboles.', [0.0, 0.45, 0.4, 0.4], 'calma', ['Cmaj7', 'G'], 0.4),
      sc('La pareja', 'Una dama con sombrilla y un mono, un caballero con bastón.', [0.65, 0.15, 0.35, 0.8], 'alegria', ['G', 'Em', 'C', 'D'], 0.65, { fx: [{ kind: 'tick', at: 0, dur: 12, bpm: 76 }] }),
      sc('La niña', 'En el centro, una niña de blanco mira hacia nosotros.', [0.45, 0.35, 0.15, 0.4], 'amor', ['Gmaj7', 'Am7', 'D7', 'G'], 0.85, { brightness: 0.8 }),
    ],
  },
};
