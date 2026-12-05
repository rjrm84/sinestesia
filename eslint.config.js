import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'node_modules/', 'public/samples/', 'scripts/'] },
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
  { files: ['public/sw.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: { ...globals.serviceworker } } },
];
