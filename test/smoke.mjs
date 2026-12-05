// Prueba de humo en Chrome real (headless) sobre `vite preview`:
//   · carga sin errores y el cuadro se pinta solo
//   · tocar una emoción arranca la música y la pintura
//   · la línea de épocas (1300 → 2026) cambia la música y los enlaces de reto la recuerdan
//   · sin conexión: aviso, y la app abre desde el service worker
//   · muestras que no cargan: sigue sonando con la orquesta liviana
//   · micrófono denegado, navegador sin grabador de video, error inesperado: mensajes amables, sin romperse
// Uso: npm run test:smoke   (CHROME_PATH=/ruta/a/chrome si no está en /usr/bin/google-chrome)
//      SHOTS_DIR=/ruta  guarda capturas a 390×844.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = Number(process.env.SMOKE_PORT || 4179);
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = process.env.SHOTS_DIR;
const CHROME = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);
if (!CHROME) { console.error('No encuentro Chrome. Definí CHROME_PATH.'); process.exit(2); }
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push([name, true]); console.log(`  ✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) { results.push([name, false, e]); console.log(`  ✗ ${name}\n      ${String(e.message || e).split('\n').join('\n      ')}`); }
}
function assert(c, msg) { if (!c) throw new Error(msg); }

// ---- servidor
// node directo (sin npx): así al terminar se mata el servidor de verdad y no queda ningún proceso huérfano
const VITE_BIN = new URL('../node_modules/vite/bin/vite.js', import.meta.url).pathname;
const server = spawn(process.execPath, [VITE_BIN, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });
async function waitServer() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(BASE); if (r.ok) return; } catch { /* todavía no */ }
    await sleep(250);
  }
  throw new Error(`vite preview no arrancó:\n${serverLog}`);
}
const stopServer = () => { try { server.kill('SIGTERM'); } catch { /* ya */ } };
process.on('exit', stopServer);
process.on('SIGINT', () => { stopServer(); process.exit(130); });

// ---- helpers de página
const local = (u) => u.startsWith(BASE);
function watch(page, bucket, { ignore = () => false } = {}) {
  page.on('pageerror', (e) => { if (!ignore(e.message)) bucket.push(`pageerror: ${e.message}`); });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = m.location()?.url || '';
    if (/Failed to load resource/.test(m.text()) && !local(url)) return; // los recursos externos los cortamos a propósito
    if (!ignore(m.text())) bucket.push(`console.error: ${m.text()}`);
  });
}
async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-AR', serviceWorkers: 'allow', ...opts });
  // Determinista: nada sale a internet (fuentes, muestras de respaldo); solo el servidor local
  await ctx.route('**/*', (route) => (local(route.request().url()) || route.request().url().startsWith('data:') || route.request().url().startsWith('blob:') ? route.continue() : route.abort()));
  return ctx;
}
/** Cantidad de colores distintos y brillo medio del lienzo: un lienzo vacío o uniforme no pasa. */
const canvasStats = (page, sel = '#emo-canvas') => page.evaluate((s) => {
  const c = document.querySelector(s);
  const g = c.getContext('2d');
  const { data } = g.getImageData(0, 0, c.width, c.height);
  const seen = new Set(); let sum = 0; let painted = 0; const step = 4 * 97;
  for (let i = 0; i < data.length; i += step) {
    seen.add(`${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`);
    sum += data[i] + data[i + 1] + data[i + 2];
    if (data[i + 3] > 0) painted++;
  }
  return { colors: seen.size, mean: sum / (data.length / step) / 3, painted: painted / (data.length / step) };
}, sel);
const shot = (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });
const chip = (page, label) => page.locator('button.emo', { hasText: label });

await waitServer();
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] });
console.log(`Chrome: ${await browser.version()} · ${BASE}`);

try {
  // 1) carga + pintura sola + tocar emoción
  {
    const errors = [];
    const ctx = await newContext(browser);
    const page = await ctx.newPage();
    watch(page, errors);
    await step('carga la portada con el título y los chips de las 10 emociones', async () => {
      await page.goto(BASE, { waitUntil: 'load' });
      assert((await page.title()).includes('Sinestesia'), 'título');
      assert((await page.locator('button.emo').count()) === 10, 'deberían ser 10 chips');
    });
    await step('el cuadro se pinta solo y no está vacío a los pocos segundos', async () => {
      await page.waitForTimeout(3500);
      const s = await canvasStats(page);
      assert(s.colors >= 12 && s.painted > 0.9, `lienzo casi vacío: ${JSON.stringify(s)}`);
    });
    await step('tocar «Miedo» arranca el sonido y la pintura (body.playing)', async () => {
      await chip(page, 'Miedo').tap();
      await page.waitForSelector('body.playing', { timeout: 15000 });
      await page.waitForTimeout(2500);
      const s = await canvasStats(page);
      assert(s.colors >= 12, `lienzo vacío al sonar: ${JSON.stringify(s)}`);
      assert(await page.evaluate(() => document.getElementById('emo-stop').hidden === false), 'falta el botón Detener');
    });
    await step('detener deja las descargas (PNG) y la app sigue viva', async () => {
      await page.locator('#emo-stop').tap();
      await page.waitForFunction(() => document.querySelectorAll('#emo-downloads .dl').length >= 1, null, { timeout: 15000 });
      assert(await page.evaluate(() => !document.body.classList.contains('playing')), 'sigue en modo playing');
    });
    await step('una segunda corrida con otra emoción anda (limpieza entre corridas)', async () => {
      await chip(page, 'Calma').tap();
      await page.waitForSelector('body.playing', { timeout: 15000 });
      await page.waitForTimeout(1200);
      await page.locator('#emo-stop').tap();
      await page.waitForFunction(() => !document.body.classList.contains('playing'), null, { timeout: 15000 });
    });
    await step('línea de épocas: Automático + 9 épocas (1300 → 2026); Electrónica suena y pinta', async () => {
      assert((await page.locator('#emo-eras button.era').count()) === 10, 'deberían ser 10 chips de época');
      assert(await page.evaluate(() => document.querySelector('#emo-eras [data-era=""]').getAttribute('aria-checked') === 'true'), 'Automático debería arrancar elegido');
      await page.locator('#emo-eras [data-era="electronica"]').tap();
      assert(await page.evaluate(() => document.getElementById('emo-movement').value === 'electronica'), 'el chip no cambió la época');
      assert(/Electrónica/.test(await page.locator('#emo-notes').innerText()), 'la tarjeta no muestra la época');
      await chip(page, 'Alegría').tap();
      await page.waitForSelector('body.playing', { timeout: 15000 });
      await page.waitForTimeout(2000);
      const s = await canvasStats(page);
      assert(s.colors >= 8, `lienzo vacío con época: ${JSON.stringify(s)}`);
      await page.locator('#emo-stop').tap();
      await page.waitForFunction(() => !document.body.classList.contains('playing'), null, { timeout: 15000 });
    });
    await step('un enlace de reto con ?epoca=jazz (y uno viejo con ?epoca=barroco) elige la época', async () => {
      await page.goto(`${BASE}?modo=emocion&emocion=tristeza&epoca=jazz`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('emo-movement').value === 'jazz', null, { timeout: 5000 });
      assert(await page.evaluate(() => document.querySelector('#emo-eras [data-era="jazz"]').getAttribute('aria-checked') === 'true'), 'chip de jazz sin marcar');
      await page.goto(`${BASE}?modo=emocion&emocion=tristeza&epoca=barroco`, { waitUntil: 'load' });
      await page.waitForFunction(() => document.getElementById('emo-movement').value === 'barroco', null, { timeout: 5000 });
      await page.goto(BASE, { waitUntil: 'load' }); // vuelve a la portada sin reto para los pasos siguientes
    });
    await step('sin errores en consola durante todo el recorrido', async () => {
      assert(errors.length === 0, errors.join('\n'));
    });
    // Ajustes › Avanzado
    await step('Ajustes: la clave de IA está en «Avanzado» y la sección arranca cerrada', async () => {
      await page.locator('#btn-settings').tap();
      await page.waitForSelector('#settings[open]');
      assert(await page.evaluate(() => !document.getElementById('advanced').open), 'Avanzado debería arrancar cerrado');
      assert(await page.evaluate(() => !document.getElementById('api-key').checkVisibility()), 'la clave no debe verse en la pantalla principal');
      await shot(page, '05-ajustes-avanzado-cerrado');
      await page.locator('#advanced > summary').tap();
      await page.waitForTimeout(150);
      assert(await page.locator('#api-key').isVisible(), 'al abrir Avanzado se ve el campo');
      await shot(page, '06-ajustes-avanzado-abierto');
      await page.locator('#settings button[value=cancel]').tap();
    });
    await step('sin clave no aparece la opción «Interpretar con Claude» y todo sigue funcionando', async () => {
      assert(await page.evaluate(() => document.getElementById('music-ai').closest('label').hidden === true), 'la opción de IA debería estar oculta sin clave');
    });
    await ctx.close();
  }

  // 2) sin conexión + service worker
  {
    const errors = [];
    const ctx = await newContext(browser);
    const page = await ctx.newPage();
    watch(page, errors);
    await page.goto(BASE, { waitUntil: 'load' });
    // el service worker termina de instalarse ANTES de cortar la red (si no, la instalación falla y el test es inestable)
    await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated'), null, { timeout: 15000 }).catch(() => {});
    await step('el banner de «sin conexión» aparece al cortarse internet y se va al volver', async () => {
      assert(await page.locator('#offline-banner').isHidden(), 'no debería verse con internet');
      await ctx.setOffline(true);
      await page.waitForSelector('#offline-banner:not([hidden])', { timeout: 5000 });
      assert(/Sin conexión/.test(await page.locator('#offline-banner').innerText()), 'texto del banner');
      await shot(page, '01-sin-conexion');
      await ctx.setOffline(false);
      await page.waitForSelector('#offline-banner', { state: 'hidden', timeout: 5000 });
    });
    await step('el service worker toma el control y guarda una caché versionada', async () => {
      await page.evaluate(() => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('el service worker no se activó')), 10000))]));
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
      const names = await page.evaluate(() => caches.keys());
      assert(names.some((n) => /^sinestesia-[0-9a-f]{10}$/.test(n)), `caché sin versión del build: ${names}`);
    });
    await step('sin conexión la app abre igual (también con un enlace de reto)', async () => {
      await ctx.setOffline(true);
      await page.goto(`${BASE}?modo=emocion&emocion=calma`, { waitUntil: 'load' });
      assert((await page.locator('button.emo').count()) === 10, 'la app no cargó offline');
      await page.waitForSelector('#offline-banner:not([hidden])', { timeout: 5000 });
      await page.waitForTimeout(2500);
      const s = await canvasStats(page);
      assert(s.colors >= 8, `sin pintar offline: ${JSON.stringify(s)}`);
      await ctx.setOffline(false);
    });
    await step('sin errores de consola en el modo sin conexión', async () => {
      const real = errors.filter((e) => !/net::ERR_INTERNET_DISCONNECTED/.test(e));
      assert(real.length === 0, real.join('\n'));
    });
    await ctx.close();
  }

  // 3) muestras que no cargan → fallback y sigue sonando
  {
    const errors = [];
    const ctx = await newContext(browser);
    await ctx.route(/\/samples\//, (r) => r.fulfill({ status: 404, body: 'no' })); // paquete propio (PR de instrumentos reales)
    const page = await ctx.newPage();
    watch(page, errors, { ignore: (t) => /404/.test(t) });
    await page.goto(BASE, { waitUntil: 'load' });
    await step('si los instrumentos grabados no cargan, suena la orquesta liviana y la pintura sigue', async () => {
      await chip(page, 'Euforia').tap();
      await page.waitForSelector('body.playing', { timeout: 20000 });
      await page.waitForTimeout(2500);
      const s = await canvasStats(page);
      assert(s.colors >= 12, `lienzo vacío: ${JSON.stringify(s)}`);
      assert(errors.length === 0, errors.join('\n'));
      await page.locator('#emo-stop').tap();
    });
    await ctx.close();
  }

  // 4) navegador sin grabador de video → aviso y PNG
  {
    const errors = [];
    const ctx = await newContext(browser);
    await ctx.addInitScript(() => { delete window.MediaRecorder; });
    const page = await ctx.newPage();
    watch(page, errors);
    await page.goto(BASE, { waitUntil: 'load' });
    await step('sin MediaRecorder: «Grabar 10 s» avisa con un cartelito y deja PNG + tarjeta', async () => {
      await chip(page, 'Amor').tap();
      await page.waitForSelector('body.playing', { timeout: 15000 });
      await page.locator('#emo-stop').tap();
      await page.waitForFunction(() => !document.body.classList.contains('playing'), null, { timeout: 15000 });
      await page.locator('#emo-rec10').tap();
      await page.waitForSelector('.toast[data-kind=warn]', { timeout: 20000 });
      assert(/no graba video/i.test(await page.locator('.toast[data-kind=warn]').innerText()), 'texto del aviso');
      await shot(page, '03-sin-grabador-de-video');
      await page.waitForSelector('body.playing', { timeout: 15000 });
      await page.waitForFunction(() => document.querySelectorAll('#emo-downloads a.dl').length >= 2 && !document.body.classList.contains('playing'), null, { timeout: 30000 });
      const labels = await page.$$eval('#emo-downloads a.dl', (as) => as.map((a) => a.textContent));
      assert(labels.some((l) => /PNG/.test(l)), `faltan PNG: ${labels}`);
      assert(!labels.some((l) => /Video/.test(l)), `no debería haber video: ${labels}`);
      assert(errors.length === 0, errors.join('\n'));
    });
    await ctx.close();
  }

  // 5) micrófono denegado
  {
    const errors = [];
    const ctx = await newContext(browser);
    await ctx.addInitScript(() => {
      const deny = () => Promise.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }));
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: deny } });
    });
    const page = await ctx.newPage();
    watch(page, errors);
    await page.goto(BASE, { waitUntil: 'load' });
    await step('micrófono denegado: mensaje claro con qué hacer y la app sigue andando', async () => {
      await page.locator('#tab-live').tap();
      await page.locator('#live-start').tap();
      await page.waitForFunction(() => /permiso/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
      const txt = await page.locator('#status').innerText();
      assert(/candado/.test(txt) && /otros modos/.test(txt), `mensaje poco claro: ${txt}`);
      assert(await page.locator('#live-start').isEnabled(), 'el botón debería volver a estar disponible');
      await shot(page, '04-microfono-denegado');
      assert(errors.length === 0, errors.join('\n'));
    });
    await ctx.close();
  }

  // 6) error inesperado → cartelito, sin romper
  {
    const errors = [];
    const ctx = await newContext(browser);
    const page = await ctx.newPage();
    watch(page, errors, { ignore: (t) => /boom de prueba|promesa rota/.test(t) });
    await page.goto(BASE, { waitUntil: 'load' });
    await step('un error global muestra un aviso discreto (sin pantalla en blanco) y la app sigue', async () => {
      await page.evaluate(() => { setTimeout(() => { throw new Error('boom de prueba'); }, 0); });
      await page.waitForSelector('.toast[data-kind=error]', { timeout: 5000 });
      const txt = await page.locator('.toast[data-kind=error]').first().innerText();
      assert(/sigue andando/.test(txt) && !/boom/.test(txt), `aviso: ${txt}`);
      await shot(page, '02-error-inesperado');
      await page.evaluate(() => { Promise.reject(new Error('promesa rota')); });
      await page.waitForTimeout(300);
      await chip(page, 'Nostalgia').tap(); // la app sigue respondiendo
      await page.waitForSelector('body.playing', { timeout: 15000 });
      await page.locator('#emo-stop').tap();
      assert(errors.length === 0, errors.join('\n'));
    });
    await ctx.close();
  }
} finally {
  await browser.close();
  stopServer();
}

const failed = results.filter((r) => !r[1]);
console.log(`\n${results.length - failed.length}/${results.length} pasos OK`);
process.exit(failed.length ? 1 : 0);
