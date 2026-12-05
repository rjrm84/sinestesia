// Service worker: la app funciona sin conexión (salvo las llamadas a la IA).
const CACHE = 'sinestesia-v8'; // súbelo en cada versión publicada
// Instrumentos grabados: caché aparte que sobrevive a las versiones de la app (las rutas llevan la
// versión del paquete, samples/v1/..., así que un paquete nuevo usa URLs nuevas). También guarda las
// muestras de respaldo FluidR3 (gleitz.github.io) para que suenen sin conexión.
const SAMPLES = 'sinestesia-samples-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== SAMPLES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const fonts = url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com');
  const soundfont = url.hostname === 'gleitz.github.io';
  if ((sameOrigin && url.pathname.includes('/samples/')) || soundfont) {
    // Muestras de audio: caché primero, para siempre (se bajan una vez por instrumento y nota)
    e.respondWith(
      caches.open(SAMPLES).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) c.put(req, res.clone());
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
