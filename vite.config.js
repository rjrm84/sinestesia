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
  withApi("connect-src 'self' https://api.anthropic.com https://gleitz.github.io https://fonts.googleapis.com https://fonts.gstatic.com"),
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
    const html = readFileSync(join(dist, 'index.html'), 'utf8');
    const version = createHash('sha1').update(assets.join('|')).update(html).digest('hex').slice(0, 10);
    let sw = readFileSync(swPath, 'utf8');
    sw = sw.replace(/const CACHE = '[^']*';[^\n]*/, `const CACHE = 'sinestesia-${version}'; // versión generada por el build`);
    sw += `\n// Generado por el build: precarga el JS y el CSS con hash para que la app abra sin conexión.\n`
      + `self.addEventListener('install', (e) => {\n  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(${JSON.stringify(assets.map((f) => `./assets/${f}`))})).catch(() => {}));\n});\n`;
    writeFileSync(swPath, sw);
  },
};

// base relativa: funciona igual en GitHub Pages (/<repo>/) que en la raíz de un dominio
export default defineConfig({
  base: './',
  plugins: [cspPlugin, swPlugin],
  build: { target: 'es2022', sourcemap: false },
});
