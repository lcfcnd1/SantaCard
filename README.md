# SantaCard

[![Carta de Papá Noel](https://santa-card.pages.dev/og.jpg)](https://santa-card.pages.dev)

Carta de Navidad de Papá Noel, para encargar y mirar en el celular. Se arma con fotos, un mensaje escrito, un audio, un dibujo y música de fondo. Antes de pagar se ve con marca de agua. Cuando Mercado Pago acredita el pago, queda un link privado y se puede bajar un MP4.

Demo: [santa-card.pages.dev](https://santa-card.pages.dev)

## Stack

- React, Vite y TypeScript
- Cloudflare Pages con Functions
- D1 para los encargos
- R2 para fotos, audio y dibujos
- Mercado Pago para el cobro

## Correrlo en local

Hace falta Node.js.

```bash
npm install
cp .dev.vars.example .dev.vars
npm start
```

`npm start` copia `.dev.vars` si no existe, aplica la migración inicial en un D1 local, hace el build y levanta las dos partes:

- el sitio en `http://localhost:5173`
- las Functions, con D1 y R2 locales, en `http://127.0.0.1:8788`

Vite reenvía `/api` al puerto 8788. `.dev.vars` no se sube al repo.

Si `MP_ACCESS_TOKEN` está vacío, el pago local se simula y la carta queda marcada como paga.

## Variables

Copiá los nombres desde `.dev.vars.example`. En Pages, el precio y la URL pública van como variables. Los de Mercado Pago y Gmail, como secretos.

| Nombre | Para qué |
| --- | --- |
| `PRICE_ARS` | Precio de la carta, en pesos, sin centavos. |
| `PUBLIC_SITE_URL` | URL pública del sitio, sin barra al final. |
| `MP_ACCESS_TOKEN` | Access token de Mercado Pago. Sin esto, el checkout no cobra de verdad. |
| `MP_WEBHOOK_SECRET` | Firma del webhook de Mercado Pago. |
| `GMAIL_USER` | Cuenta de Gmail para avisar el acceso a Mis encargos. |
| `GMAIL_APP_PASSWORD` | Contraseña de aplicación de esa cuenta. |
| `GSC_VERIFICATION` | Código de Google Search Console, si lo usás. |
| `QUOTA_DAILY_REQUESTS` | Tope diario de usos del API. |
| `QUOTA_MONTHLY_R2_CLASS_A` | Tope mensual de escrituras en R2. |
| `QUOTA_MONTHLY_R2_CLASS_B` | Tope mensual de lecturas en R2. |
| `QUOTA_R2_BYTES` | Tope de espacio en R2. |
| `QUOTA_PREVIEW_TTL_HOURS` | A las cuántas horas se borran las vistas previas sin pagar. |
| `QUOTA_ORDER_RATE_PER_MIN` | Cuántos encargos acepta por minuto desde la misma IP. |
| `QUOTA_MEDIA_RATE_PER_MIN` | Cuántas lecturas de archivos acepta por minuto. |
| `QUOTA_ORDER_BYTES` | Peso máximo de un encargo. |

Si las `QUOTA_*` no están definidas, la app usa topes internos por debajo del plan gratis.

## Deploy en Cloudflare

Plan gratis: Workers Free, D1 y un bucket R2 Standard. No actives Infrequent Access.

1. `npx wrangler d1 create santa-card` y poné el `database_id` real en `wrangler.toml` (binding `DB`).
2. En esa base nueva, aplicá en remoto `migrations/0001_init.sql`, `0003_audio_seconds.sql`, `0004_drawing.sql` y `0005_usage.sql`. No corras `0002_photos.sql`: `0001` ya crea `photos_json`.
3. `npx wrangler r2 bucket create santa-card-media` (binding `MEDIA`).
4. `npx wrangler pages project create santa-card --production-branch main`
5. `npm run build` y `npx wrangler pages deploy dist --project-name santa-card --branch main`
6. Variables planas del proyecto: `PRICE_ARS` y `PUBLIC_SITE_URL` (la URL de Pages, sin barra final).
7. Secretos: `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET`. El webhook va a `https://<tu-dominio>/api/webhooks/mercadopago`, evento `payment`.

Si cambiás variables o secretos, volvé a desplegar para que tomen efecto.

## Cupo gratis

Workers y D1, en el plan gratis, se frenan solos al llegar al límite. R2 puede cobrarse si te pasás y hay un medio de pago cargado.

Por eso la app lleva su propia cuenta y, al acercarse al tope, deja de aceptar encargos nuevos. Las cartas ya pagas siguen. Las vistas previas sin pagar se borran solas. Los números se ajustan con las variables `QUOTA_*`.
