// Presets del óleo por emoción. Los colores, el contraste, la carga de empaste y la viñeta
// salen tal cual de direccion-arte.json (la fuente de verdad del diseño); acá se traducen
// las indicaciones en texto (dirección de luz, composición, tipo de pincelada) a números.
import ARTE from './direccion-arte.json';

const hex = (h) => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

// light: vector hacia la luz en coordenadas de imagen (x → derecha, y ↓ abajo)
// focus: punto focal normalizado; radius: alcance de la luz (en anchos del lado corto)
// shadow: fracción del cuadro en sombra (regla de oro: ~60%)
// flow: campo de pinceladas; contour: cuánto siguen las formas (0..1)
// brush: size (escala del pincel), len (largo relativo), bristle (marca de cerdas 0..1),
//        dry (pincel seco que se corta al final), alpha (opacidad), wet (mezcla húmeda),
//        jitter (temblor), knife (espátula), dots (toques puntuales 0..1), drip (chorreado)
// weave: tela visible en sombras; grade: tinte de sombras / luces
const SHAPE = {
  alegria: {
    scene: 'pleno-aire', focus: [0.7, 0.2], radius: 0.36, hardness: 0.55, impastoTop: 0.05, shadow: 0.48, light: [0.62, -0.78],
    brushNear: { size: 0.7, far: 1.05, within: 0.5 },
    flow: 'radial', contour: 0.35,
    brush: { size: 0.85, len: 0.5, bristle: 0.8, dry: 0.3, alpha: 0.93, wet: 0.16, jitter: 0.1, comma: true },
    weave: 0.12, grade: { shadow: [1.0, 0.96, 0.9], light: [1.05, 1.0, 0.9] }, styleLabel: 'Impresionismo a pleno aire',
  },
  tristeza: {
    scene: 'lluvia', focus: [0.22, 0.7], radius: 0.24, accentFrac: 0.015, lightGamma: 1.5, hardness: 0.3, shadow: 0.7, light: [-0.95, 0.15],
    flow: 'vertical', contour: 0.2,
    brush: { size: 1.0, len: 1.5, bristle: 0.55, dry: 0.45, alpha: 0.62, wet: 0.32, jitter: 0.04, drip: 0.5 },
    weave: 0.2, grade: { shadow: [0.9, 0.96, 1.08], light: [1.06, 1.0, 0.92] }, styleLabel: 'Tenebrismo suavizado',
  },
  incertidumbre: {
    scene: 'niebla', focus: [0.64, 0.42], radius: 0.6, hardness: 0.1, shadow: 0.55, light: [0.2, -0.6],
    flow: 'remolino', contour: 0.15,
    brush: { size: 1.25, len: 0.9, bristle: 0.35, dry: 0.75, alpha: 0.5, wet: 0.42, jitter: 0.06, scumble: true },
    weave: 0.2, grade: { shadow: [0.98, 0.97, 1.03], light: [1.02, 1.0, 0.98] }, styleLabel: 'Tonalismo · sfumato',
  },
  miedo: {
    scene: 'vela', focus: [0.5, 0.56], radius: 0.11, accentFrac: 0.008, lightGamma: 3.6, rampOverride: { 2: '#2A160E', 3: '#5E3C1E' }, hardness: 0.9, shadow: 0.85, light: [0.0, 0.9],
    flow: 'espiral-in', contour: 0.55,
    brush: { size: 0.85, len: 0.7, bristle: 0.9, dry: 0.4, alpha: 0.9, wet: 0.14, jitter: 0.22, scratch: true },
    weave: 0.08, grade: { shadow: [0.95, 0.9, 0.88], light: [1.08, 0.98, 0.84] }, styleLabel: 'Tenebrismo a la luz de una vela',
  },
  ira: {
    scene: 'fuego', focus: [0.5, 0.74], radius: 0.38, hardness: 0.85, shadow: 0.6, light: [0.0, 1.0],
    flow: 'diagonales', contour: 0.15,
    brush: { size: 1.25, len: 1.05, bristle: 0.25, dry: 0.2, alpha: 0.95, wet: 0.12, jitter: 0.22, knife: true, rot: 18, lenVar: [0.6, 1.6], sparks: 34 },
    weave: 0.1, grade: { shadow: [1.04, 0.92, 0.88], light: [1.08, 1.0, 0.86] }, styleLabel: 'Expresionismo · romanticismo de incendios',
  },
  calma: {
    scene: 'marina', focus: [0.5, 0.66], radius: 0.34, hardness: 0.6, glowWarm: 0.85, accentFrac: 0.02, shadow: 0.55, light: [0.0, 0.35],
    flow: 'horizontal', contour: 0.1,
    brush: { size: 0.9, len: 2.2, bristle: 0.45, dry: 0.08, alpha: 0.86, wet: 0.5, jitter: 0.02, sweep: true },
    weave: 0.12, grade: { shadow: [0.96, 1.0, 1.02], light: [1.1, 1.0, 0.88] }, styleLabel: 'Luminismo · marina al atardecer',
  },
  nostalgia: {
    scene: 'interior', focus: [0.78, 0.3], radius: 0.42, hardness: 0.4, shadow: 0.62, light: [0.95, -0.25],
    dust: { n: [20, 40], color: '#E8C79A', alpha: 0.3 },
    flow: 'luz-diagonal', contour: 0.2,
    brush: { size: 1.0, len: 0.85, bristle: 0.7, dry: 0.55, alpha: 0.85, wet: 0.24, jitter: 0.06 },
    weave: 0.14, crack: 0.5, yellow: 0.5, grade: { shadow: [1.02, 0.97, 0.9], light: [1.06, 1.0, 0.86] }, styleLabel: 'Intimismo · interior al atardecer',
  },
  euforia: {
    scene: 'estallido', focus: [0.5, 0.44], radius: 0.28, hardness: 0.82, shadow: 0.45, lightGamma: 1.5, accentFrac: 0.045, radial: [0.7, 1.3], light: [0.0, -0.4],
    rampStops: [0, 0.22, 0.48, 0.62, 1],
    flow: 'espiral-out', contour: 0.1,
    brush: { size: 1.05, len: 1.25, bristle: 0.45, dry: 0.25, alpha: 0.93, wet: 0.12, jitter: 0.1, splash: 0.18 },
    weave: 0.1, grade: { shadow: [1.04, 0.94, 1.04], light: [1.05, 1.0, 0.92] }, styleLabel: 'Fauvismo gestual',
  },
  misterio: {
    scene: 'nocturno', focus: [0.5, 0.2], radius: 0.24, accentFrac: 0.015, lightGamma: 1.6, hardness: 0.6, shadow: 0.72, light: [0.0, -1.0],
    flow: 'remolino-amplio', contour: 0.3,
    brush: { size: 0.8, len: 0.45, bristle: 0.6, dry: 0.3, alpha: 0.9, wet: 0.14, jitter: 0.05, dots: 0.45 },
    weave: 0.12, grade: { shadow: [0.92, 0.95, 1.08], light: [1.06, 1.0, 0.9] }, styleLabel: 'Nocturno romántico',
  },
  amor: {
    scene: 'abrazo', focus: [0.5, 0.3], radius: 0.3, hardness: 0.35, shadow: 0.6, light: [-0.9, -0.3],
    flow: 'convergen', contour: 0.5,
    brush: { size: 1.0, len: 0.75, bristle: 0.45, dry: 0.2, alpha: 0.82, wet: 0.34, jitter: 0.04, round: true },
    weave: 0.12, grade: { shadow: [1.03, 0.95, 0.96], light: [1.05, 0.99, 0.94] }, styleLabel: 'Retrato barroco de luz suave',
  },
};

export const OIL_IDS = Object.keys(SHAPE);

/** Preset completo para una emoción (forma + datos del JSON del diseñador). */
export function oilPreset(id) {
  const shape = SHAPE[id] || SHAPE.tristeza;
  const art = (ARTE.emociones || {})[id] || (ARTE.emociones || {}).tristeza;
  const pal = art.paleta.map(hex);
  const accent = hex(art.acento);
  let ai = art.paleta.findIndex((h) => h.toLowerCase() === art.acento.toLowerCase());
  if (ai < 0) ai = pal.length - 1;
  // rampa de valor (sombra → luz) sin el acento; si el acento no es el último, el sexto color
  // queda como "contracolor" (cielo azul de la alegría, verde frío de la nostalgia)
  const ramp = pal.slice(0, ai);
  for (const [k, h] of Object.entries(shape.rampOverride || {})) if (ramp[k]) ramp[k] = hex(h);
  const counter = ai < pal.length - 1 ? pal[ai + 1] : null;
  return {
    id, ...shape, ramp, accent, counter,
    contrast: art.contraste ?? 0.6,
    impasto: art.pincelada?.carga_empaste ?? 0.5,
    vignette: art.vineta ?? 0.4,
    reference: art.referencia || '',
  };
}
