// Formatos de grabación: MP4 si el navegador puede (iPhone, Chrome reciente) y, si no, WebM.
// Sin dependencias del DOM: la elección recibe la función `isSupported` y se prueba en Node.

export const VIDEO_TYPES = [
  ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'mp4'],
  ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9,opus', 'webm'],
  ['video/webm;codecs=vp8,opus', 'webm'],
  ['video/webm', 'webm'],
];

/** → [mime, ext] del mejor formato soportado, o ['', 'webm'] si el navegador decide solo. */
export function pickVideoType(isSupported) {
  if (typeof isSupported !== 'function') return ['', 'webm'];
  for (const [mime, ext] of VIDEO_TYPES) {
    try { if (isSupported(mime)) return [mime, ext]; } catch { /* siguiente */ }
  }
  return ['', 'webm'];
}

/** Extensión real a partir del tipo que devolvió MediaRecorder (puede diferir del pedido). */
export function extOfMime(mime, fallback = 'webm') {
  const m = String(mime || '').toLowerCase();
  if (m.includes('mp4') || m.includes('quicktime')) return 'mp4';
  if (m.includes('webm')) return 'webm';
  if (m.includes('ogg')) return 'ogg';
  return fallback;
}

/** ¿Puede este navegador grabar video del lienzo? */
export function canRecordVideo(env = globalThis) {
  return typeof env.MediaRecorder === 'function'
    && typeof env.HTMLCanvasElement !== 'undefined'
    && typeof env.HTMLCanvasElement.prototype.captureStream === 'function';
}
