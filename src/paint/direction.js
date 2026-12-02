// Dirección de arte sin IA: sinestesia clásica (tonalidad → color, inspirada en Scriabin)
// más la emoción estimada a partir de la señal.

// Matiz por clase de altura (C=rojo, G=naranja, D=amarillo, A=verde, E=azul cielo, B=azul…)
const KEY_HUE = [0, 285, 55, 230, 195, 345, 265, 28, 300, 125, 245, 330];

function hsl(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}

export function heuristicDirection(summary, title = '') {
  const { tonic = 0, mode = 'major', meanEnergy = 0.5, meanBrightness = 0.4, emotion = { valence: 0, arousal: 0, label: 'serenidad' } } = summary;
  const hue = KEY_HUE[tonic % 12];
  const minor = mode === 'minor';
  const sat = 35 + meanEnergy * 45;
  const lum = minor ? 22 : 45;
  // Cielo = color de la tonalidad; suelo = análogo oscuro; acento = complementario luminoso
  const palette = [
    hsl(hue, sat * 0.8, lum - 6),
    hsl(hue + 25, sat, lum + 18 * meanBrightness + 12),
    hsl(hue - 40, sat * 0.55, Math.max(12, lum - 8)),
    hsl(hue + 15, sat * 0.7, Math.max(8, lum - 20)),
    hsl(hue + 180, Math.min(95, sat + 25), 74),
  ];
  const { valence, arousal } = emotion;
  let elements, style;
  if (valence < 0 && arousal < 0) { elements = ['luna', 'agua', 'niebla', 'estrellas', 'árboles']; style = 'nocturno'; }
  else if (valence < 0) { elements = ['montañas', 'nubes', 'olas', 'figura']; style = 'expresionista'; }
  else if (arousal < 0) { elements = ['sol', 'agua', 'árboles', 'nubes']; style = 'acuarela'; }
  else { elements = ['sol', 'campo', 'flores', 'nubes']; style = meanBrightness > 0.55 ? 'puntillista' : 'impresionista'; }

  const lines = {
    melancolía: ['Escucho agua quieta bajo una luz que se despide.', 'Cada nota cae como una gota sobre el lago.', 'La niebla guarda lo que no se dice.', 'Queda la luna, sola, mirándose.'],
    serenidad: ['Todo respira despacio.', 'El color se extiende como la tarde.', 'Las orillas se tocan sin prisa.', 'Calma, y un brillo que no termina.'],
    'tensión dramática': ['El cielo se rompe en diagonales.', 'Las montañas aguantan el golpe.', 'El mar responde con su propio ritmo.', 'Y después, el silencio que deja la tormenta.'],
    'euforia luminosa': ['La luz entra de golpe.', 'Cada pulso abre una flor.', 'El campo baila con el viento.', 'Todo brilla al mismo tiempo.'],
  }[emotion.label] || ['Escucho.', 'Pinto lo que oigo.', 'El color sigue al sonido.', 'Firmo con la última nota.'];

  return {
    title: title ? `Sinestesia de «${title}»` : `Estudio en ${summary.key || 'color'}`,
    feeling: emotion.label,
    interpretation: `Oigo ${summary.key || 'una tonalidad'} a unos ${summary.tempo || '?'} pulsos por minuto: ${emotion.label}. ` +
      `La tonalidad me da el color base y la energía decide el gesto de cada pincelada.`,
    style, palette,
    horizon: minor ? 0.62 : 0.55,
    elements,
    turbulence: Math.max(0.1, Math.min(1, 0.3 + arousal * 0.6)),
    captions: lines.map((text, i) => ({ at: i / lines.length, text })),
  };
}
