import type { Env } from "../env";

export type MpPayment = {
  id: number | string;
  status: string;
  external_reference?: string;
  transaction_amount?: number;
  currency_id?: string;
};

export async function createPreference(
  env: Env,
  input: { orderId: string; title: string; price: number; email: string; previewToken: string; site: string },
) {
  const response = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.MP_ACCESS_TOKEN}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      items: [
        {
          id: "carta-completa",
          title: input.title,
          quantity: 1,
          currency_id: "ARS",
          unit_price: input.price,
        },
      ],
      payer: { email: input.email },
      external_reference: input.orderId,
      back_urls: {
        success: `${input.site}/pago/retorno?borrador=${input.previewToken}`,
        pending: `${input.site}/pago/retorno?borrador=${input.previewToken}`,
        failure: `${input.site}/pago/retorno?borrador=${input.previewToken}`,
      },
      auto_return: "approved",
      notification_url: `${input.site}/api/webhooks/mercadopago`,
      statement_descriptor: "PAPA NOEL",
    }),
  });
  const data = (await response.json().catch(() => ({}))) as { init_point?: string; id?: string; message?: string };
  if (!response.ok || !data.init_point || !data.id) {
    throw new Error(data.message || "Mercado Pago no pudo iniciar el cobro.");
  }
  return { initPoint: data.init_point, preferenceId: data.id };
}

export async function fetchPayment(env: Env, paymentId: string): Promise<MpPayment> {
  const response = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: { authorization: `Bearer ${env.MP_ACCESS_TOKEN}` },
  });
  if (!response.ok) throw new Error("Mercado Pago no devolvió el pago.");
  return response.json() as Promise<MpPayment>;
}

export function paymentMatches(payment: MpPayment, orderId: string, price: number) {
  return (
    payment.status === "approved" &&
    payment.external_reference === orderId &&
    payment.currency_id === "ARS" &&
    Number(payment.transaction_amount) === price
  );
}

export async function verifyWebhookSignature(request: Request, paymentId: string, secret: string) {
  const header = request.headers.get("x-signature") ?? "";
  const requestId = request.headers.get("x-request-id") ?? "";
  const parts = new Map(
    header.split(",").map((piece) => {
      const [key, ...rest] = piece.split("=");
      return [key?.trim() ?? "", rest.join("=").trim()] as const;
    }),
  );
  const ts = parts.get("ts");
  const signature = parts.get("v1");
  if (!ts || !signature) return false;
  const manifest = `id:${paymentId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifest));
  const hex = [...new Uint8Array(mac)].map((item) => item.toString(16).padStart(2, "0")).join("");
  return hex === signature;
}
