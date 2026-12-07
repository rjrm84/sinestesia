// Comprueba los límites de caracteres de Google Play en store/ficha-es.md y store/listing-en.md.
// Uso: node store/tools/check-listing.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIMITS = [30, 80, 4000, 500]; // nombre, descripción breve, completa, novedades (en ese orden en cada archivo)
const NAMES = ['nombre', 'descripción breve', 'descripción completa', 'novedades'];
let bad = 0;
for (const f of ['ficha-es.md', 'listing-en.md']) {
  const blocks = [...readFileSync(join(DIR, f), 'utf8').matchAll(/```\n([\s\S]*?)\n```/g)].map((m) => m[1]);
  blocks.slice(0, 4).forEach((text, i) => {
    const n = [...text].length; // Play cuenta caracteres, no bytes
    const ok = n <= LIMITS[i];
    if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${f} · ${NAMES[i]}: ${n}/${LIMITS[i]}`);
  });
}
process.exit(bad ? 1 : 0);
