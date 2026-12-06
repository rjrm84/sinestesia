// Punto de entrada del Worker. La lógica (y sus exportaciones para pruebas) vive en app.js:
// el runtime de Workers solo admite handlers en las exportaciones del módulo de entrada.
import app from './app.js';

export default app;
