---
name: Carta Papá Noel
overview: "App en Cloudflare Pages (*.pages.dev, sin dominio) para encargar una carta animada de Papá Noel: vista previa con marca de agua, cobro con Mercado Pago, emails por SMTP de Gmail, MP4 en el navegador y una landing indexable para Google y redes. Infraestructura en los planes gratuitos."
todos:
  - id: scaffold
    content: Crear la app Vite + React en Cloudflare Pages, con D1 para pedidos y R2 para foto y audio, precio configurable
    status: completed
  - id: template-ui
    content: Diseñar la carta CSS vertical 9:16 con huecos de datos, marca de agua y línea de tiempo fija exportable
    status: completed
  - id: draft-flow
    content: Formulario (foto, deseos, comportamiento, texto o audio), borrador y vista previa
    status: completed
  - id: mercadopago
    content: Checkout Pro, retorno y webhook en pages.dev que solo entrega la carta limpia si el pago está aprobado
    status: completed
  - id: delivery
    content: Enviar por SMTP de Gmail el link secreto y el link de acceso a los encargos
    status: completed
  - id: renderer
    content: Botón Descargar que arma el MP4 en el navegador desde la misma línea de tiempo, sin guardarlo en el servidor
    status: completed
  - id: seo
    content: Landing en HTML estático con meta, Open Graph, datos estructurados, sitemap y robots; cartas y borradores en noindex
    status: completed
isProject: false
---

# Carta animada de Papá Noel

Primera versión de una tienda de una sola plantilla, hospedada en el plan gratuito de Cloudflare. El catálogo (precio, campos y pieza visual) queda modelado para sumar plantillas después sin rehacer el flujo.

La comisión de Mercado Pago por cada venta es aparte: el hospedaje, la base y los archivos quedan en cupos gratuitos.

## Infraestructura a costo cero

- Sitio en Cloudflare Pages, en una URL `https://<proyecto>.pages.dev`. No hace falta dominio propio. HTTPS incluido.
- La landing se publica como HTML estático, con el texto y las etiquetas ya en la primera respuesta. Google, WhatsApp, Facebook e Instagram leen eso sin ejecutar la app.
- Lógica de servidor en Pages Functions (el plan gratuito de Workers: del orden de 100.000 solicitudes por día). Los archivos estáticos de la página no consumen ese cupo.
- Pedidos en D1 (SQLite). En el plan gratuito, una base de hasta 500 MB, con lecturas y escrituras diarias de sobra para esta tienda.
- Foto y audio en R2, bucket privado. Cupo gratuito: 10 GB al mes, sin costo de egreso. La foto se comprime en el navegador antes de subirla y el audio se limita a unos 20 segundos.
- El MP4 no se guarda. Quien mira la carta lo genera en su propio navegador y lo descarga. Así no hace falta un servidor con Chrome ni ffmpeg.
- Secretos solo en Cloudflare: token de Mercado Pago, usuario de Gmail y contraseña de aplicación. Nunca en el repo.

Si un cupo gratuito se pasa (sobre todo los 10 GB de R2 o el tope diario de D1), Cloudflare empieza a limitar o a cobrar. Para una temporada chica, con fotos comprimidas, entra en cero.

## Qué compra la familia

- Producto digital, en español, para Argentina.
- Una plantilla completa, animada solo con CSS (sin IA ni video de actor). La app reemplaza foto, textos y audio.
- Formato vertical 9:16, pensado para ver en el teléfono y reenviar por WhatsApp.
- Campos de esta plantilla: nombre del niño o niña, comportamiento (muy bien / bien / a mejorar), hasta 3 deseos cortos, foto, y un mensaje de los padres que es texto o un audio grabado en el navegador (una de las dos).
- Precio en pesos, un solo número configurable por variable de entorno. No hay panel de admin en esta versión.

## Flujo

```mermaid
flowchart TD
  inicio[Landing en pages.dev] --> carga[Formulario foto y audio]
  carga --> previa[Vista previa con marca de agua]
  previa --> pago[Checkout Mercado Pago]
  pago --> webhook[Webhook solo si el pago esta aprobado]
  webhook --> mail[SMTP de Gmail con el link secreto]
  mail --> carta[Carta online sin marca]
  carta --> mp4[El navegador arma el MP4 y lo descarga]
```

- Antes de pagar ven la carta entera con sus datos y una marca de agua. Ese link de borrador no sirve para compartir la versión limpia.
- Al aprobarse el pago, quien tenga el link secreto abre la carta sin marca y sin cuenta. Los padres se lo reenvían a la familia.
- El email sale en cuanto el pago queda aprobado y lleva ese link. No lleva el video adjunto.
- En la carta hay un botón Descargar. El navegador recorre la animación y baja el archivo. Para bajarlo de nuevo, abren el mismo link y vuelven a generarlo.
- Para ver todos sus encargos, el comprador pide un link a su email. No hay contraseña.

## Email por SMTP de Gmail

Los mensajes salen de la cuenta de Gmail del proyecto. Pages Functions abre `smtp.gmail.com` en el puerto 465 (TLS) con la API de sockets de Workers. El puerto 25 está bloqueado en Cloudflare.

Hace falta verificación en dos pasos en esa cuenta y una contraseña de aplicación de Google (`GMAIL_USER`, `GMAIL_APP_PASSWORD`). El remitente que ve la familia es esa dirección de Gmail.

Gmail limita el envío de una cuenta personal a unos cientos de mensajes por día. Alcanza para arrancar. Los mails son cortos, en HTML, con el link y nada más.

## Armado del MP4 en el navegador

La plantilla tiene una duración fija (alrededor de 30 segundos), sin bucles infinitos ni azar. La misma línea de tiempo alimenta la animación CSS y la exportación.

Al descargar, el navegador dibuja cada frame en un canvas 1080×1920, mezcla el audio de los padres si existe y codifica un MP4 H.264 con WebCodecs, para que WhatsApp lo pueda reproducir. El archivo queda en el dispositivo: no se sube a R2.

Si ese navegador no puede codificar, la carta online sigue siendo la pieza que se comparte. La compra no depende del botón de descarga.

## SEO y redes

Lo que se indexa y se previsualiza es la tienda, no cada carta.

La home sale como HTML estático, en `lang="es-AR"`, con un solo H1, texto visible (qué es, cómo se encarga, qué incluye y el precio) y un bloque de preguntas frecuentes. Encima de eso:

- `<title>`, meta description y URL canónica apuntando a la dirección `pages.dev`.
- Open Graph y Twitter Card, con una imagen propia de 1200×630 (la marca de la carta, sin fotos de niños) para que el link se vea bien al compartirlo.
- Datos estructurados JSON-LD: `Product` con la oferta en pesos y `FAQPage` con las preguntas de la home.
- `sitemap.xml` solo con las URLs públicas y `robots.txt` que permite la home y cierra el resto.
- Un hueco para el código de Google Search Console, por variable de entorno, para dar de alta la propiedad `pages.dev` cuando esté publicada.

Las rutas de borrador, carta, encargos y la API responden `noindex, nofollow`. Si alguien pega el link de una carta en un chat, la tarjeta muestra el título genérico y la imagen de la marca, sin el nombre, la foto ni el mensaje del niño. Esas URLs no entran al sitemap.

## Cobro

Mercado Pago Checkout Pro: la app crea la preferencia, el comprador paga en MP y vuelve a `pages.dev`. Solo el webhook con firma válida y estado aprobado saca la marca de agua y dispara el email. Pagos pendientes o rechazados no entregan la carta limpia; el borrador se puede pagar de nuevo.

Credenciales por secreto de Cloudflare (`MP_ACCESS_TOKEN`, URL pública del webhook en `pages.dev`). La app habla con la API de Mercado Pago.

## Piezas a crear

Proyecto vacío hoy. Stack: Vite, React, TypeScript y Pages Functions, D1 y R2.

- Plantilla de la carta: animación y huecos (nombre, comportamiento, deseos, foto, mensaje o audio), con modo marca de agua y línea de tiempo para exportar.
- Encargo, subida de foto y audio, y vista previa del borrador.
- Ruta de la carta limpia, con `noindex` y tarjeta genérica para redes, más el botón de descarga.
- Home estática para buscadores y redes: textos, preguntas frecuentes, meta, Open Graph, JSON-LD, `sitemap.xml` y `robots.txt`.
- Preferencia de Mercado Pago, vuelta del checkout y webhook.
- Envío SMTP a Gmail: link secreto y link de acceso a los encargos.
- Página de encargos accesible solo con el link del email. Desde ahí se abre cada carta para verla o bajarla de nuevo.

En el formulario, un checkbox de los padres para autorizar el uso de la foto y el audio solo para armar esa carta. Esos archivos se sirven solo por los links del pedido.

## Fuera de esta versión

Más plantillas, dominio propio (al sumarlo se cambia la URL canónica), blog, panel de admin, cuentas con contraseña o Google, generación del MP4 en un servidor, carta en papel e IA.