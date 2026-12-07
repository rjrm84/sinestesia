# Servidor de Sinestesia (Cloudflare Workers)

Backend **opcional** de la app. Sin él, Sinestesia funciona igual que siempre (todo en el navegador).
Con él se activan tres cosas:

| Función | Qué hace |
|---|---|
| **IA sin clave propia** | Intermediario de Claude: la clave de Anthropic vive en el servidor. Cuota diaria: 3 interpretaciones gratis por persona (IP con hash salado; IPv6 agrupadas por /64) y 60 con Pro, más un **tope global** (`GLOBAL_AI_PER_DAY`, 300) que limita tu factura aunque alguien multiplique identidades. Solo pasan los campos que usa la app. |
| **Galería de la comunidad** | Publicar una creación (JPEG ≤ 400 KB), «me gusta» (uno por persona) y denunciar (con 3 denuncias de personas distintas la obra se oculta). Imágenes en R2, datos en D1. Máximo 10 publicaciones por persona y día. |
| **Pro con Stripe** | Suscripción mensual con Stripe Checkout. Tras pagar, la app recibe una licencia (sin cuentas ni contraseñas) que quita la marca de agua y amplía la IA. Las bajas llegan por webhook firmado. |

Rutas: ver la cabecera de [`src/app.js`](src/app.js). Esquema: [`schema.sql`](schema.sql).

## Probar en local

```bash
cd server
npm install
npm run db:local                      # crea las tablas en la D1 local
printf 'IP_SALT=sal-local\nALLOWED_ORIGINS=http://localhost:5173\n' > .dev.vars   # + ANTHROPIC_API_KEY=… para probar la IA
npm run dev                           # http://localhost:8787
```

Y en otra terminal, desde la raíz del proyecto:

```bash
VITE_API_BASE=http://localhost:8787 npm run dev
```

`.dev.vars` y `.wrangler/` están en `.gitignore`: nunca se suben.

## Estado actual (7 de diciembre de 2026)

El worker está desplegado **en reposo** en `https://sinestesia-api.rjrm84.workers.dev` (plan gratuito, sin coste):
D1 creada con el esquema e `IP_SALT` guardado. La app pública **no** está conectada (no hay `VITE_API_BASE`).
Para encenderlo, cuando haya presupuesto:

1. IA: `cd server && npx wrangler secret put ANTHROPIC_API_KEY` (pega la clave; conviene ponerle límite de gasto).
2. Galería: activa R2 en el panel de Cloudflare, `npx wrangler r2 bucket create sinestesia-galeria`,
   descomenta el bloque `[[r2_buckets]]` de `wrangler.toml` y `npx wrangler deploy`.
3. Conecta la app con la variable `VITE_API_BASE` (paso 5 de abajo).

## Poner en línea (lo haces tú, con tus cuentas)

1. **Cloudflare** (plan gratuito suficiente para empezar):
   ```bash
   cd server && npm install
   npx wrangler login
   npx wrangler d1 create sinestesia          # copia el database_id que imprime en wrangler.toml
   npx wrangler r2 bucket create sinestesia-galeria
   npm run db:remote                          # aplica schema.sql en producción
   ```
2. **Secretos** (se escriben de forma interactiva; nunca van al repositorio):
   ```bash
   npx wrangler secret put ANTHROPIC_API_KEY     # clave de Anthropic con límite de gasto
   npx wrangler secret put IP_SALT               # cualquier texto largo y aleatorio
   npx wrangler secret put STRIPE_SECRET_KEY     # sk_live_… (o sk_test_… para probar)
   npx wrangler secret put STRIPE_WEBHOOK_SECRET # whsec_… (paso 4)
   ```
3. **Stripe**: crea un producto «Sinestesia Pro» con un precio mensual y pon su id (`price_…`) en `STRIPE_PRICE_ID` dentro de `wrangler.toml`. Luego:
   ```bash
   npx wrangler deploy                        # imprime la URL, p. ej. https://sinestesia-api.<tu-cuenta>.workers.dev
   ```
4. **Webhook de Stripe**: en el panel de Stripe → Desarrolladores → Webhooks, añade el endpoint
   `https://sinestesia-api.<tu-cuenta>.workers.dev/api/stripe/webhook` con los eventos
   `customer.subscription.updated` y `customer.subscription.deleted`, y guarda su secreto con
   `npx wrangler secret put STRIPE_WEBHOOK_SECRET`.
5. **Conectar la app**: en GitHub → el repositorio → Settings → Secrets and variables → Actions → **Variables**,
   crea `VITE_API_BASE` con la URL del worker (sin barra final) y vuelve a ejecutar el despliegue de Pages.
   La política de seguridad (CSP) de la app permitirá ese origen automáticamente.

Para desactivar algo basta con no configurarlo: sin `ANTHROPIC_API_KEY` no hay IA del servidor, sin
`STRIPE_PRICE_ID` no aparece el botón Pro, y si quitas `VITE_API_BASE` la app vuelve a funcionar sin servidor.

## Moderación

Para ocultar una obra a mano:

```bash
npx wrangler d1 execute sinestesia --remote --command "UPDATE gallery SET hidden = 1 WHERE id = 123"
```

Una obra oculta (3 denuncias) deja de servirse y su imagen se borra de R2. Para ver las más denunciadas: `SELECT id, title, reports FROM gallery ORDER BY reports DESC LIMIT 20`.

## Límites y riesgos conocidos

- La identidad anónima es la IP (con hash). Quien rote muchas IP puede repartir cuotas y votos; por eso existen los topes globales. Para más protección, añade una regla de *rate limiting* de Cloudflare sobre `/api/anthropic/*` o Cloudflare Turnstile.
- Las imágenes publicadas no se revisan antes de aparecer: la moderación es por denuncias (3 las ocultan y borran) y manual con SQL.
- La licencia Pro vive en el navegador (`localStorage`): quien la copie puede usarla, con el mismo tope diario de 60.
