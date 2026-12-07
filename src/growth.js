// Crecimiento: retos por enlace, reto del día y galería personal (en este dispositivo).
//
// Enlace de reto (todo opcional):
//   ?modo=emocion&emocion=tristeza&epoca=barroco&intensidad=0.8&duracion=45&formato=v
//   ?modo=cuadro&obra=la-noche-estrellada&epoca=postimpresionismo
//   ?modo=musica&pieza=bach
//   ?modo=vivo
//   &de=Nombre (quién manda el reto; se muestra en «Tocá para empezar»)

const BASE = () => `${location.origin}${location.pathname}`;
export const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const MODES = { emocion: 'tab-emotion', musica: 'tab-music', cuadro: 'tab-paint', vivo: 'tab-live', meditar: 'tab-medit', clima: 'tab-clima' };
export const tabForMode = (m) => MODES[m];

/** Lee el reto de la URL actual. */
export function readChallenge(search = location.search) {
  const p = new URLSearchParams(search);
  const mode = p.get('modo');
  if (!mode || !MODES[mode]) return null;
  const num = (k, lo, hi) => { const v = Number(p.get(k)); return Number.isFinite(v) && p.has(k) ? Math.max(lo, Math.min(hi, v)) : undefined; };
  return {
    mode,
    emotion: p.get('emocion') || undefined,
    movement: p.get('epoca') || undefined,
    intensity: num('intensidad', 0.3, 1),
    seconds: num('duracion', 10, 60),
    format: ['h', 'v', 's'].includes(p.get('formato')) ? p.get('formato') : undefined,
    art: p.get('obra') || undefined,
    piece: p.get('pieza') || undefined,
    from: (p.get('de') || '').replace(/[<>]/g, '').trim().slice(0, 28) || undefined,
  };
}

/** Construye un enlace de reto. */
export function challengeUrl(c) {
  const p = new URLSearchParams();
  p.set('modo', c.mode);
  if (c.emotion) p.set('emocion', c.emotion);
  if (c.movement) p.set('epoca', c.movement);
  if (c.intensity != null) p.set('intensidad', String(Math.round(c.intensity * 100) / 100));
  if (c.seconds) p.set('duracion', String(c.seconds));
  if (c.format) p.set('formato', c.format);
  if (c.art) p.set('obra', c.art);
  if (c.piece) p.set('pieza', c.piece);
  if (c.from) p.set('de', c.from);
  return `${BASE()}?${p.toString()}`;
}

/** Reto del día: el mismo para todo el mundo ese día (sirve para publicar a diario). */
export function dailyChallenge({ EMOTION_IDS, MOVEMENT_IDS, PAINTINGS }, date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const pick = (arr, salt) => arr[(day * 7 + salt * 13) % arr.length];
  // Alterna: días pares, una emoción en una época; impares, un cuadro que canta
  if (day % 2 === 0) {
    return { mode: 'emocion', emotion: pick(EMOTION_IDS, 1), movement: pick(MOVEMENT_IDS, 2), intensity: 0.85, format: 'v' };
  }
  const art = pick(PAINTINGS, 3);
  return { mode: 'cuadro', art: slug(art.title), movement: art.movement, format: 'v' };
}

/** Comparte un enlace (hoja nativa en móvil; si no, copia al portapapeles). */
export async function shareLink({ url, title, text }) {
  if (navigator.share) {
    try { await navigator.share({ url, title, text }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}

// ---------------------------------------------------------------- galería personal

const KEY = 'sinestesia.gallery';
const MAX = 24;

function thumb(canvas, width = 240) {
  const k = width / canvas.width;
  const c = document.createElement('canvas');
  c.width = width; c.height = Math.round(canvas.height * k);
  c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}

export const gallery = {
  list() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } },
  add({ canvas, title, mode, url }) {
    const items = this.list();
    items.unshift({ id: Date.now().toString(36), title: String(title || 'Sin título').slice(0, 80), mode, url, thumb: thumb(canvas), date: new Date().toISOString() });
    for (let n = items.length; n > 0; n--) {
      try { localStorage.setItem(KEY, JSON.stringify(items.slice(0, Math.min(MAX, n)))); return true; } catch { /* sin espacio: guarda menos */ }
    }
    return false;
  },
  remove(id) { try { localStorage.setItem(KEY, JSON.stringify(this.list().filter((x) => x.id !== id))); } catch { /* nada */ } },
};

// ---------------------------------------------------------------- accesos directos (?modo= solo)

/**
 * ¿La URL trae solo ?modo=… (un acceso directo del manifest o de la app de Android), sin reto?
 * Devuelve el modo o null. `source` (marca de la TWA) no cuenta como parámetro del reto.
 * Un acceso directo abre la pestaña y nada más: sin «Tocá para empezar», sin audio y sin micrófono.
 */
export function bareMode(search = location.search) {
  const p = new URLSearchParams(search);
  p.delete('source');
  const mode = p.get('modo');
  if (!mode || !MODES[mode]) return null;
  return [...p.keys()].every((k) => k === 'modo') ? mode : null;
}

// ---------------------------------------------------------------- galería de la comunidad (en este dispositivo)

const TERMS_KEY = 'sinestesia.terms';
const HIDDEN_KEY = 'sinestesia.hidden';
const HIDDEN_MAX = 500;

/** Aceptación de los términos antes de publicar por primera vez. */
export const terms = {
  accepted() { try { return !!localStorage.getItem(TERMS_KEY); } catch { return false; } },
  accept() { try { localStorage.setItem(TERMS_KEY, new Date().toISOString()); } catch { /* sin almacenamiento: se volverá a preguntar */ } },
};

/** Obras de la comunidad que la persona ocultó (solo en este dispositivo). */
export const hiddenWorks = {
  list() { try { const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } },
  has(id) { return this.list().includes(String(id)); },
  add(id) {
    const ids = this.list().filter((x) => x !== String(id));
    ids.unshift(String(id));
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids.slice(0, HIDDEN_MAX))); } catch { /* nada */ }
  },
};
