# Hoja de ruta: viral y monetización

Objetivo: que alguien reciba un clip de Sinestesia, lo pruebe en 10 segundos y lo reenvíe; y que cobrar sea simple y sin fricción. Regla de oro: **si en una semana nadie reenvía el clip, lo demás no importa**. Medir primero, construir después.

## Ya salió

| PR | Qué trajo | Para qué sirve (viral / robustez) |
|---|---|---|
| **PR #1 · Viral: primeros 10 s** | El cuadro se pinta solo desde el segundo 0; el sonido arranca en menos de 1 s (orquesta liviana primero); portada del celu con las pestañas completas y las 10 emociones + un solo botón dorado; «Grabar 10 s y compartir» en 9:16 con placa de museo y tarjeta para historias; el cuadro se firma con tu nombre; retos que arrancan con un toque; «La noche estrellada» arreglada. | Entrar → ver algo → compartir en menos de 15 s. |
| **PR #2 · Pintura al óleo** | Escena propia por emoción, luz única, paleta del diseñador, relieve de empaste, barniz y textura de tela. | El cuadro es lo que se comparte: tiene que ser bello y dramático. |
| **PR #3 · Instrumentos reales** | Muestras grabadas de instrumentos con licencia libre, sala de concierto y timbres por emoción; el sonido deja de parecer MIDI. | La música tiene que sonar bien en los parlantes del celu. |
| **PR #4 · Robustez** (este) | Pruebas unitarias y de humo, CI, despliegue automático solo si pasan las pruebas; errores amables en castellano rioplatense (sin conexión, muestras que no cargan, micrófono denegado, sin grabador de video, errores inesperados); service worker versionado; **la clave de IA es opcional** y vive en Ajustes › Avanzado; limpieza de audio y memoria entre corridas. | Que nada se rompa delante de alguien que lo prueba por primera vez. |

## Lo que sigue (en este orden)

1. **Estilo «Electrónica»** (idea aprobada por Raúl). Sintes, bajos y baterías de calidad, con un ritmo propio para cada emoción, además de la orquesta. Es el formato que mejor queda en reels y el que más gente reconoce. Dificultad: media (nuevo conjunto de timbres y patrones de ritmo; reutiliza el compositor).
2. **«Teléfono descompuesto» (loop)**: música → cuadro → música → cuadro, en cadena. La app pinta la música, «escucha» el cuadro y compone otra pieza, y así N rondas; el clip final muestra cómo se va deformando. Es el formato que se reenvía solo («mirá en qué terminó»). Dificultad: media (todo el motor ya existe; falta encadenar y exportar).
3. **Loop perfecto (seamless)**: clip de 6–10 s que vuelve a empezar sin corte (fundido entre el último y el primer cuadro, y cola de audio que entra con el inicio). Se reproduce en bucle en historias y como fondo. Dificultad: baja a media.
4. **Proxy con cuota gratis + desbloqueo por Mercado Pago**. Hoy usar la IA exige una clave propia de Claude: espanta a casi todos. La alternativa es un pequeño servicio intermedio (un Worker) que guarde nuestra clave, reparta una cuota gratis por dispositivo y la corte con limpieza cuando se acaba.
   - **Gratis**: con marca de agua, cuota diaria chica de interpretaciones con IA.
   - **Desbloqueo único chico** (estimación: **USD 3 a 5**, pago único por Mercado Pago, sin cuenta ni suscripción): sin marca de agua, exportación en HD y más cuota.
   - **Packs**: paquetes de clips/IA para quien crea mucho (ej. 20 o 50 interpretaciones).
   - Misma mecánica que el pase del Aula de PETROK4; reutiliza el patrón de verificación del pago. Mientras tanto, sin proxy, la IA sigue siendo opcional (Ajustes › Avanzado) y la app anda completa sin ella.
5. **B2B, más adelante**: portadas y loops para músicos y sellos, cuadros «para escuchar» para museos y accesibilidad, kits para docentes. Se mira recién cuando haya señal de uso real.

## Cómo sabemos si anda

- Clips exportados por visita y **clips reenviados** (enlaces de reto abiertos desde un clip).
- Tiempo hasta el primer sonido y hasta el primer cuadro pintado (hoy: sonido < 1 s, cuadro desde el segundo 0).
- Errores amables mostrados (si sube, algo se rompe en un navegador que no probamos).
- Conversión del desbloqueo, recién cuando exista.

Todo sin cuentas ni rastreo: las métricas pueden salir de contadores simples en el proxy cuando exista.
