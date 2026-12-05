import { defineConfig } from 'vitest/config';

// Pruebas unitarias de los módulos puros (sin navegador). La prueba de humo con Chrome va aparte (npm run test:smoke).
export default defineConfig({
  test: { include: ['test/**/*.test.js'], environment: 'node' },
});
