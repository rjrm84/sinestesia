import { defineConfig } from 'vite';

// Política de seguridad de contenido: solo en producción (el servidor de desarrollo
// necesita websockets y scripts propios de Vite). Limita a dónde puede viajar la clave.
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "style-src-attr 'unsafe-inline'", // colores calculados en atributos style (valores escapados, sin scripts)
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://upload.wikimedia.org",
  "media-src 'self' blob:",
  "connect-src 'self' https://api.anthropic.com https://gleitz.github.io https://fonts.googleapis.com https://fonts.gstatic.com",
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

// base relativa: funciona igual en GitHub Pages (/<repo>/) que en la raíz de un dominio
export default defineConfig({
  base: './',
  plugins: [cspPlugin],
  build: { target: 'es2022', sourcemap: false },
});
