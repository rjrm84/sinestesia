// Género musical a partir de rasgos de la señal, y cómo se pinta cada uno.
// Clasificador difuso: cada género tiene un rango típico por rasgo (triangulado con Gemini);
// cada rasgo aporta una pertenencia 0..1 (meseta con preferencia por el centro y caída gaussiana
// fuera del rango) y el puntaje es la media ponderada de los rasgos disponibles. El tempo se
// evalúa también al doble y a la mitad (errores de octava del detector de pulso) y se desambigua
// con la tasa de onsets y el subgrave (p. ej. el half-time del trap a 140 BPM).

/**
 * Catálogo de géneros. Cada uno: { id, label, emoji, music, paint, palette[5], shapes, brush, why }
 *  · music: id del movimiento musical (src/compose/movements.js)
 *  · paint: id del movimiento pictórico que entiende el pintor (MOVEMENTS de scene.js)
 *  · shapes: familia de figuras de FigureLayer
 *  · brush: { speed, length, jitter, pulse } multiplicadores del pincel (≈1 = neutro)
 */
export const GENRES = {
  kpop: {
    id: 'kpop', label: 'K-pop', emoji: '💖', music: 'kpop', paint: 'popart',
    palette: ['#00e5ff', '#ff2bd6', '#ffe600', '#8a2be2', '#1a1036'],
    shapes: 'facetas', brush: { speed: 1.4, length: 0.7, jitter: 0.25, pulse: 1.0 },
    why: 'Producción pulida y coreografiada: polígonos facetados como luces de escenario, destellos en los agudos y cortes rápidos al pulso, en cian, magenta y amarillo neón.',
  },
  rock: {
    id: 'rock', label: 'Rock', emoji: '🎸', music: 'rock', paint: 'expresionismo',
    palette: ['#b0122b', '#d9541e', '#2b2b2e', '#f2a516', '#5a1a12'],
    shapes: 'kiki', brush: { speed: 1.2, length: 1.2, jitter: 0.6, pulse: 0.8 },
    why: 'Guitarras saturadas y batería en vivo: trazos kiki angulosos, grietas y ondas de choque en golpes diagonales, carmesí, naranja quemado y carbón.',
  },
  metal: {
    id: 'metal', label: 'Metal', emoji: '🤘', music: 'metal', paint: 'expresionismo',
    palette: ['#0b0b0d', '#b8bcc4', '#5e0b12', '#9bff2a', '#3a3d44'],
    shapes: 'espinas', brush: { speed: 1.6, length: 0.9, jitter: 0.9, pulse: 0.9 },
    why: 'Distorsión áspera y doble bombo: espinas, redes densas de Chladni y fracturas, con micro-vibraciones y salpicaduras en negro, plata, sangre oscura y verde ácido.',
  },
  hiphop: {
    id: 'hiphop', label: 'Hip-hop / trap', emoji: '🎧', music: 'hiphop', paint: 'popart',
    palette: ['#5b2a86', '#d4af37', '#2e1a6b', '#6e6e78', '#141218'],
    shapes: 'bloques', brush: { speed: 0.8, length: 1.0, jitter: 0.3, pulse: 0.9 },
    why: 'Bombo y 808 que empujan el aire: bloques rectangulares pesados, ondas expansivas en el subgrave y chispas en los hi-hats, en púrpura, dorado e índigo.',
  },
  reggaeton: {
    id: 'reggaeton', label: 'Reguetón', emoji: '💃', music: 'reggaeton', paint: 'postimpresionismo',
    palette: ['#ff6f61', '#ff1d8e', '#1ec8c8', '#f5b700', '#2a0f3a'],
    shapes: 'bouba', brush: { speed: 1.0, length: 0.9, jitter: 0.35, pulse: 1.0 },
    why: 'El dembow balancea la cadera: curvas bouba elásticas, espirales y óvalos que pulsan con vaivén pendular, en coral, fucsia, turquesa y dorado.',
  },
  electronica: {
    id: 'electronica', label: 'Electrónica / EDM', emoji: '🎛️', music: 'electronica', paint: 'abstracto',
    palette: ['#0a84ff', '#39ff14', '#ffffff', '#00e5ff', '#05060f'],
    shapes: 'chladni', brush: { speed: 1.3, length: 1.3, jitter: 0.15, pulse: 1.0 },
    why: 'Pulso de máquina, simétrico y exacto: figuras de Chladni, rejillas láser y anillos que se expanden en cada bombo, azul eléctrico y neón sobre oscuro.',
  },
  jazz: {
    id: 'jazz', label: 'Jazz', emoji: '🎷', music: 'jazz', paint: 'cubismo',
    palette: ['#191970', '#c8862a', '#7b1e3a', '#f3e5c8', '#2b2420'],
    shapes: 'rulos', brush: { speed: 0.9, length: 1.0, jitter: 0.5, pulse: 0.5 },
    why: 'Swing, improvisación y acordes extendidos: rulos asimétricos, curvas de Lissajous que se enredan con las disonancias y manchas, en azul medianoche, ocre y borgoña.',
  },
  clasica: {
    id: 'clasica', label: 'Clásica', emoji: '🎻', music: 'romanticismo', paint: 'romanticismo',
    palette: ['#f4ede0', '#22389a', '#1f4d2e', '#b8902f', '#3a2e24'],
    shapes: 'veladuras', brush: { speed: 0.5, length: 1.6, jitter: 0.15, pulse: 0.3 },
    why: 'Gran rango dinámico y armonía que respira: capas amplias, arcos armónicos y Chladni de baja frecuencia en veladuras largas de marfil, ultramar, verde bosque y oro viejo.',
  },
  lofi: {
    id: 'lofi', label: 'Lo-fi', emoji: '📼', music: 'lofi', paint: 'impresionismo',
    palette: ['#b9a7d9', '#9caf88', '#c8664a', '#e8dcc4', '#4a4256'],
    shapes: 'grano', brush: { speed: 0.45, length: 0.8, jitter: 0.4, pulse: 0.4 },
    why: 'Ritmo perezoso, cinta gastada y graves tibios: rulos suaves, rectángulos redondeados y grano, con trazos lentos y temblorosos en lavanda, salvia y terracota.',
  },
  folk: {
    id: 'folk', label: 'Folk', emoji: '🪕', music: 'folk', paint: 'postimpresionismo',
    palette: ['#708238', '#8b5a2b', '#d9a62e', '#5a6b73', '#e9dcc0'],
    shapes: 'vetas', brush: { speed: 0.7, length: 1.1, jitter: 0.3, pulse: 0.6 },
    why: 'Cuerdas acústicas rasgueadas: curvas orgánicas, vetas de madera y formas bouba abiertas que van y vuelven como el rasgueo, en oliva, tierra, mostaza y pizarra.',
  },
};
export const GENRE_IDS = Object.keys(GENRES);

// Rangos típicos por rasgo: [mín, máx]. tempoAlt = segunda zona de tempo (half-time / doble).
// swing solo se usa si se pudo estimar (≠ 1); el resto de géneros espera corcheas parejas.
const RANGES = {
  kpop: { tempo: [110, 135], onsetRate: [4.5, 8], subBass: [0.35, 0.55], centroid: [2200, 4200], flatness: [0.08, 0.22], pulseClarity: [0.8, 0.95], roughness: [0.25, 0.5], dynRange: [6, 11] },
  rock: { tempo: [105, 145], onsetRate: [3.5, 7], subBass: [0.35, 0.55], centroid: [1800, 3400], flatness: [0.15, 0.35], pulseClarity: [0.65, 0.85], roughness: [0.45, 0.75], dynRange: [8, 14] },
  metal: { tempo: [130, 210], onsetRate: [7, 15], subBass: [0.35, 0.55], centroid: [2500, 4800], flatness: [0.25, 0.55], pulseClarity: [0.7, 0.9], roughness: [0.7, 0.98], dynRange: [6, 11] },
  hiphop: { tempo: [65, 85], tempoAlt: [130, 170], onsetRate: [2.5, 6], subBass: [0.5, 0.75], centroid: [1100, 2400], flatness: [0.06, 0.2], pulseClarity: [0.75, 0.92], roughness: [0.2, 0.45], dynRange: [7, 12] },
  reggaeton: { tempo: [88, 102], onsetRate: [4, 7.5], subBass: [0.48, 0.7], centroid: [1300, 2600], flatness: [0.08, 0.22], pulseClarity: [0.82, 0.96], roughness: [0.25, 0.48], dynRange: [6, 10] },
  electronica: { tempo: [120, 132], tempoAlt: [150, 175], onsetRate: [5, 9], subBass: [0.45, 0.7], centroid: [2000, 4500], flatness: [0.1, 0.28], pulseClarity: [0.88, 0.99], roughness: [0.3, 0.65], dynRange: [5, 9] },
  jazz: { tempo: [80, 180], onsetRate: [3, 8.5], subBass: [0.25, 0.45], centroid: [1500, 3000], flatness: [0.05, 0.18], pulseClarity: [0.3, 0.65], roughness: [0.2, 0.5], dynRange: [14, 26], swing: [1.3, 2.2] },
  clasica: { tempo: [50, 160], onsetRate: [1.5, 7], subBass: [0.2, 0.42], centroid: [1100, 2600], flatness: [0.03, 0.14], pulseClarity: [0.25, 0.7], roughness: [0.1, 0.35], dynRange: [18, 35] },
  lofi: { tempo: [68, 90], onsetRate: [2, 4.5], subBass: [0.4, 0.62], centroid: [900, 1900], flatness: [0.12, 0.28], pulseClarity: [0.55, 0.8], roughness: [0.25, 0.48], dynRange: [8, 14], swing: [1.0, 1.7] },
  folk: { tempo: [75, 135], onsetRate: [2.5, 6], subBass: [0.22, 0.42], centroid: [1200, 2500], flatness: [0.06, 0.18], pulseClarity: [0.55, 0.8], roughness: [0.15, 0.38], dynRange: [12, 20] },
};
export const GENRE_RANGES = RANGES;
const STRAIGHT = [0.95, 1.2];

// Peso de cada rasgo, escala (log = se compara en octavas) y σ mínima fuera del rango
const FEATURES = {
  tempo: { w: 1.0, log: true, floor: 0.08 },
  onsetRate: { w: 0.9, floor: 0.8 },
  subBass: { w: 1.1, floor: 0.06 },
  centroid: { w: 0.9, log: true, floor: 0.15 },
  flatness: { w: 0.8, floor: 0.04 },
  pulseClarity: { w: 1.0, floor: 0.07 },
  roughness: { w: 1.1, floor: 0.07 },
  dynRange: { w: 1.2, floor: 2 },
  swing: { w: 0.7, floor: 0.12 },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Pertenencia 0..1: 1 en el centro, 0.7 en los bordes del rango y caída gaussiana afuera. */
function member(x, [lo, hi], { log, floor }) {
  if (log) { x = Math.log2(Math.max(1e-6, x)); lo = Math.log2(lo); hi = Math.log2(hi); }
  const m = (lo + hi) / 2, h = Math.max(1e-6, (hi - lo) / 2);
  if (x >= lo && x <= hi) return 1 - 0.3 * ((x - m) / h) ** 2;
  const d = x < lo ? lo - x : x - hi;
  const s = Math.max(floor, h * 0.5);
  return 0.7 * Math.exp(-0.5 * (d / s) ** 2);
}

/** Pertenencia del tempo, probando doble/mitad y la zona alternativa, con desambiguación. */
function tempoMember(id, t, f) {
  const R = RANGES[id], spec = FEATURES.tempo;
  const onsets = num(f.onsetRate), sub = num(f.subBass ?? f.bass);
  const zone = (bpm) => {
    let v = member(bpm, R.tempo, spec);
    if (R.tempoAlt) {
      let alt = member(bpm, R.tempoAlt, spec);
      // half-time del trap: se cree si hay mucho subgrave y pocos golpes por segundo
      if (id === 'hiphop' && !(sub == null || (sub >= 0.48 && (onsets == null || onsets < 6.5)))) alt *= 0.75;
      v = Math.max(v, alt);
    }
    return v;
  };
  // Golpes por pulso plausibles (0.75..4): penaliza interpretaciones absurdas del tempo
  const plaus = (bpm) => {
    if (onsets == null) return 1;
    const perBeat = onsets / (bpm / 60);
    return perBeat < 0.6 ? 0.75 : perBeat > 6 ? 0.8 : 1;
  };
  let best = zone(t) * plaus(t);
  for (const k of [0.5, 2]) best = Math.max(best, 0.82 * zone(t * k) * plaus(t * k));
  return best;
}

/**
 * Clasifica un vector de rasgos.
 * @param {object} f { tempo|bpm, onsetRate, subBass (o bass), centroid, flatness, pulseClarity, roughness, dynRange, swing }
 * @returns {{ id: string, label: string, confidence: number, scores: Record<string, number> }}
 */
export function classifyGenre(f = {}) {
  f = f || {};
  const tempo = num(f.tempo) || num(f.bpm);
  const vals = {
    onsetRate: num(f.onsetRate), subBass: num(f.subBass) ?? num(f.bass), centroid: num(f.centroid) || null,
    flatness: num(f.flatness), pulseClarity: num(f.pulseClarity), roughness: num(f.roughness), dynRange: num(f.dynRange),
  };
  const swing = num(f.swing);
  const useSwing = swing != null && Math.abs(swing - 1) > 0.04;
  const scores = {};
  let any = false;
  for (const id of GENRE_IDS) {
    const R = RANGES[id];
    let s = 0, w = 0;
    if (tempo && tempo > 0) { s += FEATURES.tempo.w * tempoMember(id, tempo, f); w += FEATURES.tempo.w; }
    for (const k in vals) {
      if (vals[k] == null) continue;
      s += FEATURES[k].w * member(vals[k], R[k], FEATURES[k]);
      w += FEATURES[k].w;
    }
    if (useSwing) { s += FEATURES.swing.w * member(swing, R.swing || STRAIGHT, FEATURES.swing); w += FEATURES.swing.w; }
    if (w) any = true;
    scores[id] = w ? s / w : 0;
  }
  const { id, confidence } = pick(scores, any);
  const rounded = {};
  for (const k of GENRE_IDS) rounded[k] = +scores[k].toFixed(3);
  return { id, label: GENRES[id].label, confidence, scores: rounded };
}

/** Mejor género y confianza (softmax con temperatura baja × margen sobre el segundo). */
function pick(scores, any = true) {
  const ids = GENRE_IDS.slice().sort((a, b) => scores[b] - scores[a]);
  const id = ids[0];
  if (!any) return { id, confidence: 0 };
  const T = 0.05;
  let z = 0;
  for (const k of ids) z += Math.exp((scores[k] - scores[id]) / T);
  const p = 1 / z;
  const conf = clamp(p * clamp(scores[id] / 0.75, 0, 1), 0, 1);
  return { id, confidence: +conf.toFixed(3) };
}

/**
 * Seguimiento en vivo: suaviza los puntajes (EMA, ventana ≈ 8 s) y solo cambia de género si el
 * candidato supera al actual por +0.15 y el actual lleva al menos 4 s.
 */
export class GenreTracker {
  constructor({ window = 8, margin = 0.15, minHold = 4, warmup = 3 } = {}) {
    this.tau = window / 2; // constante de tiempo: la EMA "recuerda" ≈ 2τ = ventana
    this.margin = margin;
    this.minHold = minHold;
    this.warmup = warmup;
    this.reset();
  }

  reset() {
    this.ema = null;
    this.id = null;
    this.held = 0;
    this.heard = 0;
    this.confidence = 0;
  }

  /**
   * @param {object} f rasgos (los de LiveAnalyzer.read() sirven tal cual)
   * @param {number} dtSec segundos desde la última llamada
   * @returns {{ id: string|null, label: string|null, emoji: string|null, confidence: number, changed: boolean, scores: object|null }}
   */
  update(f, dtSec = 1 / 60) {
    const dt = clamp(Number(dtSec) || 0, 0, 1);
    this.held += dt;
    const silent = !f || (num(f.energy) != null && f.energy < 0.03) || (num(f.db) != null && f.db < -55);
    if (!silent) {
      const { scores } = classifyGenre(f);
      if (!this.ema) this.ema = { ...scores };
      else {
        const a = 1 - Math.exp(-dt / this.tau);
        for (const k of GENRE_IDS) this.ema[k] += (scores[k] - this.ema[k]) * a;
      }
      this.heard += dt;
    }
    let changed = false;
    if (this.ema && this.heard >= this.warmup) {
      const best = GENRE_IDS.reduce((a, b) => (this.ema[b] > this.ema[a] ? b : a));
      if (!this.id) { this.id = best; this.held = 0; changed = true; }
      else if (best !== this.id && this.held >= this.minHold && this.ema[best] >= this.ema[this.id] + this.margin) {
        this.id = best; this.held = 0; changed = true;
      }
      this.confidence = pick(this.ema).confidence;
    }
    const g = this.id ? GENRES[this.id] : null;
    return {
      id: this.id, label: g?.label ?? null, emoji: g?.emoji ?? null,
      confidence: this.confidence, changed, scores: this.ema ? { ...this.ema } : null,
    };
  }
}

const ELEMENTS = {
  kpop: ['estrellas', 'ciudad'],
  rock: ['montañas', 'nubes'],
  metal: ['montañas', 'niebla'],
  hiphop: ['ciudad', 'luna'],
  reggaeton: ['sol', 'olas'],
  electronica: ['aurora', 'estrellas'],
  jazz: ['ciudad', 'luna'],
  clasica: ['montañas', 'nubes', 'agua'],
  lofi: ['luna', 'niebla', 'agua'],
  folk: ['campo', 'árboles', 'montañas'],
};
const CAPTIONS = {
  kpop: ['Se encienden las luces del escenario.', 'Cada pulso corta el aire en facetas.', 'Destellos en cada agudo.', 'Y el coro estalla en neón.'],
  rock: ['La guitarra raja el lienzo.', 'Golpes en diagonal, sin pedir permiso.', 'La batería empuja ondas de choque.', 'Queda el eco de los amplificadores.'],
  metal: ['La distorsión llena todo de espinas.', 'El doble bombo hace vibrar la placa.', 'Fracturas de plata y verde ácido.', 'Un último acorde que lo rompe todo.'],
  hiphop: ['El 808 mueve el suelo.', 'Bloques pesados, uno sobre otro.', 'Los hi-hats saltan como chispas.', 'Púrpura y oro hasta el final.'],
  reggaeton: ['El dembow empieza a balancear.', 'Curvas que van y vuelven.', 'Óvalos que laten con la cadera.', 'Coral y turquesa hasta que amanece.'],
  electronica: ['La máquina marca el pulso.', 'La arena dibuja simetrías.', 'Anillos que se abren con cada bombo.', 'Rejillas de luz sobre la oscuridad.'],
  jazz: ['Un acorde con más notas de las que se esperan.', 'La melodía se enrosca y se suelta.', 'Las disonancias enredan las curvas.', 'Swing hasta la última mancha.'],
  clasica: ['La orquesta respira despacio.', 'Arcos armónicos cruzan el cielo.', 'Veladura sobre veladura.', 'Y el silencio también se pinta.'],
  lofi: ['Una cinta gastada y lluvia en la ventana.', 'Trazos lentos, un poco temblorosos.', 'El grano del vinilo se posa en todo.', 'Lavanda y terracota para descansar.'],
  folk: ['Cuerdas de madera, rasgueo de ida y vuelta.', 'Vetas que crecen como un árbol.', 'Formas redondas y abiertas.', 'Oliva y mostaza al caer la tarde.'],
};

/** Dirección de arte (para el pintor) que corresponde a un género. */
export function genreDirection(id) {
  const g = GENRES[id] || GENRES.clasica;
  const lines = CAPTIONS[g.id];
  return {
    genre: g.id,
    movement: g.paint,
    style: g.paint,
    palette: g.palette.slice(),
    turbulence: +clamp(0.25 + g.brush.jitter * 0.5 + (g.brush.speed - 1) * 0.25, 0.1, 1).toFixed(2),
    elements: ELEMENTS[g.id].slice(),
    title: `${g.label} en vivo`,
    captions: lines.map((text, i) => ({ at: i / lines.length, text })),
  };
}
