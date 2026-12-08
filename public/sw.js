// Service worker: la app funciona sin conexión (salvo las llamadas a la IA).
const CACHE = 'sinestesia-v10'; // súbelo en cada versión publicada
// Instrumentos grabados: caché aparte que sobrevive a las versiones de la app (las rutas llevan la
// versión del paquete, samples/v1/..., así que un paquete nuevo usa URLs nuevas). También guarda las
// muestras de respaldo FluidR3 (gleitz.github.io) para que suenen sin conexión. Con límite LRU:
// el paquete entero pesa más de lo que conviene guardar en un celular.
const SAMPLES = 'sinestesia-samples-v1';
const SAMPLES_MAX_ENTRIES = 600;
const SAMPLES_MAX_BYTES = 40 * 1024 * 1024;
const SAMPLE_GUESS_BYTES = 48 * 1024; // si la respuesta no trae Content-Length
// Obras de la galería (public/art): no cambian entre versiones, así que viven en su propia caché
// y no se vuelven a bajar en cada deploy.
const ART = 'sinestesia-art-v1';
const KEEP = new Set([CACHE, SAMPLES, ART]);
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];

/** Precarga tolerante: lo que falla se avisa en consola (no se traga) y el resto queda en caché. */
async function precache(name, urls, label) {
  const c = await caches.open(name);
  const res = await Promise.allSettled(urls.map((u) => c.add(u)));
  const failed = urls.filter((_, i) => res[i].status === 'rejected');
  if (failed.length) console.warn(`[sw] no pude precargar ${failed.length}/${urls.length} ${label}:`, failed, res.find((r) => r.status === 'rejected').reason);
  return failed;
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache(CACHE, SHELL, 'archivos base').then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k))))
      .then(() => trimSamples())
      .then(() => self.clients.claim()),
  );
});

// ---- LRU de muestras: cada uso la pasa al final; al llenarse se borran las más viejas ----
const sizeOf = (res) => Number(res?.headers.get('content-length')) || SAMPLE_GUESS_BYTES;
let trimTimer = 0;
function scheduleTrim() {
  clearTimeout(trimTimer);
  trimTimer = setTimeout(() => { trimSamples().catch((err) => console.warn('[sw] no pude recortar la caché de muestras:', err)); }, 3000);
}
async function trimSamples() {
  const c = await caches.open(SAMPLES);
  const keys = await c.keys(); // en orden de inserción: la primera es la usada hace más tiempo
  let bytes = 0;
  let keepFrom = 0;
  for (let i = keys.length - 1; i >= 0; i--) {
    bytes += sizeOf(await c.match(keys[i]));
    if (keys.length - i > SAMPLES_MAX_ENTRIES || bytes > SAMPLES_MAX_BYTES) { keepFrom = i + 1; break; }
  }
  await Promise.all(keys.slice(0, keepFrom).map((k) => c.delete(k)));
}
async function sampleFirst(req) {
  const c = await caches.open(SAMPLES);
  const hit = await c.match(req);
  if (hit) {
    // «tocar» la entrada: se vuelve a guardar al final de la lista (orden LRU)
    const copy = hit.clone();
    c.delete(req).then(() => c.put(req, copy)).catch(() => {});
    return hit;
  }
  const res = await fetch(req);
  if (res.ok) { await c.put(req, res.clone()).catch((err) => console.warn('[sw] no pude guardar la muestra:', err)); scheduleTrim(); }
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const fonts = url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com');
  const soundfont = url.hostname === 'gleitz.github.io';
  if ((sameOrigin && url.pathname.includes('/samples/')) || soundfont) {
    // Muestras de audio: caché primero, para siempre (se bajan una vez por instrumento y nota)
    e.respondWith(sampleFirst(req));
    return;
  }
  if (sameOrigin && url.pathname.includes('/art/')) {
    // Obras de la galería: caché persistente (sobrevive a los deploys), caché primero
    e.respondWith(
      caches.open(ART).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) c.put(req, res.clone()).catch((err) => console.warn('[sw] no pude guardar la obra:', err));
        return res;
      }))),
    );
    return;
  }
  if (!sameOrigin && !fonts) return; // la API de Claude nunca pasa por la caché

  if (req.mode === 'navigate') {
    // Red primero para tener siempre la última versión
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); }
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || offlinePage())),
    );
    return;
  }
  // Recursos con hash y fuentes: caché primero
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })),
  );
});

// Sin red y sin nada en caché (primera visita sin conexión): una página mínima en vez del error del navegador.
function offlinePage() {
  const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>Sinestesia · sin conexión</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#14100c;color:#f2e9da;font:18px/1.5 system-ui,sans-serif;text-align:center;padding:24px">'
    + '<main><h1 style="font-weight:500">Sin conexión</h1><p>Abrí Sinestesia una vez con internet y después anda también sin conexión.</p>'
    + '<p><a style="color:#ecc883" href="./">Reintentar</a></p></main>';
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
