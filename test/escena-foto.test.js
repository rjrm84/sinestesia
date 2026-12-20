import { describe, it, expect } from 'vitest';
import { readScene, genreFromImageFeatures } from '../src/compose/image.js';

// imagen sintética: franjas de color de arriba a abajo
function bands(W, H, rows) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const [, rgb] = rows.find(([until]) => y / H < until);
    for (let x = 0; x < W; x++) data.set([...rgb, 255], (y * W + x) * 4);
  }
  return { data, width: W, height: H };
}

describe('lo que hay en la foto elige el género', () => {
  it('playa: cielo, mar y arena → reguetón, sin confundir la arena con personas', () => {
    const img = bands(60, 40, [[0.35, [90, 168, 230]], [0.65, [31, 127, 196]], [1.01, [233, 210, 154]]]);
    const s = readScene(img, { skin: 0.3, photo: true, saturation: 0.4 });
    const ids = s.tags.map((t) => t.id);
    expect(ids).toContain('playa');
    expect(ids).not.toContain('gente');
    expect(s.bias.reggaeton).toBeGreaterThan(0.1);
  });
  it('bosque → folk; nieve → lo-fi', () => {
    expect(readScene(bands(60, 40, [[0.25, [168, 200, 224]], [1.01, [47, 107, 42]]])).bias.folk).toBeGreaterThan(0.1);
    expect(readScene(bands(60, 40, [[1.01, [240, 242, 245]]])).bias.lofi).toBeGreaterThan(0.1);
  });
  it('el sesgo de la escena puede cambiar el género ganador', () => {
    const f = { saturation: 0.25, luminance: 0.5, lumRange: 0.6, edgeDensity: 0.1 };
    expect(genreFromImageFeatures(f).id).toBe('clasica');
    expect(genreFromImageFeatures(f, { clasica: -0.12, folk: 0.3 }).id).toBe('folk');
  });
});
