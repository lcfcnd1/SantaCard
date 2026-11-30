import { formatArs, priceFromEnv, TEMPLATE } from "../../src/shared/catalog";
import type { Env } from "../env";
import { siteUrl } from "./http";
import { sendEmail } from "./smtp";

export type OrderRow = {
  id: string;
  email: string;
  buyer_name: string;
  child_name: string;
  behavior: string;
  wishes_json: string;
  message_text: string;
  photo_key: string;
  photos_json: string | null;
  audio_key: string | null;
  audio_seconds: number | null;
  drawing_key: string | null;
  status: string;
  preview_token: string;
  view_token: string;
  mp_preference_id: string | null;
  mp_payment_id: string | null;
  email_sent: number;
  created_at: string;
  paid_at: string | null;
};

export function present(order: OrderRow, token: string, watermark: boolean, priceLabel: string) {
  const keys = photoKeys(order);
  return {
    childName: order.child_name,
    buyerName: order.buyer_name,
    behavior: order.behavior,
    messageText: order.message_text.trim(),
    photoUrls: keys.map((key) => `/api/media/${encodeURIComponent(key)}?token=${token}`),
    audioUrl: order.audio_key ? `/api/media/${encodeURIComponent(order.audio_key)}?token=${token}` : null,
    audioSeconds: order.audio_key ? Number(order.audio_seconds ?? 0) : 0,
    drawingUrl: order.drawing_key ? `/api/media/${encodeURIComponent(order.drawing_key)}?token=${token}` : null,
    watermark,
    folio: order.view_token.slice(-4).toUpperCase(),
    status: order.status,
    priceLabel,
    orderId: order.id,
  };
}

function photoKeys(order: OrderRow) {
  if (order.photos_json) {
    try {
      const parsed = JSON.parse(order.photos_json) as unknown;
      if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string") && parsed.length) {
        return parsed;
      }
    } catch {
      /* la carta vieja guarda una sola foto */
    }
  }
  return [order.photo_key];
}

export async function findByPreview(env: Env, token: string) {
  return env.DB.prepare("SELECT * FROM orders WHERE preview_token = ?").bind(token).first<OrderRow>();
}

export async function findByView(env: Env, token: string) {
  return env.DB.prepare("SELECT * FROM orders WHERE view_token = ?").bind(token).first<OrderRow>();
}

export async function markPaid(env: Env, request: Request, order: OrderRow, paymentId: string) {
  if (order.status === "paid") return order;
  const now = new Date().toISOString();
  const result = await env.DB.prepare(
    "UPDATE orders SET status = 'paid', paid_at = ?, mp_payment_id = ? WHERE id = ? AND status != 'paid'",
  )
    .bind(now, paymentId, order.id)
    .run();
  if ((result.meta.changes ?? 0) < 1) {
    return (await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(order.id).first<OrderRow>()) ?? order;
  }
  return { ...order, status: "paid", paid_at: now, mp_payment_id: paymentId };
}

export async function sendMagicEmail(env: Env, request: Request, email: string, token: string) {
  const link = `${siteUrl(env, request)}/cuenta?token=${token}`;
  await sendEmail(env, {
    to: email,
    subject: "Tus encargos de Papá Noel",
    text: `Entrá a tus encargos con este link:\n${link}\n`,
    html: `<p>Entrá a tus encargos con este link:</p><p><a href="${link}">${link}</a></p>`,
  });
}

export function priceLabel(env: Env) {
  return formatArs(priceFromEnv(env.PRICE_ARS));
}

export function templatePrice(env: Env) {
  return priceFromEnv(env.PRICE_ARS);
}

export const templateName = TEMPLATE.name;
