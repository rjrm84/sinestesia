// Movimientos artísticos → lenguaje musical. Un cuadro barroco suena barroco; una canción
// impresionista pinta un cuadro impresionista. Cada movimiento define orquestación por rol,
// vocabulario armónico (mayor/menor), textura, percusión y rasgos de interpretación.
//
// Progresiones como [semitonos desde la tónica, calidad] (ver parseChord en synth.js).

export const MOVEMENTS = {
  medieval: {
    meter: 4, intro: 'chant', rhythms: [[1.5, 0.5, 1, 1], [1, 0.5, 0.5, 2], [0.5, 0.5, 0.5, 0.5, 1, 1], [2, 1, 1]], label: 'Medieval', era: 's. XII–XIV', paint: 'medieval', emoji: '📜',
    roles: { pad: 'voices', lead: 'recorder', lead2: 'viola', bass: 'cello', texInst: 'lute' },
    texture: 'organum', open: true, mode: { major: 'mixolidio', minor: 'dorico' }, tempo: 0.8, perc: 'none',
    parallel: -5, hocket: true, tabor: true,
    progs: { major: [[0, '5'], [10, '5'], [0, '5'], [7, '5']], minor: [[0, '5'], [10, '5'], [3, '5'], [0, '5']] },
    why: 'Hacia 1300 (ars nova): voces en cuartas y quintas paralelas sin terceras, sobre un bordón; modos eclesiásticos, flauta dulce, fídula y laúd, ritmos con puntillo y hoquetus (la melodía saltando de un instrumento a otro). En las danzas alegres entra el tamboril.',
  },
  gotico: {
    meter: 4, intro: 'chant', rhythms: [[2, 2], [1, 1, 2], [1, 1, 1, 1]], label: 'Gótico', era: 's. XII–XV', paint: 'gotico', emoji: '⛪',
    roles: { pad: 'organ', lead: 'voices', lead2: 'choir', bass: 'organ', texInst: 'bells' },
    texture: 'organum', open: true, mode: { major: 'mixolidio', minor: 'frigio' }, tempo: 0.75, perc: 'none',
    progs: { major: [[0, '5'], [5, '5'], [10, '5'], [0, '5']], minor: [[0, '5'], [1, '5'], [10, '5'], [0, '5']] },
    why: 'Catedral sonora: órgano, coro en organum de quintas que sube como las bóvedas y campanas; la verticalidad del arco apuntado hecha sonido.',
  },
  renacimiento: {
    climax: 'voices', meter: 4, intro: 'consort', rhythms: [[2, 1, 1], [1, 1, 1, 1], [1.5, 0.5, 2]], label: 'Renacimiento', era: 's. XV–XVI', paint: 'renacimiento', emoji: '🏛️',
    roles: { pad: 'voices', lead: 'recorder', lead2: 'viola', bass: 'cello', texInst: 'lute' },
    texture: 'polyphony', imitation: true, mode: { major: 'jonico', minor: 'dorico' }, tempo: 0.9, perc: 'none',
    progs: { major: [[0, ''], [5, ''], [0, 'sus4'], [7, '']], minor: [[0, 'm'], [10, ''], [3, ''], [7, '']] },
    why: 'Polifonía equilibrada como la perspectiva: cuatro voces que se imitan (laúd, flautas, violas) y cadencias con retardo (sus4 → tríada), armonía clara y serena.',
  },
  barroco: {
    meter: 4, intro: 'ritornello', rhythms: [[0.5, 0.5, 0.5, 0.5, 1, 1], [0.25, 0.25, 0.5, 1, 1, 1], [1, 0.5, 0.5, 2]], label: 'Barroco', era: 's. XVII–1750', paint: 'barroco', emoji: '🎻',
    roles: { pad: 'strings', lead: 'violin', lead2: 'oboe', bass: 'cello', texInst: 'harpsichord' },
    texture: 'continuo', imitation: true, ornament: 'trill', mode: { major: 'jonico', minor: 'armonico' }, tempo: 1, perc: 'timpani',
    progs: {
      major: [[0, ''], [5, ''], [11, 'dim'], [4, 'm'], [9, 'm'], [2, 'm'], [7, '7'], [0, '']],
      minor: [[0, 'm'], [5, 'm'], [10, '7'], [3, ''], [8, ''], [2, 'dim'], [7, '7'], [0, 'm']],
    },
    why: 'Bajo continuo (clave y violonchelo que caminan), progresión por el círculo de quintas, trinos y contraste de luces y sombras: el claroscuro de Caravaggio en notas.',
  },
  rococo: {
    climax: 'trumpet', meter: 3, intro: 'ritornello', rhythms: [[1, 0.5, 0.5, 1], [2, 1], [0.5, 0.5, 0.5, 0.5, 1]], label: 'Rococó', era: 's. XVIII', paint: 'rococo', emoji: '🎀',
    roles: { pad: 'strings', lead: 'flute', lead2: 'violin', bass: 'cello', texInst: 'harpsichord' },
    texture: 'alberti', ornament: 'trill', mode: { major: 'jonico', minor: 'eolico' }, tempo: 1.05, perc: 'none',
    progs: { major: [[0, ''], [7, ''], [0, ''], [5, ''], [7, '7'], [0, '']], minor: [[0, 'm'], [7, ''], [0, 'm'], [5, 'm'], [7, '7'], [0, 'm']] },
    why: 'Galante y decorativo: clave y flauta con trinos, frases cortas y elegantes, como las curvas doradas de un salón.',
  },
  neoclasicismo: {
    meter: 4, intro: 'fanfare', rhythms: [[1, 0.5, 0.5, 1, 1], [2, 1, 1], [0.5, 0.5, 1, 2]], label: 'Clasicismo', era: '1760–1830', paint: 'neoclasicismo', emoji: '🏺',
    roles: { pad: 'strings', lead: 'violin', lead2: 'horn', bass: 'cello', texInst: 'piano' },
    texture: 'alberti', mode: { major: 'jonico', minor: 'eolico' }, tempo: 1, perc: 'timpani',
    progs: { major: [[0, ''], [5, ''], [7, '7'], [0, '']], minor: [[0, 'm'], [5, 'm'], [7, '7'], [0, 'm']] },
    why: 'Orden y simetría (Mozart, Haydn, David): bajo Alberti, frases de cuatro compases y la cadencia I–IV–V–I como columnas de un templo.',
  },
  romanticismo: {
    meter: 3, intro: 'horncall', rhythms: [[1.5, 0.5, 1], [2, 1], [1, 1, 1]], label: 'Romanticismo', era: '1800–1890', paint: 'romanticismo', emoji: '🌩️',
    roles: { pad: 'strings', lead: 'cello', lead2: 'horn', bass: 'contrabass', texInst: 'harp' },
    texture: 'sweep', rubato: 0.5, mode: { major: 'jonico', minor: 'armonico' }, tempo: 0.92, perc: 'timpani',
    progs: { major: [[0, ''], [9, 'm'], [5, ''], [8, ''], [2, 'm7'], [7, '7']], minor: [[0, 'm'], [8, ''], [5, 'm'], [1, ''], [7, '7'], [0, 'm']] },
    why: 'Lo sublime: gran orquesta, trompas, arpegios que barren como el viento, cromatismo (bVI, napolitano) y rubato que respira con la emoción.',
  },
  impresionismo: {
    climax: 'horn', meter: 4, intro: 'glissando', rhythms: [[1.5, 0.5, 2], [3, 1], [0.5, 1.5, 2]], label: 'Impresionismo', era: '1870–1920', paint: 'impresionismo', emoji: '🪷',
    roles: { pad: 'strings2', lead: 'flute', lead2: 'celesta', bass: 'cello', texInst: 'harp' },
    texture: 'planing', mode: { major: 'lidio', minor: 'dorico' }, tempo: 0.9, perc: 'swells',
    progs: { major: [[0, 'maj7'], [2, 'add9'], [10, 'maj7'], [5, 'add9']], minor: [[0, 'm9'], [5, 'add9'], [10, 'maj7'], [3, 'maj7']] },
    why: 'Debussy y Ravel: acordes de novena que se deslizan en paralelo como reflejos en el agua, arpa, flauta y celesta; color antes que dirección.',
  },
  postimpresionismo: {
    climax: 'horn', meter: 4, intro: 'glissando', rhythms: [[1, 1, 2], [0.5, 0.5, 1, 2], [2, 2]], label: 'Postimpresionismo', era: '1886–1905', paint: 'postimpresionismo', emoji: '🌻',
    roles: { pad: 'strings', lead: 'clarinet', lead2: 'flute', bass: 'cello', texInst: 'harp' },
    texture: 'sweep', mode: { major: 'lidio', minor: 'dorico' }, tempo: 1, perc: 'swells',
    progs: { major: [[0, 'add9'], [4, 'm7'], [9, 'm7'], [5, 'maj7']], minor: [[0, 'm9'], [8, 'maj7'], [3, 'add9'], [10, '']] },
    why: 'Remolinos de color: arpegios que giran como el cielo de Van Gogh, clarinete cálido y armonías luminosas pero intensas.',
  },
  modernismo: {
    climax: 'horn', meter: 3, intro: 'glissando', rhythms: [[2, 1], [1, 1, 1], [1.5, 0.5, 1]], label: 'Modernismo', era: '1890–1910', paint: 'rococo', emoji: '✨',
    roles: { pad: 'strings2', lead: 'violin', lead2: 'celesta', bass: 'cello', texInst: 'harp' },
    texture: 'waltz', mode: { major: 'jonico', minor: 'eolico' }, tempo: 1, perc: 'swells',
    progs: { major: [[0, 'maj7'], [9, 'm7'], [2, 'm7'], [7, '9']], minor: [[0, 'm7'], [5, 'm7'], [10, '7'], [3, 'maj7']] },
    why: 'Viena dorada (Klimt): vals lento, ornamento, séptimas y novenas brillantes como pan de oro.',
  },
  expresionismo: {
    meter: 4, intro: 'cluster', rhythms: [[0.75, 0.25, 1.5, 1.5], [0.5, 2.5, 1], [0.25, 0.75, 3]], label: 'Expresionismo', era: '1905–1925', paint: 'expresionismo', emoji: '😱',
    roles: { pad: 'tremolo', lead: 'violin', lead2: 'trombone', bass: 'contrabass', texInst: 'brass' },
    texture: 'stabs', cluster: true, mode: { major: 'frigio', minor: 'frigio' }, tempo: 1.05, perc: 'timpani',
    progs: { major: [[0, 'm7b5'], [6, 'dim'], [1, 'aug'], [11, '7']], minor: [[0, 'm'], [6, 'dim'], [1, 'aug'], [11, 'dim']] },
    why: 'Schoenberg y Munch: disonancia, tritonos, trémolos de cuerda, golpes de metal; la armonía se rompe como el grito.',
  },
  cubismo: {
    meter: 4, intro: 'cluster', rhythms: [[0.5, 1, 0.5, 1, 1], [1.5, 1.5, 1], [0.5, 0.5, 0.5, 2.5]], label: 'Cubismo', era: '1907–1925', paint: 'cubismo', emoji: '🔷',
    roles: { pad: 'strings', lead: 'clarinet', lead2: 'bassoon', bass: 'pizzicato', texInst: 'marimba' },
    texture: 'fragments', mode: { major: 'lidio', minor: 'dorico' }, tempo: 1.1, perc: 'kit-light',
    progs: { major: [[0, 'sus4'], [2, 'sus4'], [5, 'sus4'], [10, 'sus4']], minor: [[0, 'sus4'], [3, 'sus4'], [5, 'sus4'], [8, 'sus4']] },
    why: 'Stravinsky: acordes por cuartas, ritmos fragmentados con acentos desplazados, timbres que se superponen como facetas.',
  },
  surrealismo: {
    climax: 'voices', meter: 4, intro: 'musicbox', rhythms: [[3, 1], [2, 2], [1, 3]], label: 'Surrealismo', era: '1924–1950', paint: 'surrealismo', emoji: '🫠',
    roles: { pad: 'voices', lead: 'musicbox', lead2: 'vibraphone', bass: 'contrabass', texInst: 'vibraphone' },
    texture: 'dream', mode: { major: 'tonos', minor: 'tonos' }, tempo: 0.85, perc: 'swells',
    progs: { major: [[0, 'aug'], [2, 'aug'], [4, '7'], [8, 'maj7']], minor: [[0, 'aug'], [6, '7'], [2, 'aug'], [8, 'maj7']] },
    why: 'Lógica de sueño: escala de tonos enteros, acordes aumentados que flotan, caja de música y voces lejanas: relojes que se derriten.',
  },
  abstracto: {
    meter: 4, intro: 'cluster', rhythms: [[0.5, 1.5, 2], [1, 3], [0.25, 0.25, 3.5]], label: 'Abstracción', era: '1910–1960', paint: 'abstracto', emoji: '🔴',
    roles: { pad: 'synthpad', lead: 'vibraphone', lead2: 'trumpet', bass: 'contrabass', texInst: 'marimba' },
    texture: 'fragments', mode: { major: 'lidio', minor: 'dorico' }, tempo: 1, perc: 'kit-light',
    progs: { major: [[0, 'maj7'], [6, 'm7b5'], [4, 'maj7'], [10, 'sus4']], minor: [[0, 'm9'], [6, 'dim'], [8, 'maj7'], [1, 'maj7']] },
    why: 'Kandinsky pintaba música: puntos agudos de vibráfono, líneas graves del contrabajo, trompeta como un amarillo estridente.',
  },
  ukiyoe: {
    climax: 'strings2', meter: 4, intro: 'shakuhachi', rhythms: [[1, 1, 2], [0.5, 0.5, 1, 2], [3, 1]], label: 'Ukiyo-e', era: 'Japón, s. XVII–XIX', paint: 'ukiyoe', emoji: '🌊',
    roles: { pad: 'strings2', lead: 'shakuhachi', lead2: 'koto', bass: 'cello', texInst: 'koto' },
    texture: 'koto', mode: { major: 'yo', minor: 'in' }, tempo: 0.85, perc: 'taiko',
    progs: { major: [[0, 'sus2'], [7, 'sus4'], [9, 'sus2'], [5, 'sus2']], minor: [[0, 'sus4'], [1, 'sus2'], [7, 'sus4'], [8, 'sus2']] },
    why: 'Escalas pentatónicas japonesas (in/yo), koto pulsado, flauta shakuhachi y taiko: la ola de Hokusai en cinco notas.',
  },
  popart: {
    climax: 'synthlead', meter: 4, intro: 'drumfill', rhythms: [[0.5, 0.5, 1, 0.5, 0.5, 1], [1, 1, 2], [0.5, 0.5, 0.5, 0.5, 2]], label: 'Pop art', era: '1955–1970', paint: 'popart', emoji: '🥫',
    roles: { pad: 'epiano', lead: 'synthlead', lead2: 'trumpet', bass: 'subbass', texInst: 'epiano' },
    texture: 'pop', mode: { major: 'jonico', minor: 'eolico' }, tempo: 1.1, perc: 'kit',
    progs: { major: [[0, ''], [7, ''], [9, 'm'], [5, '']], minor: [[9, 'm'], [5, ''], [0, ''], [7, '']] },
    why: 'Warhol y la cultura de masas: I–V–vi–IV, batería, piano eléctrico y sintetizador; colores planos y repetición.',
  },
  minimalismo: {
    climax: 'strings2', meter: 4, intro: 'pulse', rhythms: [[0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], [1, 1, 1, 1]], label: 'Minimalismo', era: '1960–hoy', paint: 'minimalismo', emoji: '⬛',
    roles: { pad: 'strings2', lead: 'vibraphone', lead2: 'clarinet', bass: 'cello', texInst: 'marimba' },
    texture: 'minimal', mode: { major: 'jonico', minor: 'eolico' }, tempo: 1, perc: 'none',
    progs: { major: [[0, 'add9'], [9, 'm7'], [5, 'maj7'], [7, 'sus4']], minor: [[0, 'm9'], [8, 'maj7'], [3, 'add9'], [10, 'sus4']] },
    why: 'Reich y Glass: patrones repetidos de marimba y vibráfono que cambian poco a poco, como un campo de color de Rothko que respira.',
  },
  jazz: {
    band: true, swing: 0.64, ornament: 'scoop', lead2High: true, bpmRange: [60, 210],
    climax: 'brass', meter: 4, intro: 'pickup', rhythms: [[1, 0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 2], [1.5, 0.5, 1, 1], [0.5, 1, 0.5, 2]], label: 'Jazz', era: '1920–1960', paint: 'cubismo', emoji: '🎷',
    roles: { pad: 'none', lead: 'sax', lead2: 'trumpet', bass: 'jbass', texInst: 'piano' },
    texture: 'comping', mode: { major: 'jonico', minor: 'dorico' }, tempo: 1.12, perc: 'swing',
    progs: { major: [[2, 'm7'], [7, '9'], [0, 'maj7'], [9, '7']], minor: [[0, 'm9'], [5, 'm7'], [2, 'm7b5'], [7, '7']] },
    why: 'Swing: corcheas desiguales, acordes de séptima y novena que giran por ii–V–I, contrabajo caminando negra a negra, piano que acompaña a contratiempo y platillo ride (escobillas en las baladas). El saxo canta con notas de blues que se deslizan desde abajo.',
  },
  rock: {
    band: true, lead2High: true, bpmRange: [66, 172],
    climax: 'drive', meter: 4, intro: 'countin', rhythms: [[1, 1, 1, 0.5, 0.5], [0.5, 0.5, 1, 2], [1.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 1, 1]], label: 'Rock y pop', era: '1955–2000', paint: 'popart', emoji: '🎸',
    roles: { pad: 'none', lead: 'eguitar', lead2: 'drive', bass: 'jbass', texInst: 'drive' },
    texture: 'rock', mode: { major: 'mixolidio', minor: 'pentamenor' }, tempo: 1, perc: 'rock',
    progs: { major: [[0, ''], [10, ''], [5, ''], [0, '']], minor: [[0, 'm'], [8, ''], [10, ''], [0, 'm']] },
    why: 'Backbeat: la caja golpea en 2 y 4, acordes de quinta (power chords) con distorsión y apagados con la palma, bajo eléctrico en corcheas y el bVII del rock. Las baladas bajan a guitarra limpia arpegiada.',
  },
  electronica: {
    band: true, electro: true, lead2High: true,
    climax: 'supersaw', meter: 4, intro: 'filter', rhythms: [[0.5, 0.5, 1, 0.5, 0.5, 1], [0.75, 0.75, 0.5, 1, 1], [1.5, 1.5, 1], [0.5, 1, 0.5, 2]], label: 'Electrónica', era: '1990–2026', paint: 'abstracto', emoji: '🎛️',
    roles: { pad: 'epad', lead: 'synthpluck', lead2: 'supersaw', bass: 'ebass', texInst: 'synthpluck' },
    texture: 'edm', mode: { major: 'jonico', minor: 'eolico' }, tempo: 1, perc: 'edm',
    progs: { major: [[0, 'add9'], [7, ''], [9, 'm7'], [5, 'maj7']], minor: [[0, 'm'], [8, 'maj7'], [3, ''], [10, '']] },
    why: 'Sintes de estilo analógico (supersaw, pad que respira con el bombo, pluck con eco al puntillo), subgrave y batería electrónica. Cada emoción tiene su pulso: house, trance, techno, half-time, lo-fi, ambient, synthwave, deep, breakbeat o IDM.',
  },
  // ---------------------------------------------------------------- géneros musicales de hoy
  // Comparten el "groove": batería y bajo por patrones de 16 semicorcheas (GENRE_FEEL más abajo),
  // con su textura propia en compose() (emotion.js). `vocal`: instrumento que canta si en el cuadro hay personas.
  kpop: {
    band: true, electro: true, groove: true, lead2High: true, modulate: 1, bpmRange: [118, 132], vocal: 'voices',
    climax: 'supersaw', meter: 4, intro: 'filter', rhythms: [[0.5, 0.5, 0.5, 0.5, 1, 1], [0.75, 0.75, 0.5, 1, 1], [1, 0.5, 0.5, 0.5, 1.5], [0.5, 1, 0.5, 2]], label: 'K-pop', era: '2000–2026', paint: 'popart', emoji: '💖',
    roles: { pad: 'epad', lead: 'synthlead', lead2: 'supersaw', bass: 'ebass', texInst: 'synthpluck' },
    texture: 'kpop', mode: { major: 'jonico', minor: 'eolico' }, tempo: 1, perc: 'groove',
    progs: { major: [[9, 'm7'], [5, 'maj7'], [0, 'add9'], [7, '']], minor: [[0, 'm7'], [8, 'maj7'], [3, ''], [10, '']] },
    why: 'Pop coreano de producción brillante: pluck de sintetizador en corcheas, bajo de sinte, palmas y batería nítida a 118–132 BPM. Progresión vi–IV–I–V (i–VI–III–VII en menor), un pre-estribillo que sube nota a nota hacia el estribillo con supersaw y, al final, la modulación medio tono arriba.',
  },
  hiphop: {
    band: true, groove: true, bpmRange: [70, 82], vocal: 'voices', finale: 'keys',
    climax: 'strings', meter: 4, intro: 'keys', rhythms: [[0.75, 0.25, 1, 1, 1], [0.5, 0.5, 1, 2], [1.5, 0.5, 2], [0.25, 0.25, 0.5, 1, 2]], label: 'Hip hop', era: '1979–2026', paint: 'popart', emoji: '🎤',
    roles: { pad: 'epad', lead: 'piano', lead2: 'synthlead', bass: 'sub808', texInst: 'piano' },
    texture: 'trap', mode: { major: 'jonico', minor: 'eolico' }, tempo: 1, perc: 'groove',
    progs: { major: [[0, 'maj7'], [9, 'm7']], minor: [[0, 'm'], [8, '']] },
    why: 'Bucle de dos acordes (i–VI en menor) que no se mueve: un piano oscuro repite el motivo y el 808 retumba debajo. En lo tenso, trap a medio tiempo con hi-hats en semicorcheas y redobles de fusas; en lo cálido, boom bap con caja seca y swing de caja de ritmos.',
  },
  reggaeton: {
    band: true, electro: true, groove: true, lead2High: true, bpmRange: [90, 98], vocal: 'voices',
    climax: 'supersaw', meter: 4, intro: 'filter', rhythms: [[0.75, 0.75, 0.5, 0.75, 0.75, 0.5], [1.5, 1.5, 1], [0.75, 0.75, 0.5, 2], [0.5, 0.5, 0.5, 0.5, 2]], label: 'Reguetón', era: '1990–2026', paint: 'postimpresionismo', emoji: '🔥',
    roles: { pad: 'epad', lead: 'synthlead', lead2: 'supersaw', bass: 'sub808', texInst: 'synthpluck' },
    texture: 'dembow', mode: { major: 'jonico', minor: 'eolico' }, tempo: 1, perc: 'groove',
    progs: { major: [[0, ''], [7, ''], [9, 'm'], [5, '']], minor: [[0, 'm'], [8, ''], [3, ''], [10, '']] },
    why: 'El dembow: bombo en cada negra y caja en el 3-3-2 (tres, tres, dos semicorcheas) a 90–98 BPM, subgrave que empuja con el bombo y plucks que repiten el mismo ritmo cruzado sobre i–VI–III–VII.',
  },
  metal: {
    band: true, groove: true, lead2High: true, bpmRange: [140, 190],
    climax: 'drive', meter: 4, intro: 'countin', rhythms: [[0.5, 0.5, 0.5, 0.5, 1, 1], [0.25, 0.25, 0.25, 0.25, 1, 2], [1, 1, 2], [0.5, 0.5, 1, 0.5, 0.5, 1]], label: 'Metal', era: '1970–2026', paint: 'expresionismo', emoji: '🤘',
    roles: { pad: 'none', lead: 'eguitar', lead2: 'drive', bass: 'jbass', texInst: 'drive' },
    texture: 'riff', mode: { major: 'mixolidio', minor: 'frigio' }, tempo: 1, perc: 'groove',
    progs: { major: [[0, '5'], [8, '5'], [10, '5'], [0, '5']], minor: [[0, '5'], [1, '5'], [8, '5'], [10, '5']] },
    why: 'Guitarras con distorsión en apagado de palma (galope de corchea y dos semicorcheas), doble bombo continuo a 140–190 BPM y el roce frigio i–bII; la cadencia épica i–bVI–bVII. Lo triste baja a un doom a medio tiempo, con acordes de quinta que quedan sonando.',
  },
  lofi: {
    band: true, groove: true, bpmRange: [72, 86], vocal: 'vibraphone', finale: 'keys',
    climax: 'rhodes', meter: 4, intro: 'keys', rhythms: [[1.5, 0.5, 2], [1, 0.5, 0.5, 2], [0.5, 1.5, 1, 1], [3, 1]], label: 'Lo-fi', era: '2010–2026', paint: 'impresionismo', emoji: '☕',
    roles: { pad: 'none', lead: 'epiano', lead2: 'vibraphone', bass: 'jbass', texInst: 'rhodes' },
    texture: 'lofi', mode: { major: 'jonico', minor: 'dorico' }, tempo: 1, perc: 'groove',
    progs: { major: [[0, 'maj7'], [4, '7'], [9, 'm7'], [2, 'm7'], [7, '7']], minor: [[0, 'm9'], [5, 'm7'], [10, '9'], [3, 'maj7']] },
    why: 'Hip hop para estudiar: piano eléctrico tipo Rhodes con séptimas y novenas (Imaj7–III7–vi7–ii7–V7), batería suave y arrastrada, un poco detrás del pulso, a 72–86 BPM; todo un poco apagado, como una cinta gastada.',
  },
  folk: {
    band: true, groove: true, bpmRange: [84, 124], vocal: 'voices', finale: 'strum',
    climax: 'strings', meter: 4, intro: 'keys', rhythms: [[1, 0.5, 0.5, 1, 1], [0.5, 0.5, 1, 2], [1.5, 0.5, 1, 1], [1, 1, 2]], label: 'Folk', era: '1930–2026', paint: 'romanticismo', emoji: '🪕',
    // guitarra acústica: el banco solo tiene la de nailon ('guitar'); mandolina → 'dulcimer' (cuerdas metálicas pulsadas, lo más parecido)
    roles: { pad: 'none', lead: 'violin', lead2: 'dulcimer', bass: 'contrabass', texInst: 'guitar' },
    texture: 'strum', mode: { major: 'mixolidio', minor: 'dorico' }, tempo: 1, perc: 'groove',
    progs: { major: [[0, ''], [7, ''], [9, 'm'], [5, ''], [0, ''], [10, ''], [5, ''], [0, '']], minor: [[0, 'm'], [10, ''], [8, ''], [10, '']] },
    why: 'Guitarra acústica rasgueada (abajo, abajo-arriba, arriba-abajo-arriba), violín que canta, mandolina en trémolo cuando sube la emoción y contrabajo que alterna fundamental y quinta. I–V–vi–IV y el giro mixolidio I–bVII–IV de las canciones de campo, a 84–124 BPM.',
  },
};
export const MOVEMENT_IDS = Object.keys(MOVEMENTS);

// Géneros musicales que puede "leer" un cuadro (lectura sin IA en image.js y esquema de Claude).
// movement: movimiento MUSICAL con que suena; 'clasica' no tiene uno fijo: toma la época pictórica del cuadro.
export const GENRES = {
  kpop: { label: 'K-pop', emoji: '💖', movement: 'kpop' },
  rock: { label: 'Rock', emoji: '🎸', movement: 'rock' },
  metal: { label: 'Metal', emoji: '🤘', movement: 'metal' },
  hiphop: { label: 'Hip hop', emoji: '🎤', movement: 'hiphop' },
  reggaeton: { label: 'Reguetón', emoji: '🔥', movement: 'reggaeton' },
  electronica: { label: 'Electrónica', emoji: '🎛️', movement: 'electronica' },
  jazz: { label: 'Jazz', emoji: '🎷', movement: 'jazz' },
  clasica: { label: 'Clásica', emoji: '🎻', movement: null },
  lofi: { label: 'Lo-fi', emoji: '☕', movement: 'lofi' },
  folk: { label: 'Folk', emoji: '🪕', movement: 'folk' },
};
export const GENRE_IDS = Object.keys(GENRES);
// Épocas orquestales que valen como "clásica" tal cual; el resto (pop art, géneros de banda) cae en el clasicismo
const CLASSICAL_ERAS = ['medieval', 'gotico', 'renacimiento', 'barroco', 'rococo', 'neoclasicismo', 'romanticismo', 'impresionismo',
  'postimpresionismo', 'modernismo', 'expresionismo', 'cubismo', 'surrealismo', 'abstracto', 'ukiyoe', 'minimalismo'];
/** Movimiento musical de un género (id o { id }); para 'clasica', la época pictórica `era` si es orquestal. */
export function movementForGenre(genre, era) {
  const id = typeof genre === 'string' ? genre : genre?.id;
  const G = GENRES[id];
  if (!G) return null;
  if (G.movement) return G.movement;
  return CLASSICAL_ERAS.includes(era) ? era : 'neoclasicismo';
}

// Línea de tiempo 1300 → 2026: las nueve épocas que se eligen con los chips (ids de MOVEMENTS)
export const ERAS = [
  { id: 'medieval', year: 1300, label: 'Medieval' },
  { id: 'renacimiento', year: 1500, label: 'Renacimiento' },
  { id: 'barroco', year: 1700, label: 'Barroco' },
  { id: 'neoclasicismo', year: 1780, label: 'Clásico' },
  { id: 'romanticismo', year: 1850, label: 'Romántico' },
  { id: 'impresionismo', year: 1900, label: 'Impresionismo' },
  { id: 'jazz', year: 1935, label: 'Jazz' },
  { id: 'rock', year: 1965, label: 'Rock y pop' },
  { id: 'electronica', year: 2026, label: 'Electrónica' },
];
export const ERA_IDS = ERAS.map((e) => e.id);

// Sinónimos aceptados en los enlaces (?epoca=clasico, ?epoca=edm, ?epoca=k-pop…); los ids de siempre siguen valiendo.
// 'pop' a secas sigue siendo 'rock' (la época "Rock y pop" de la línea de tiempo); el pop coreano se pide como k-pop.
const ERA_ALIASES = {
  clasico: 'neoclasicismo', clasica: 'neoclasicismo', clasicismo: 'neoclasicismo', romantico: 'romanticismo',
  romantica: 'romanticismo', impresionista: 'impresionismo', electronico: 'electronica', edm: 'electronica',
  techno: 'electronica', house: 'electronica', 'rock-y-pop': 'rock', pop: 'rock', swing: 'jazz', 'ars-nova': 'medieval',
  'k-pop': 'kpop', 'pop-coreano': 'kpop', 'hip-hop': 'hiphop', 'hip hop': 'hiphop', rap: 'hiphop', trap: 'hiphop', 'boom-bap': 'hiphop',
  regueton: 'reggaeton', reggeaton: 'reggaeton', dembow: 'reggaeton', urbano: 'reggaeton',
  'heavy-metal': 'metal', heavy: 'metal', 'lo-fi': 'lofi', chillhop: 'lofi', 'pop-art': 'popart',
  'musica-folk': 'folk', country: 'folk', 'folk-rock': 'folk',
};
/** Id de época/movimiento válido a partir de un id o sinónimo (o undefined). */
export function resolveEra(x) {
  if (!x) return undefined;
  const k = String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (MOVEMENTS[k]) return k;
  return ERA_ALIASES[k] || undefined;
}

// Pulso de la electrónica según la emoción: patrones de 16 semicorcheas por compás
// (x = golpe; en el bajo: x = fundamental, o = octava, 5 = quinta). bass808: subgrave largo.
export const GROOVES = {
  house: { label: 'House', bpm: 124, kick: 'x...x...x...x...', snare: '....x.......x...', snareKind: 'eclap', hat: 'x.x.x.x.x.x.x.x.', open: '..x...x...x...x.', bass: '..x...x...x...x.', arp: 8, pump: 0.6 },
  trance: { label: 'Trance', bpm: 138, kick: 'x...x...x...x...', snare: '....x.......x...', snareKind: 'eclap', hat: 'x.x.x.x.x.x.x.x.', open: '..x...x...x...x.', bass: '.xxx.xxx.xxx.xxx', arp: 16, pump: 0.75 },
  techno: { label: 'Techno', bpm: 132, kick: 'x...x...x...x...', snare: '....x.......x...', snareKind: 'eclap', hat: 'xxxxxxxxxxxxxxxx', open: '..x...x...x...x.', bass: 'x.xox.xox.xox.xo', arp: 16, pump: 0.5, acid: true },
  halftime: { label: 'Half-time', bpm: 140, kick: 'x.........x.....', snare: '........x.......', snareKind: 'esnare', hat: 'x.x.x.x.x.x.x.x.', open: '', bass: 'x.........x.....', bass808: true, arp: 0, pump: 0.3 },
  lofi: { label: 'Lo-fi', bpm: 82, kick: 'x......x..x.....', snare: '....x.......x...', snareKind: 'esnare', hat: 'x.x.x.x.x.x.x.x.', open: '', bass: 'x......x..x.....', bass808: true, arp: 0, keys: 'rhodes', swing: 0.58, pump: 0.25, soft: true, climax: 'rhodes' },
  ambient: { label: 'Ambient', bpm: 96, kick: '', snare: '', snareKind: 'esnare', hat: '..x...x...x...x.', open: '', bass: 'x...............', bass808: true, arp: 8, pump: 0.2, soft: true, climax: 'epad' },
  synthwave: { label: 'Synthwave', bpm: 100, kick: 'x.......x.......', snare: '....x.......x...', snareKind: 'esnare', hat: 'x.x.x.x.x.x.x.x.', open: '', bass: 'x.o.x.o.x.o.x.o.', arp: 16, pump: 0.4 },
  deep: { label: 'Deep house', bpm: 118, kick: 'x...x...x...x...', snare: '....x.......x...', snareKind: 'eclap', hat: '', open: '..x...x...x...x.', bass: 'x..x..x...x..x..', arp: 0, keys: 'rhodes', pump: 0.5, climax: 'rhodes' },
  breaks: { label: 'Breakbeat', bpm: 122, kick: 'x.x.......xx....', snare: '....x.......x..x', snareKind: 'esnare', hat: 'x.x.x.x.x.x.x.x.', open: '', bass: 'x.....x...x.....', arp: 16, pump: 0.35 },
  idm: { label: 'IDM', bpm: 110, kick: 'x..x....x.x.....', snare: '.....x......x..x', snareKind: 'esnare', hat: 'x.xx.x.xx.x.x.xx', open: '', bass: 'x......x..x.....', arp: 12, pump: 0.3 },
};
const ELECTRO_FEEL = {
  alegria: 'house', euforia: 'trance', ira: 'techno', miedo: 'halftime', tristeza: 'lofi', calma: 'ambient',
  nostalgia: 'synthwave', amor: 'deep', misterio: 'breaks', incertidumbre: 'idm',
};
// Jazz: escobillas en lo íntimo, ride con palillos en lo enérgico
const JAZZ_FEEL = {
  tristeza: { label: 'Balada con escobillas', brush: true }, calma: { label: 'Balada con escobillas', brush: true },
  nostalgia: { label: 'Balada con escobillas', brush: true }, amor: { label: 'Balada con escobillas', brush: true },
  misterio: { label: 'Swing con escobillas', brush: true }, incertidumbre: { label: 'Swing con escobillas', brush: true },
  alegria: { label: 'Swing' }, euforia: { label: 'Swing rápido' }, ira: { label: 'Bebop', bombs: true }, miedo: { label: 'Swing oscuro', brush: true },
};
// Rock: balada limpia, pop en corcheas, rock con distorsión o half-time pesado
const ROCK_FEEL = {
  tristeza: { label: 'Balada', kind: 'ballad' }, calma: { label: 'Balada', kind: 'ballad' }, nostalgia: { label: 'Balada', kind: 'ballad' },
  amor: { label: 'Balada', kind: 'ballad' }, alegria: { label: 'Pop rock', kind: 'pop' }, euforia: { label: 'Rock', kind: 'drive' },
  ira: { label: 'Rock duro', kind: 'drive' }, miedo: { label: 'Half-time pesado', kind: 'half' }, misterio: { label: 'Half-time pesado', kind: 'half' },
  incertidumbre: { label: 'Half-time pesado', kind: 'half' },
};
// Géneros de hoy: batería y bajo en patrones de 16 semicorcheas (x = golpe; bajo: x fundamental, o octava, 5 quinta).
// kickKind/snareKind/hatKind/openKind: golpes de la orquesta (orchestra.js / modern.js). rolls: redobles de hi-hat (trap).
// kind: variante de la textura del género; fill: golpe del redoble antes del clímax; soft: batería tenue.
const G = (o) => ({ kickKind: 'ekick', snareKind: 'esnare', hatKind: 'ehat', openKind: 'eopen', open: '', ...o });
export const GENRE_GROOVES = {
  kpop: {
    dance: G({ label: 'K-pop dance', bpm: 126, kick: 'x...x...x...x...', snare: '....x.......x...', snareKind: 'eclap', hat: 'x.x.x.x.x.x.x.x.', open: '..x...x...x...x.', bass: 'x..x..x.x.o...x.', arp: 8, fill: 'eclap' }),
    crush: G({ label: 'K-pop "girl crush"', bpm: 130, kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.', bass: 'x.....x...x.....', bass808: true, rolls: true, arp: 16, fill: 'esnare' }),
    dark: G({ label: 'K-pop oscuro (medio tiempo)', bpm: 120, kick: 'x.........x.....', snare: '........x.......', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.........x.....', bass808: true, arp: 8, fill: 'esnare' }),
    rnb: G({ label: 'Pop R&B', bpm: 118, kick: 'x.....x...x.....', snare: '....x.......x...', snareKind: 'eclap', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.....x...x.....', keys: 'rhodes', swing: 0.55, arp: 0, fill: 'eclap' }),
    ballad: G({ label: 'Balada K-pop', bpm: 118, kick: 'x.....x.........', snare: '........x.......', hat: 'x...x...x...x...', bass: 'x.......x.......', keys: 'rhodes', arp: 0, soft: true, climax: 'strings', fill: 'esnare' }),
  },
  hiphop: {
    trap: G({ label: 'Trap', bpm: 74, kick: 'x.....x...x..x..', snare: '....x.......x...', snareKind: 'eclap', hat: 'xxxxxxxxxxxxxxxx', bass: 'x.....x...x..x..', bass808: true, rolls: true, kind: 'trap', fill: 'esnare' }),
    drill: G({ label: 'Trap oscuro', bpm: 72, kick: 'x......x..x.....', snare: '........x.......', hat: 'x..x..x.x..x..x.', bass: 'x......x..x.....', bass808: true, rolls: true, kind: 'trap', fill: 'esnare' }),
    boombap: G({ label: 'Boom bap', bpm: 82, kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', open: '..............x.', bass: 'x.......x.x.....', swing: 0.57, kind: 'boombap', fill: 'esnare' }),
    soul: G({ label: 'Boom bap con soul', bpm: 78, kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x......x..x.....', swing: 0.6, kind: 'boombap', keys: 'rhodes', soft: true, climax: 'rhodes', fill: 'esnare' }),
  },
  reggaeton: {
    perreo: G({ label: 'Dembow', bpm: 96, kick: 'x...x...x...x...', snare: '...x..x....x..x.', hat: 'x.x.x.x.x.x.x.x.', open: '..x.......x.....', bass: 'x...x...x...x...', bass808: true, fill: 'esnare' }),
    fuerte: G({ label: 'Dembow duro', bpm: 98, kick: 'x...x...x...x...', snare: '...x..x....x..x.', snareKind: 'eclap', hat: 'xxxxxxxxxxxxxxxx', open: '..x...x...x...x.', bass: 'x..xx..xx..xx..x', bass808: true, rolls: true, fill: 'eclap' }),
    romantico: G({ label: 'Reguetón romántico', bpm: 90, kick: 'x...x...x...x...', snare: '...x..x....x..x.', snareKind: 'rim', hat: 'x...x...x...x...', bass: 'x.......x.......', bass808: true, keys: 'rhodes', soft: true, fill: 'rim' }),
  },
  metal: {
    thrash: G({ label: 'Thrash (doble bombo)', bpm: 180, kickKind: 'rkick', snareKind: 'rsnare', hatKind: 'ride', openKind: 'crash', kick: 'xxxxxxxxxxxxxxxx', snare: '....x.......x...', hat: 'x...x...x...x...', open: 'x...............', bass: 'xxxxxxxxxxxxxxxx', kind: 'gallop' }),
    heavy: G({ label: 'Heavy metal', bpm: 160, kickKind: 'rkick', snareKind: 'rsnare', hatKind: 'rhat', openKind: 'crash', kick: 'x.xxx.xxx.xxx.xx', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', open: 'x...............', bass: 'x.xxx.xxx.xxx.xx', kind: 'gallop' }),
    groove: G({ label: 'Metal a medio tiempo', bpm: 144, kickKind: 'rkick', snareKind: 'rsnare', hatKind: 'rhat', openKind: 'crash', kick: 'x.x.....x.xx....', snare: '........x.......', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.x.....x.xx....', kind: 'chug' }),
    doom: G({ label: 'Doom', bpm: 140, kickKind: 'rkick', snareKind: 'rsnare', hatKind: 'ride', openKind: 'crash', kick: 'x.........x.....', snare: '........x.......', hat: 'x...x...x...x...', bass: 'x...............', kind: 'doom', soft: true }),
  },
  lofi: {
    chill: G({ fill: 'rim', label: 'Lo-fi', bpm: 80, kick: 'x......x..x.....', snare: '....x.......x...', snareKind: 'rim', hat: 'x.x.x.x.x.x.x.x.', bass: 'x......x..x.....', swing: 0.6, soft: true }),
    jazzy: G({ fill: 'rim', label: 'Lo-fi jazzy', bpm: 86, kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.', bass: 'x.....x.x.......', swing: 0.62, soft: true }),
    rain: G({ fill: 'rim', label: 'Lo-fi de lluvia', bpm: 72, kick: 'x.........x.....', snare: '....x.......x...', snareKind: 'rim', hat: 'x...x...x...x...', bass: 'x.........x.....', swing: 0.58, soft: true }),
  },
  folk: {
    dance: G({ label: 'Folk de baile', kickKind: 'rkick', snareKind: 'rsnare', hatKind: 'shaker', openKind: 'tabor', kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', open: 'x.......x.......', bass: 'x.......5.......', kind: 'strum', fill: 'tabor' }),
    walk: G({ label: 'Folk caminando', kickKind: 'rkick', snareKind: 'rim', hatKind: 'shaker', kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x...5...x...5...', kind: 'strum', soft: true }),
    ballad: G({ label: 'Balada folk (punteo)', kickKind: 'rkick', snareKind: 'rim', hatKind: 'shaker', kick: 'x...............', snare: '', hat: '....x.......x...', bass: 'x.......5.......', kind: 'pick', soft: true }),
  },
};
const GENRE_FEEL = {
  kpop: { alegria: 'dance', euforia: 'dance', amor: 'rnb', ira: 'crush', miedo: 'dark', misterio: 'dark', incertidumbre: 'dark', tristeza: 'ballad', calma: 'ballad', nostalgia: 'rnb' },
  hiphop: { alegria: 'boombap', euforia: 'trap', ira: 'trap', miedo: 'drill', misterio: 'drill', incertidumbre: 'drill', tristeza: 'soul', calma: 'soul', nostalgia: 'soul', amor: 'soul' },
  reggaeton: { alegria: 'perreo', euforia: 'fuerte', ira: 'fuerte', miedo: 'perreo', misterio: 'perreo', incertidumbre: 'perreo', tristeza: 'romantico', calma: 'romantico', nostalgia: 'romantico', amor: 'romantico' },
  metal: { ira: 'thrash', euforia: 'heavy', alegria: 'heavy', miedo: 'groove', incertidumbre: 'groove', misterio: 'doom', tristeza: 'doom', calma: 'doom', nostalgia: 'doom', amor: 'groove' },
  lofi: { alegria: 'jazzy', euforia: 'jazzy', amor: 'chill', nostalgia: 'chill', calma: 'rain', tristeza: 'rain', misterio: 'rain', miedo: 'rain', ira: 'chill', incertidumbre: 'chill' },
  folk: { alegria: 'dance', euforia: 'dance', ira: 'dance', amor: 'walk', nostalgia: 'walk', incertidumbre: 'walk', miedo: 'walk', tristeza: 'ballad', calma: 'ballad', misterio: 'ballad' },
};

/** Pulso/estilo de interpretación de una época para una emoción (null si la época no lo define). */
export function feelFor(movement, emotion) {
  if (movement === 'electronica') return GROOVES[ELECTRO_FEEL[emotion] || 'house'];
  if (movement === 'jazz') return JAZZ_FEEL[emotion] || JAZZ_FEEL.alegria;
  if (movement === 'rock') return ROCK_FEEL[emotion] || ROCK_FEEL.alegria;
  const gg = GENRE_GROOVES[movement];
  if (gg) return gg[GENRE_FEEL[movement][emotion]] || Object.values(gg)[0];
  return null;
}

// Escalas adicionales para los movimientos (se suman a las de emotion.js)
export const EXTRA_MODES = {
  in: { name: 'escala in (japonesa)', steps: [0, 1, 5, 7, 8] },
  yo: { name: 'escala yo (japonesa)', steps: [0, 2, 5, 7, 9] },
  tonos: { name: 'tonos enteros', steps: [0, 2, 4, 6, 8, 10] },
  pentamenor: { name: 'pentatónica menor', steps: [0, 3, 5, 7, 10] },
};

/**
 * Texto libre (Claude, metadatos) → id de movimiento. Los géneros musicales van primero
 * (k-pop antes que pop, hip hop antes que "pop"), y 'pop art' solo con 'pop art|popart|warhol|lichtenstein'.
 * 'pop' a secas → 'rock' (la época "Rock y pop", igual que ERA_ALIASES.pop).
 */
export function movementFromText(text = '') {
  const t = String(text).toLowerCase();
  if (MOVEMENTS[t]) return t;
  const n = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (ERA_ALIASES[n.trim()]) return ERA_ALIASES[n.trim()];
  const map = [
    ['kpop', /\bk-?pop\b|pop coreano|korean pop/], ['popart', /pop[ -]?art|warhol|lichtenstein/],
    ['hiphop', /hip[ -]?hop|\btrap\b|\brap\b|boom ?bap|drill/], ['reggaeton', /regg?a?e?t[oó]n|reguet|reggeat|dembow|perreo|\blatin[oa]\b|\burbano\b/],
    ['metal', /\bmetal|thrash|\bdoom\b|heavy/], ['lofi', /lo-?fi\b|chillhop/], ['folk', /\bfolk|country|bluegrass|cancion popular/],
    ['gotico', /g[oó]tic|catedral|bosco|vitral/], ['medieval', /medieval|románic|romanic|bizant/],
    ['renacimiento', /renac|durer|durero|botticelli|leonardo|rafael|bruegel|brueghel/], ['barroco', /barroc|caravaggio|rembrandt|vermeer|velázquez|bach|vivaldi|händel|handel|pachelbel/],
    ['rococo', /rococ|galante/], ['neoclasicismo', /neocl[aá]s|clasicis|mozart|haydn/], ['romanticismo', /rom[aá]ntic|turner|friedrich|chopin|grieg|beethoven/],
    ['postimpresionismo', /postimpres|van gogh|cézanne|cezanne|gauguin/], ['impresionismo', /impres|monet|debussy|ravel|satie|renoir/],
    ['modernismo', /modernis|art nouveau|klimt|secesi/], ['expresionismo', /expres|munch|schiele|schoenberg/],
    ['cubismo', /cubis|picasso|braque|stravinsk/], ['surrealismo', /surreal|dal[ií]|magritte/],
    ['ukiyoe', /ukiyo|hokusai|hiroshige|japon/],
    ['minimalismo', /minimal|rothko|reich|glass/], ['abstracto', /abstrac|kandinsk|pollock|mondrian/],
    ['jazz', /\bjazz|swing|bebop|\bblues/], ['rock', /\brock\b|punk|grunge|\bpop\b/],
    ['electronica', /electr[oó]nic|techno|\bhouse\b|trance|\bedm\b|synthwave|dubstep/],
  ];
  for (const [id, re] of map) if (re.test(t) || re.test(n)) return id;
  return null;
}

/** Movimiento probable de una pieza de audio analizada (sin IA). */
export function movementOfSummary({ mode, tempo = 100, meanEnergy = 0.5, meanBrightness = 0.4, dynamicRange = 0.3 } = {}) {
  if (meanEnergy > 0.6 && tempo > 115) return mode === 'major' ? 'popart' : 'expresionismo';
  if (dynamicRange > 0.45) return 'romanticismo';
  if (meanEnergy < 0.35 && meanBrightness < 0.35) return mode === 'minor' ? 'romanticismo' : 'impresionismo';
  if (meanBrightness > 0.5 && dynamicRange < 0.25) return 'neoclasicismo';
  if (dynamicRange < 0.15) return 'minimalismo';
  return mode === 'minor' ? 'barroco' : 'impresionismo';
}
