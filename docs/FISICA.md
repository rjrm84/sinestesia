# Física de ondas y óptica en Sinestesia

Ideas cruzadas con Grok y Gemini (diciembre de 2026) y verificadas con pruebas en `test/fisica-optica.test.js`.

| Mapeo | Fórmula | Dónde | ¿Física real? |
|---|---|---|---|
| Nota → color | f·2ⁿ dentro de 384–768 THz (una octava exacta), λ = c/f; La4 = 440 Hz → 620 nm | Música → cuadro | Sí, salvo la transposición de ~40 octavas (licencia) |
| Color espectral | Funciones CIE 1931 (Wyman 2013) → XYZ → sRGB | Música → cuadro | Sí (observador estándar) |
| Acorde → color | Suma de las luces de sus notas en XYZ (mezcla aditiva) | Música → cuadro | Sí |
| Intervalo → figura | Lissajous x = sin(p·t), y = sin(q·t) con la razón justa p:q | Música → cuadro | Sí (armonógrafo) |
| Ondas que suenan | Interferencia de fuentes circulares, I = \|Σ A·e^{i(kr−ωt)}\|², λ ∝ 1/f | Música → cuadro | Sí (cubeta de ondas), escala exagerada |
| Pulso → prisma | Snell + Cauchy del vidrio BK7 (n = 1,5046 + 4200/λ²) | Música → cuadro | Sí; la apertura se exagera para verla |
| Consonancia → pompa | Película delgada: R ∝ sin²(2π·n·d/λ) | Música → cuadro | Sí (el disparo por consonancia es metáfora) |
| Color → nota | λ dominante (CIE, punto blanco D65) → f = c/λ bajada a Fa4–Fa5 | Cuadro → música | Sí, inversa exacta del primer mapeo |
| Imagen → sonido | Imagen como espectrograma: fila = frecuencia, columna = tiempo, brillo = amplitud | Cuadro → música | Sí (síntesis aditiva); las filas se afinan a la escala |

Pendiente: rostro → formantes de voz (metáfora; hace falta detectar la cara) y FFT 2D de la textura → timbre.
