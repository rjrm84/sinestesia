// Mensajes de error amables (español rioplatense) y utilidades puras, sin DOM: se pueden probar en Node.

/** Nunca dejamos pasar una clave de API a la pantalla ni a la consola. */
export function redact(text) {
  return String(text ?? '').replace(/sk-ant-[\w-]+/g, 'sk-ant-…');
}

/** Micrófono: qué pasó y qué hacer (según el nombre del error de getUserMedia). */
export function micErrorMessage(err) {
  const n = err?.name;
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') {
    return 'no me diste permiso para usar el micrófono. Tocá el candado de la barra de direcciones, activá «Micrófono» y volvé a probar. Mientras tanto podés usar los otros modos.';
  }
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return 'no encontré ningún micrófono. Conectá uno y volvé a probar.';
  if (n === 'NotReadableError' || n === 'TrackStartError') return 'otra aplicación está usando el micrófono. Cerrala y volvé a probar.';
  if (n === 'AbortError') return 'el micrófono se cortó al arrancar. Volvé a probar.';
  return redact(err?.message || err || 'error desconocido');
}

/** Texto para un error cualquiera, sin tecnicismos y sin claves. */
export function friendlyError(err, { online = true } = {}) {
  const raw = redact(err?.message || err || '');
  const name = err?.name;
  if (name === 'EncodingError' || /decode/i.test(raw) || /unable to decode/i.test(raw)) {
    return 'No pude leer ese archivo de audio. Probá con un MP3, WAV u OGG.';
  }
  if (name === 'QuotaExceededError') return 'Se llenó el espacio de este dispositivo. Borrá algo de tu galería y volvé a probar.';
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(raw)) {
    return online ? 'No pude descargar un recurso. Reintentá en un ratito.' : 'Estás sin conexión: lo que ya cargó sigue andando.';
  }
  return 'Algo no salió como esperaba, pero la app sigue andando. Probá de nuevo.';
}

/** Errores de fondo que no le sirven a nadie: extensiones, observadores, cancelaciones. */
export function shouldIgnoreError(e) {
  const msg = String(e?.message ?? e?.reason?.message ?? e?.reason ?? '');
  const name = e?.reason?.name ?? e?.error?.name ?? e?.name;
  if (/ResizeObserver loop/i.test(msg)) return true;
  if (name === 'AbortError' || name === 'NotAllowedError') return true; // cancelar el menú de compartir, play() sin gesto
  if (msg === 'Script error.' && !e?.filename) return true; // scripts de terceros / extensiones
  if (/^chrome-extension:|^moz-extension:/.test(String(e?.filename ?? ''))) return true;
  return false;
}

/** Evita llenar la pantalla: deja pasar como mucho `max` avisos por ventana de `windowMs`. */
export function makeLimiter(max = 3, windowMs = 10000, now = () => Date.now()) {
  const stamps = [];
  return () => {
    const t = now();
    while (stamps.length && t - stamps[0] > windowMs) stamps.shift();
    if (stamps.length >= max) return false;
    stamps.push(t);
    return true;
  };
}
