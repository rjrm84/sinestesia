// Movimientos artísticos → lenguaje musical. Un cuadro barroco suena barroco; una canción
// impresionista pinta un cuadro impresionista. Cada movimiento define orquestación por rol,
// vocabulario armónico (mayor/menor), textura, percusión y rasgos de interpretación.
//
// Progresiones como [semitonos desde la tónica, calidad] (ver parseChord en synth.js).

export const MOVEMENTS = {
  medieval: {
    meter: 4, intro: 'chant', rhythms: [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [0.5, 0.5, 1, 2]], label: 'Medieval', era: 's. IX–XII', paint: 'medieval', emoji: '📜',
    roles: { pad: 'voices', lead: 'recorder', lead2: 'voices', bass: 'cello', texInst: 'dulcimer' },
    texture: 'organum', open: true, mode: { major: 'mixolidio', minor: 'dorico' }, tempo: 0.8, perc: 'none',
    progs: { major: [[0, '5'], [10, '5'], [0, '5'], [7, '5']], minor: [[0, '5'], [10, '5'], [3, '5'], [0, '5']] },
    why: 'Canto llano y organum: voces en quintas y octavas paralelas, sin terceras, sobre un bordón; modos eclesiásticos y flauta dulce.',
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
};
export const MOVEMENT_IDS = Object.keys(MOVEMENTS);

// Escalas adicionales para los movimientos (se suman a las de emotion.js)
export const EXTRA_MODES = {
  in: { name: 'escala in (japonesa)', steps: [0, 1, 5, 7, 8] },
  yo: { name: 'escala yo (japonesa)', steps: [0, 2, 5, 7, 9] },
  tonos: { name: 'tonos enteros', steps: [0, 2, 4, 6, 8, 10] },
};

/** Texto libre (Claude, metadatos) → id de movimiento */
export function movementFromText(text = '') {
  const t = String(text).toLowerCase();
  if (MOVEMENTS[t]) return t;
  const map = [
    ['gotico', /g[oó]tic|catedral|bosco|vitral/], ['medieval', /medieval|románic|romanic|bizant/],
    ['renacimiento', /renac|durer|durero|botticelli|leonardo|rafael|bruegel|brueghel/], ['barroco', /barroc|caravaggio|rembrandt|vermeer|velázquez|bach|vivaldi|händel|handel|pachelbel/],
    ['rococo', /rococ|galante/], ['neoclasicismo', /neocl[aá]s|clasicis|mozart|haydn/], ['romanticismo', /rom[aá]ntic|turner|friedrich|chopin|grieg|beethoven/],
    ['postimpresionismo', /postimpres|van gogh|cézanne|cezanne|gauguin/], ['impresionismo', /impres|monet|debussy|ravel|satie|renoir/],
    ['modernismo', /modernis|art nouveau|klimt|secesi/], ['expresionismo', /expres|munch|schiele|schoenberg/],
    ['cubismo', /cubis|picasso|braque|stravinsk/], ['surrealismo', /surreal|dal[ií]|magritte/],
    ['ukiyoe', /ukiyo|hokusai|hiroshige|japon/], ['popart', /pop ?art|warhol|lichtenstein|\bpop\b/],
    ['minimalismo', /minimal|rothko|reich|glass/], ['abstracto', /abstrac|kandinsk|pollock|mondrian/],
  ];
  for (const [id, re] of map) if (re.test(t)) return id;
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
