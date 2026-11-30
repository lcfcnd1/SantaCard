import type { Behavior } from "./catalog";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME = /^[\p{L}\p{M}'’.\- ]+$/u;

export type OrderInput = {
  email: string;
  buyerName: string;
  childName: string;
  behavior: Behavior;
  messageText: string;
  hasAudio: boolean;
};

export function cleanEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (email.length > 120 || !EMAIL.test(email)) return null;
  return email;
}

export function cleanPersonName(raw: string, min = 2): string | null {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < min || name.length > 40) return null;
  if (!NAME.test(name)) return null;
  return name;
}

export function parseBehavior(raw: string): Behavior | null {
  if (raw === "muy_bien" || raw === "bien" || raw === "mejorar") return raw;
  return null;
}

export function cleanMessage(raw: string, includeMessage: boolean): string | null {
  if (!includeMessage) return "";
  const message = raw.trim().replace(/\r\n/g, "\n");
  if (message.length < 8 || message.length > 400) return null;
  return message;
}

export function readOrderFields(fields: {
  email: string;
  buyerName: string;
  childName: string;
  behavior: string;
  messageText: string;
  includeMessage: boolean;
  includeAudio: boolean;
  hasAudio: boolean;
  includeDrawing: boolean;
  hasDrawing: boolean;
  consent: boolean;
  honeypot: string;
}): { ok: true; value: OrderInput } | { ok: false; error: string } {
  if (fields.honeypot.trim()) return { ok: false, error: "No se pudo guardar el encargo." };
  if (!fields.consent) {
    return { ok: false, error: "Hace falta la autorización de un adulto responsable." };
  }
  const email = cleanEmail(fields.email);
  if (!email) return { ok: false, error: "El email no es válido." };
  const buyerName = cleanPersonName(fields.buyerName);
  if (!buyerName) return { ok: false, error: "Escribí tu nombre. Aparece en la tapa de la carta." };
  const childName = cleanPersonName(fields.childName);
  if (!childName) return { ok: false, error: "Escribí el nombre de quien recibe la carta." };
  const behavior = parseBehavior(fields.behavior);
  if (!behavior) return { ok: false, error: "Elegí cómo se portó este año." };
  if (fields.includeAudio && !fields.hasAudio) {
    return { ok: false, error: "Grabá el audio para sumar esa página, o destildala." };
  }
  if (fields.includeDrawing && !fields.hasDrawing) {
    return { ok: false, error: "Hacé un trazo en el dibujo para sumar esa página, o destildala." };
  }
  const messageText = cleanMessage(fields.messageText, fields.includeMessage);
  if (messageText === null) {
    return { ok: false, error: "El mensaje escrito necesita entre 8 y 400 caracteres, o destildá esa página." };
  }
  return {
    ok: true,
    value: { email, buyerName, childName, behavior, messageText, hasAudio: fields.includeAudio && fields.hasAudio },
  };
}
