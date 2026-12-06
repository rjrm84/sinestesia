// Cliente del servidor de Sinestesia (Cloudflare Worker, carpeta server/).
// Es opcional: si la app se compila sin VITE_API_BASE, todo lo de aquí queda inactivo y
// Sinestesia funciona exactamente igual que sin servidor.

export const API_BASE = String(import.meta.env?.VITE_API_BASE || '').replace(/\/+$/, '');
export const apiEnabled = () => !!API_BASE;

const LICENSE_KEY = 'sinestesia.license';
export const license = {
  get() { try { const t = localStorage.getItem(LICENSE_KEY) || ''; return /^[a-f0-9]{48}$/.test(t) ? t : ''; } catch { return ''; } },
  set(t) { try { if (/^[a-f0-9]{48}$/.test(t)) localStorage.setItem(LICENSE_KEY, t); } catch { /* modo privado */ } },
  clear() { try { localStorage.removeItem(LICENSE_KEY); } catch { /* nada */ } },
};

/** URL absoluta de un recurso del servidor (p. ej. /api/img/g/1.jpg). */
export const apiUrl = (path) => `${API_BASE}${path}`;

async function call(path, { method = 'GET', body, timeoutMs = 15000 } = {}) {
  if (!API_BASE) throw new Error('El servidor no está configurado.');
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  const lic = license.get();
  if (lic) headers['x-sinestesia-license'] = lic;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(apiUrl(path), { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data?.error || `El servidor respondió ${res.status}.`), { status: res.status });
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('El servidor tardó demasiado. Probá de nuevo en un momento.', { cause: err });
    if (err instanceof TypeError) throw new Error('No pude conectar con el servidor de Sinestesia.', { cause: err });
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

let healthPromise;
/** Qué ofrece el servidor: { ai, pro, gallery }. Sin servidor o sin red, todo en false. */
export function health() {
  if (!API_BASE) return Promise.resolve({ ok: false, ai: false, pro: false, gallery: false });
  healthPromise ||= call('/api/health', { timeoutMs: 6000 }).catch(() => ({ ok: false, ai: false, pro: false, gallery: false }));
  return healthPromise;
}

/** ¿La licencia guardada sigue activa? (si el servidor no responde, se confía en la guardada) */
export async function proActive() {
  if (!API_BASE || !license.get()) return false;
  try { return !!(await call('/api/pro/status', { timeoutMs: 6000 })).pro; } catch { return true; }
}

export const api = {
  gallery: (before) => call(`/api/gallery${before ? `?before=${encodeURIComponent(before)}` : ''}`),
  publish: (item) => call('/api/gallery', { method: 'POST', body: item, timeoutMs: 30000 }),
  vote: (id, kind) => call(`/api/gallery/${encodeURIComponent(id)}/${kind === 'report' ? 'report' : 'like'}`, { method: 'POST' }),
  checkout: (returnPath) => call('/api/checkout', { method: 'POST', body: { returnPath } }),
  claim: (sessionId) => call(`/api/pro/claim?session_id=${encodeURIComponent(sessionId)}`),
};

/** JPEG para publicar: ancho fijo, calidad que baja hasta caber en el límite del servidor. */
export function publishImage(canvas, width = 640, maxBytes = 380 * 1024) {
  const k = Math.min(1, width / canvas.width);
  const c = document.createElement('canvas');
  c.width = Math.round(canvas.width * k);
  c.height = Math.round(canvas.height * k);
  c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
  for (const q of [0.85, 0.75, 0.62, 0.5, 0.4]) {
    const url = c.toDataURL('image/jpeg', q);
    if ((url.length - 23) * 0.75 <= maxBytes) return url;
  }
  return c.toDataURL('image/jpeg', 0.3);
}
