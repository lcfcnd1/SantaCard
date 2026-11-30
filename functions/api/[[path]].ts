/// <reference types="@cloudflare/workers-types" />
import { TEMPLATE } from "../../src/shared/catalog";
import { cleanEmail, readOrderFields } from "../../src/shared/validate";
import type { Env } from "../env";
import { json, randomToken, siteUrl } from "../lib/http";
import { QuotaError, assertCanRead, assertCanStore, recordRead, recordStore, sweepUnpaid } from "../lib/quota";
import { acceptClientEvent, recordEvent } from "../lib/funnel";
import { createPreference, fetchPayment, paymentMatches, verifyWebhookSignature } from "../lib/mercadopago";
import {
  findByPreview,
  findByView,
  markPaid,
  present,
  priceLabel,
  sendMagicEmail,
  templateName,
  templatePrice,
  type OrderRow,
} from "../lib/orders";

export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const method = context.request.method;
  try {
    if (method === "GET" && parts[0] === "config") return config(context.env);
    if (method === "POST" && parts[0] === "orders" && parts.length === 1) return await createOrder(context);
    if (method === "GET" && parts[0] === "preview" && parts[1]) return await preview(context, parts[1]);
    if (method === "GET" && parts[0] === "view" && parts[1]) return await view(context, parts[1]);
    if (method === "GET" && parts[0] === "media" && parts[1]) return await media(context, parts[1], url);
    if (method === "POST" && parts[0] === "checkout") return await checkout(context);
    if (method === "POST" && parts[0] === "payments" && parts[1] === "sync") return await syncPayment(context);
    if (method === "POST" && parts[0] === "webhooks" && parts[1] === "mercadopago") return await webhook(context);
    if (method === "POST" && parts[0] === "magic") return await magic(context);
    if (method === "GET" && parts[0] === "account") return await account(context, url);
    if (method === "POST" && parts[0] === "account") return await accountByEmail(context);
    if (method === "POST" && parts[0] === "events" && parts.length === 1) return await acceptClientEvent(context.env, context.request);
    return json({ error: "No encontrado." }, 404);
  } catch (error) {
    console.error(error);
    if (error instanceof QuotaError || (error instanceof Error && error.name === "QuotaError")) {
      return json({ error: error.message }, 429);
    }
    const message = error instanceof Error ? error.message : "Error interno.";
    const status = message.startsWith("Mercado Pago") ? 502 : 500;
    return json({ error: message }, status);
  }
};

function config(env: Env) {
  return json({
    priceArs: templatePrice(env),
    priceLabel: priceLabel(env),
    templateName,
  });
}

async function createOrder(context: EventContext<Env, string, unknown>) {
  const form = await context.request.formData();
  const includeMessage = ["true", "on", "1"].includes(String(form.get("includeMessage") ?? ""));
  const includeAudio = ["true", "on", "1"].includes(String(form.get("includeAudio") ?? ""));
  const includeDrawing = ["true", "on", "1"].includes(String(form.get("includeDrawing") ?? ""));
  const audio = includeAudio ? form.get("audio") : null;
  const drawing = includeDrawing ? form.get("drawing") : null;
  const hasAudio = audio instanceof File && audio.size > 0;
  const hasDrawing = drawing instanceof File && drawing.size > 0;
  const parsed = readOrderFields({
    email: String(form.get("email") ?? ""),
    buyerName: String(form.get("buyerName") ?? ""),
    childName: String(form.get("childName") ?? ""),
    behavior: String(form.get("behavior") ?? ""),
    messageText: includeMessage ? String(form.get("messageText") ?? "") : "",
    includeMessage,
    includeAudio,
    hasAudio,
    includeDrawing,
    hasDrawing,
    consent: ["true", "on", "1"].includes(String(form.get("consent") ?? "")),
    honeypot: String(form.get("company") ?? ""),
  });
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const photos = form.getAll("photos").filter((item): item is File => item instanceof File && item.size > 0);
  if (photos.length < 1 || photos.length > 5) {
    return json({ error: "Subí entre 1 y 5 fotos. Cada una es una página." }, 400);
  }
  if (photos.some((photo) => photo.size > 2_000_000)) {
    return json({ error: "Cada foto tiene que pesar hasta 2 MB." }, 400);
  }
  if (photos.some((photo) => !["image/jpeg", "image/png", "image/webp"].includes(photo.type))) {
    return json({ error: "Las fotos tienen que ser JPG, PNG o WebP." }, 400);
  }
  if (hasAudio && audio instanceof File) {
    if (audio.size > 1_500_000) return json({ error: "El audio es demasiado pesado." }, 400);
    if (!audio.type.startsWith("audio/") && audio.type !== "video/webm") {
      return json({ error: "El audio tiene un formato que no podemos guardar." }, 400);
    }
  }
  if (hasDrawing && drawing instanceof File) {
    if (drawing.size > 2_000_000) return json({ error: "El dibujo es demasiado pesado." }, 400);
    if (drawing.type !== "image/png") return json({ error: "El dibujo tiene que ser PNG." }, 400);
  }

  const incomingBytes =
    photos.reduce((sum, photo) => sum + photo.size, 0) +
    (hasAudio && audio instanceof File ? audio.size : 0) +
    (hasDrawing && drawing instanceof File ? drawing.size : 0);
  const classA = photos.length + (hasAudio ? 1 : 0) + (hasDrawing ? 1 : 0);
  await sweepUnpaid(context.env);
  await assertCanStore(context.env, context.request, { bytes: incomingBytes, classA });

  const id = crypto.randomUUID();
  const previewToken = randomToken();
  const viewToken = randomToken();
  const photoKeys: string[] = [];
  for (let index = 0; index < photos.length; index += 1) {
    const photo = photos[index];
    const photoKey = `photo-${id}-${index}.jpg`;
    photoKeys.push(photoKey);
    await context.env.MEDIA.put(photoKey, await photo.arrayBuffer(), {
      httpMetadata: { contentType: photo.type || "image/jpeg" },
    });
  }
  const audioKey = hasAudio && audio instanceof File ? `audio-${id}` : null;
  let audioSeconds = 0;
  if (audioKey && audio instanceof File) {
    const rawSeconds = Number(form.get("audioSeconds"));
    audioSeconds = Number.isFinite(rawSeconds)
      ? Math.min(TEMPLATE.maxAudioSeconds, Math.max(0.1, rawSeconds))
      : TEMPLATE.maxAudioSeconds;
    await context.env.MEDIA.put(audioKey, await audio.arrayBuffer(), {
      httpMetadata: { contentType: audio.type || "audio/webm" },
    });
  }
  const drawingKey = hasDrawing && drawing instanceof File ? `drawing-${id}.png` : null;
  if (drawingKey && drawing instanceof File) {
    await context.env.MEDIA.put(drawingKey, await drawing.arrayBuffer(), {
      httpMetadata: { contentType: "image/png" },
    });
  }

  const value = parsed.value;
  await context.env.DB.prepare(
    `INSERT INTO orders (
      id, email, buyer_name, child_name, behavior, wishes_json, message_text,
      photo_key, photos_json, audio_key, audio_seconds, drawing_key, status, preview_token, view_token, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
  )
    .bind(
      id,
      value.email,
      value.buyerName,
      value.childName,
      value.behavior,
      "[]",
      value.messageText,
      photoKeys[0],
      JSON.stringify(photoKeys),
      audioKey,
      audioKey ? audioSeconds : null,
      drawingKey,
      previewToken,
      viewToken,
      new Date().toISOString(),
    )
    .run();

  await recordStore(context.env, { bytes: incomingBytes, classA });
  return json({ previewPath: `/vista-previa/${previewToken}` }, 201);
}

async function preview(context: EventContext<Env, string, unknown>, token: string) {
  const order = await findByPreview(context.env, token);
  if (!order) return json({ error: "No encontramos esa vista previa." }, 404);
  return json(present(order, token, true, priceLabel(context.env)));
}

async function view(context: EventContext<Env, string, unknown>, token: string) {
  const order = await findByView(context.env, token);
  if (!order || order.status !== "paid") {
    return json({ error: "La carta todavía no está disponible." }, 404);
  }
  return json(present(order, token, false, priceLabel(context.env)));
}

function orderIdFromMediaKey(key: string) {
  const match = key.match(/^(?:photo|audio|drawing)-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  return match?.[1] ?? null;
}

function orderOwnsKey(order: OrderRow, key: string) {
  if (order.photo_key === key || order.audio_key === key || order.drawing_key === key) return true;
  return Boolean(order.photos_json?.includes(`"${key}"`));
}

async function media(context: EventContext<Env, string, unknown>, key: string, url: URL) {
  const token = url.searchParams.get("token") ?? "";
  const orderId = orderIdFromMediaKey(key);
  const order = orderId
    ? await context.env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<OrderRow>()
    : null;
  if (!order || !orderOwnsKey(order, key)) return json({ error: "No encontrado." }, 404);
  const allowed = order.preview_token === token || (order.view_token === token && order.status === "paid");
  if (!allowed) return json({ error: "No autorizado." }, 403);
  await assertCanRead(context.env, context.request);
  const object = await context.env.MEDIA.get(key);
  if (object) await recordRead(context.env);
  if (!object) return json({ error: "No encontrado." }, 404);
  const headers = new Headers();
  headers.set("content-type", object.httpMetadata?.contentType || "application/octet-stream");
  headers.set("cache-control", "private, max-age=3600");
  headers.set("x-content-type-options", "nosniff");
  return new Response(object.body, { headers });
}

async function checkout(context: EventContext<Env, string, unknown>) {
  const body = (await context.request.json().catch(() => null)) as { previewToken?: string } | null;
  const order = body?.previewToken ? await findByPreview(context.env, body.previewToken) : null;
  if (!order) return json({ error: "No encontramos el encargo." }, 404);
  if (order.status === "paid") return json({ error: "Esta carta ya está paga." }, 409);

  if (!context.env.MP_ACCESS_TOKEN) {
    await markPaid(context.env, context.request, order, "simulado");
    return json({ viewPath: `/carta/${order.view_token}` });
  }

  const site = siteUrl(context.env, context.request);
  const preference = await createPreference(context.env, {
    orderId: order.id,
    title: `${templateName} para ${order.child_name}`,
    price: templatePrice(context.env),
    email: order.email,
    previewToken: order.preview_token,
    site,
  });
  await context.env.DB.prepare(
    "UPDATE orders SET status = 'pending_payment', mp_preference_id = ? WHERE id = ?",
  )
    .bind(preference.preferenceId, order.id)
    .run();
  return json({ initPoint: preference.initPoint });
}

async function syncPayment(context: EventContext<Env, string, unknown>) {
  const body = (await context.request.json().catch(() => null)) as { paymentId?: string; previewToken?: string } | null;
  if (!body?.paymentId || !body.previewToken) return json({ error: "Faltan datos del pago." }, 400);
  const order = await findByPreview(context.env, body.previewToken);
  if (!order) return json({ error: "No encontramos el encargo." }, 404);
  if (!context.env.MP_ACCESS_TOKEN) return json({ error: "Mercado Pago no está configurado." }, 400);
  const payment = await fetchPayment(context.env, body.paymentId);
  if (paymentMatches(payment, order.id, templatePrice(context.env))) {
    await markPaid(context.env, context.request, order, String(payment.id));
    return json({ status: "approved", viewPath: `/carta/${order.view_token}` });
  }
  return json({ status: payment.status, previewPath: `/vista-previa/${order.preview_token}` });
}

async function webhook(context: EventContext<Env, string, unknown>) {
  if (!context.env.MP_ACCESS_TOKEN) return json({ ok: true });
  const paymentId = await paymentIdFrom(context.request);
  if (!paymentId) return json({ ok: true });
  if (context.env.MP_WEBHOOK_SECRET) {
    const valid = await verifyWebhookSignature(context.request, paymentId, context.env.MP_WEBHOOK_SECRET);
    if (!valid) return json({ error: "Firma inválida." }, 401);
  }
  const payment = await fetchPayment(context.env, paymentId);
  if (payment.status !== "approved" || !payment.external_reference) return json({ ok: true });
  const order = await context.env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(payment.external_reference).first<OrderRow>();
  if (order && order.status !== "paid" && paymentMatches(payment, order.id, templatePrice(context.env))) {
    await markPaid(context.env, context.request, order, String(payment.id));
    await recordEvent(context.env, { sessionId: "servermp", name: "payment_approved", orderId: order.id });
  }
  return json({ ok: true });
}

async function paymentIdFrom(request: Request) {
  const url = new URL(request.url);
  const fromQuery = url.searchParams.get("data.id") || url.searchParams.get("id");
  if (request.method === "GET") return fromQuery;
  const body = (await request.json().catch(() => null)) as { data?: { id?: string | number } } | null;
  const fromBody = body?.data?.id;
  return fromBody ? String(fromBody) : fromQuery;
}

async function magic(context: EventContext<Env, string, unknown>) {
  const body = (await context.request.json().catch(() => null)) as { email?: string } | null;
  const email = cleanEmail(String(body?.email ?? ""));
  if (!email) return json({ error: "El email no es válido." }, 400);
  const existing = await context.env.DB.prepare("SELECT id FROM orders WHERE email = ? LIMIT 1").bind(email).first();
  if (existing) {
    const token = randomToken();
    const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    await context.env.DB.prepare("INSERT INTO magic_links (token, email, expires_at) VALUES (?, ?, ?)").bind(token, email, expires).run();
    await sendMagicEmail(context.env, context.request, email, token);
  }
  return json({ ok: true });
}

type AccountOrderRow = { child_name: string; status: string; view_token: string; created_at: string };

function presentAccountOrders(rows: AccountOrderRow[]) {
  return rows.map((order) => ({
    childName: order.child_name,
    status: order.status,
    createdAt: order.created_at,
    viewPath: order.status === "paid" ? `/carta/${order.view_token}` : null,
  }));
}

async function ordersForEmail(env: Env, email: string) {
  const result = await env.DB.prepare(
    "SELECT child_name, status, view_token, created_at FROM orders WHERE email = ? ORDER BY created_at DESC",
  )
    .bind(email)
    .all<AccountOrderRow>();
  return presentAccountOrders(result.results);
}

async function accountByEmail(context: EventContext<Env, string, unknown>) {
  const body = (await context.request.json().catch(() => null)) as { email?: string } | null;
  const email = cleanEmail(String(body?.email ?? ""));
  if (!email) return json({ error: "El email no es válido." }, 400);
  return json({ orders: await ordersForEmail(context.env, email) });
}

async function account(context: EventContext<Env, string, unknown>, url: URL) {
  const token = url.searchParams.get("token") ?? "";
  const link = await context.env.DB.prepare("SELECT email, expires_at FROM magic_links WHERE token = ?")
    .bind(token)
    .first<{ email: string; expires_at: string }>();
  if (!link || link.expires_at < new Date().toISOString()) {
    return json({ error: "El acceso venció o no existe. Pedí otro link." }, 401);
  }
  return json({ orders: await ordersForEmail(context.env, link.email) });
}
