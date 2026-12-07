import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Política de seguridad de contenido: solo en producción (el servidor de desarrollo
// necesita websockets y scripts propios de Vite). Limita a dónde puede viajar la clave.
// Servidor opcional (server/): si la build trae VITE_API_BASE, su origen se permite para datos e imágenes
const API_ORIGIN = (() => { try { return process.env.VITE_API_BASE ? new URL(process.env.VITE_API_BASE).origin : ''; } catch { return ''; } })();
const withApi = (src) => (API_ORIGIN ? `${src} ${API_ORIGIN}` : src);

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "style-src-attr 'unsafe-inline'", // colores calculados en atributos style (valores escapados, sin scripts)
  "font-src https://fonts.gstatic.com",
  withApi("img-src 'self' data: blob: https://upload.wikimedia.org"),
  "media-src 'self' blob:",
  withApi("connect-src 'self' https://api.anthropic.com https://gleitz.github.io https://geocoding-api.open-meteo.com https://archive-api.open-meteo.com https://fonts.googleapis.com https://fonts.gstatic.com"),
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

const cspPlugin = {
  name: 'sinestesia-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n  <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
};

// Service worker versionado: el nombre de la caché sale de los archivos del build (cambia solo cuando
// cambia la app, así las cachés viejas se borran en «activate») y los archivos con hash se precargan.
const swPlugin = {
  name: 'sinestesia-sw',
  apply: 'build',
  closeBundle() {
    const dist = 'dist';
    const swPath = join(dist, 'sw.js');
    if (!existsSync(swPath)) return;
    const assetsDir = join(dist, 'assets');
    const assets = existsSync(assetsDir) ? readdirSync(assetsDir).filter((f) => /\.(js|css)$/.test(f)).sort() : [];
    // El SDK de Claude (chunk «claude-…» y sus «node.browser-…») se carga solo al usar la IA, que
    // necesita red igual: no se precarga (ahorra ~90 KB gzip a quien no usa IA); se cachea al primer uso.
    const precached = assets.filter((f) => !/^(claude|node\.browser)-/.test(f));
    const html = readFileSync(join(dist, 'index.html'), 'utf8');
    const version = createHash('sha1').update(assets.join('|')).update(html).digest('hex').slice(0, 10);
    let sw = readFileSync(swPath, 'utf8');
    sw = sw.replace(/const CACHE = '[^']*';[^\n]*/, `const CACHE = 'sinestesia-${version}'; // versión generada por el build`);
    sw += `\n// Generado por el build: precarga el JS y el CSS con hash para que la app abra sin conexión.\n`
      // precache() (definida en public/sw.js) no falla la instalación, pero avisa en consola qué no pudo bajar
      + `self.addEventListener('install', (e) => {\n  e.waitUntil(precache(CACHE, ${JSON.stringify(precached.map((f) => `./assets/${f}`))}, 'recursos del build'));\n});\n`;
    writeFileSync(swPath, sw);
  },
};

// base relativa: funciona igual en GitHub Pages (/<repo>/) que en la raíz de un dominio
export default defineConfig({
  base: './',
  plugins: [cspPlugin, swPlugin],
  build: { target: 'es2022', sourcemap: false },
});
