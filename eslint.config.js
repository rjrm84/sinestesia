import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'node_modules/', 'public/samples/', 'scripts/', 'server/node_modules/', 'server/.wrangler/'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'vite.config.js', 'vitest.config.js', 'eslint.config.js', 'test/**/*.{js,mjs}'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  { files: ['vite.config.js', 'vitest.config.js', 'eslint.config.js', 'test/**/*.{js,mjs}'], languageOptions: { globals: { ...globals.node } } },
  // Herramientas de la ficha de Play: scripts de Node; lo que va dentro de page.evaluate() corre en Chrome
  { files: ['store/tools/**/*.{js,mjs}'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node, ...globals.browser } } },
  // Servidor (Cloudflare Worker): módulo ES con las globales de un service worker (fetch, Response, crypto…)
  { files: ['server/src/**/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.serviceworker } } },
  { files: ['public/sw.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.serviceworker } } },
];
