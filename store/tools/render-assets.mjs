// Genera los gráficos de Google Play y los iconos/capturas del manifest con Chrome real (playwright-core,
// que ya es devDependency del proyecto). Sin dependencias nuevas.
//
// Uso (desde la raíz del repo):
//   node store/tools/render-assets.mjs icons      → iconos PNG (maskable 192/512, monocromo, accesos 96)
//   node store/tools/render-assets.mjs feature    → store/graphics/feature-graphic-1024x500.png
//   node store/tools/render-assets.mjs shots      → capturas (necesita la app servida: `npm run dev` en http://localhost:5173,
//                                                    o mejor un build estable: APP_URL=http://127.0.0.1:4173/ con `npm run preview`;
//                                                    el servidor de desarrollo recarga la página si alguien edita el código)
//   node store/tools/render-assets.mjs all
// CHROME_PATH=/ruta/a/chrome si no está en la ruta habitual de macOS/Linux.
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ICONS = join(ROOT, 'public', 'icons');
const GRAPHICS = join(ROOT, 'store', 'graphics');
const SCREENS_PUBLIC = join(ICONS, 'screens'); // las usa el manifest (screenshots)
const SCREENS_STORE = join(GRAPHICS, 'screenshots'); // las sube el usuario a Play Console
const APP_URL = process.env.APP_URL || 'http://localhost:5173/';
const CHROME = process.env.CHROME_PATH || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find(existsSync);
if (!CHROME) { console.error('No encuentro Chrome. Definí CHROME_PATH.'); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const what = process.argv[2] || 'all';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });

/** Rasteriza un SVG a PNG cuadrado de `size` px, sin fondo extra (lo que no pinte el SVG queda transparente). */
async function svgToPng(svgPath, outPath, size) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const svg = readFileSync(svgPath, 'utf8').replace('<svg ', `<svg width="${size}" height="${size}" `);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`);
  await page.screenshot({ path: outPath, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  console.log(`  ✓ ${outPath.replace(`${ROOT}/`, '')}`);
}

async function icons() {
  console.log('Iconos');
  for (const s of [192, 512]) await svgToPng(join(ICONS, 'icon-maskable.svg'), join(ICONS, `icon-maskable-${s}.png`), s);
  await svgToPng(join(ICONS, 'icon-monochrome.svg'), join(ICONS, 'icon-monochrome-512.png'), 512);
  for (const n of ['emocion', 'cuadro', 'vivo']) await svgToPng(join(ICONS, 'shortcuts', `${n}.svg`), join(ICONS, 'shortcuts', `${n}-96.png`), 96);
  // Icono de alta resolución para la ficha de Play: 512 × 512, PNG de 32 bits. Play aplica su propia máscara
  // redondeada, así que se usa la versión a sangre (maskable) para que no queden esquinas negras dobles.
  mkdirSync(GRAPHICS, { recursive: true });
  await svgToPng(join(ICONS, 'icon-maskable.svg'), join(GRAPHICS, 'play-icon-512.png'), 512);
}

async function feature() {
  console.log('Gráfico destacado');
  mkdirSync(GRAPHICS, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(ROOT, 'store', 'src', 'feature-graphic.html')).href, { waitUntil: 'networkidle' }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  const out = join(GRAPHICS, 'feature-graphic-1024x500.png');
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1024, height: 500 } });
  await page.close();
  console.log(`  ✓ ${out.replace(`${ROOT}/`, '')}`);
}

/**
 * Capturas reales de la app. Formatos:
 *   narrow 1080×1920 (9:16, teléfono)  → viewport 360×640 @3x
 *   wide   1920×1080 (16:9, tablet/PC)  → viewport 1280×720 @1.5x
 * Play exige lados entre 320 y 3840 px y que el lado largo no supere el doble del corto (9:16 cumple).
 */
async function shots() {
  console.log(`Capturas desde ${APP_URL}`);
  try { const r = await fetch(APP_URL); if (!r.ok) throw new Error(String(r.status)); } catch (e) {
    console.error(`  ✗ No responde ${APP_URL} (${e.message}). Arrancá \`npm run dev\` o definí APP_URL.`); return;
  }
  mkdirSync(SCREENS_PUBLIC, { recursive: true });
  mkdirSync(SCREENS_STORE, { recursive: true });
  const formats = [
    { key: 'narrow', viewport: { width: 360, height: 640 }, scale: 3, isMobile: true },
    { key: 'wide', viewport: { width: 1280, height: 720 }, scale: 1.5, isMobile: false },
  ];
  // escenas: nombre, acción previa
  const clickIfEnabled = async (p, sel, wait = 0) => {
    const el = p.locator(sel).first();
    try {
      await el.waitFor({ state: 'visible', timeout: 4000 });
      for (let i = 0; i < 40 && !(await el.isEnabled()); i++) await sleep(500); // hasta 20 s (afinar la orquesta)
      if (await el.isEnabled()) await el.click({ timeout: 3000 });
    } catch { /* opcional: la captura se hace igual */ }
    if (wait) await sleep(wait);
  };
  // lleva el elemento arriba de la pantalla, debajo de la barra de pestañas fija
  const scrollTo = (p, sel) => p.evaluate((q) => { const el = document.querySelector(q); if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 80); }, sel).then(() => sleep(600)).catch(() => {});
  // escenas: nombre y acciones previas (si un paso falla, la captura igual se hace con lo que haya)
  const scenes = [
    { name: '1-emocion', run: async (p) => { await clickIfEnabled(p, 'button.emo >> nth=0', 300); await clickIfEnabled(p, '#emo-play', 9000); } },
    { name: '2-cuadro', run: async (p) => {
      await p.locator('#tab-paint').click();
      await clickIfEnabled(p, '#paint-library button >> nth=1', 3000); // La noche estrellada
      await clickIfEnabled(p, '#paint-analyze', 6000);
      await clickIfEnabled(p, '#paint-play', 16000); // afina la orquesta y pinta
      await scrollTo(p, '#paint-canvas');
    } },
    { name: '3-musica', run: async (p) => {
      await p.locator('#tab-music').click();
      await clickIfEnabled(p, '#music-library button >> nth=0', 3000);
      await clickIfEnabled(p, '#music-analyze', 3000); // el toque desbloquea el audio y termina la lectura
      await clickIfEnabled(p, '#music-paint', 14000);
      await scrollTo(p, '#music-canvas');
    } },
    { name: '4-vivo', run: async (p) => {
      // Chrome usa un micrófono falso (un pitido) gracias a --use-fake-device-for-media-stream
      await p.locator('#tab-live').click();
      await clickIfEnabled(p, '#live-start', 12000);
      await scrollTo(p, '#live-canvas');
    } },
  ];
  const only = process.env.SCENES ? process.env.SCENES.split(',') : null; // p. ej. SCENES=3-musica
  for (const f of formats) {
    for (const s of scenes.filter((x) => !only || only.includes(x.name))) {
      const ctx = await browser.newContext({ viewport: f.viewport, deviceScaleFactor: f.scale, isMobile: f.isMobile, hasTouch: f.isMobile, locale: 'es-AR', serviceWorkers: 'block', reducedMotion: 'no-preference', bypassCSP: true, permissions: ['microphone'] });
      const page = await ctx.newPage();
      await page.goto(APP_URL, { waitUntil: 'networkidle' }).catch(() => {});
      await page.evaluate(() => document.fonts.ready);
      await sleep(2500); // el cuadro de portada se pinta solo
      await s.run(page);
      // sin avisos flotantes ni foco visible en las capturas
      await page.addStyleTag({ content: '#status{display:none!important} :focus-visible{outline:none!important}' }).catch(() => {});
      await sleep(300);
      for (const dir of [SCREENS_PUBLIC, SCREENS_STORE]) {
        const out = join(dir, `${f.key}-${s.name}.${dir === SCREENS_PUBLIC ? 'jpg' : 'png'}`);
        await page.screenshot(dir === SCREENS_PUBLIC ? { path: out, type: 'jpeg', quality: 80 } : { path: out });
        console.log(`  ✓ ${out.replace(`${ROOT}/`, '')} (${Math.round(statSync(out).size / 1024)} KB)`);
      }
      await ctx.close();
    }
  }
}

try {
  if (what === 'icons' || what === 'all') await icons();
  if (what === 'feature' || what === 'all') await feature();
  if (what === 'shots' || what === 'all') await shots();
} finally {
  await browser.close();
}
