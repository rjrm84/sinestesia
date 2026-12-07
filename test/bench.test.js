// Guardas de rendimiento: lo que mide `npm run bench` no debe retroceder por un import descuidado.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('carga diferida del SDK de Anthropic', () => {
  it('main.js no importa estáticamente ai/claude.js (solo con import())', () => {
    const src = read('src/main.js');
    expect(src).not.toMatch(/^import[^;]*from\s+['"]\.\/ai\/claude\.js['"]/m);
    expect(src).toMatch(/import\(\s*['"]\.\/ai\/claude\.js['"]\s*\)/);
  });

  it('ai/settings.js no arrastra el SDK', () => {
    expect(read('src/ai/settings.js')).not.toMatch(/@anthropic-ai\/sdk/);
  });

  it('claude.js reexporta settings y MODELS (compatibilidad)', async () => {
    const light = await import('../src/ai/settings.js');
    const full = await import('../src/ai/claude.js');
    expect(full.settings).toBe(light.settings);
    expect(full.MODELS).toBe(light.MODELS);
  });
});

describe('service worker', () => {
  const sw = read('public/sw.js');
  it('la caché de muestras tiene límite LRU', () => {
    expect(sw).toMatch(/SAMPLES_MAX_ENTRIES\s*=\s*\d+/);
    expect(sw).toMatch(/SAMPLES_MAX_BYTES\s*=/);
  });
  it('las obras viven en una caché que no se borra en cada deploy', () => {
    expect(sw).toMatch(/const ART = '[^']+'/);
    expect(sw).toMatch(/KEEP = new Set\(\[[^\]]*ART/);
  });
  it('los fallos de precarga se avisan en consola', () => {
    expect(sw).toMatch(/console\.warn\(`\[sw\] no pude precargar/);
    expect(read('vite.config.js')).not.toMatch(/\.catch\(\(\) => \{\}\)\);\\n\}\);/);
  });
});
