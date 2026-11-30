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

export function cleanOptionalName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return "";
  if (name.length > 40 || !NAME.test(name)) return null;
  return name;
}

export function parseBehavior(raw: string): Behavior | null {
  if (raw === "muy_bien" || raw === "bien" || raw === "mejorar") return raw;
  return null;
}

export function cleanMessage(raw: string, hasAudio: boolean): string | null {
  const message = raw.trim().replace(/\r\n/g, "\n");
  if (hasAudio) return message.length > 400 ? null : "";
  if (message.length < 8 || message.length > 400) return null;
  return message;
}

export function readOrderFields(fields: {
  email: string;
  buyerName: string;
  childName: string;
  behavior: string;
  messageText: string;
  hasAudio: boolean;
  consent: boolean;
  honeypot: string;
}): { ok: true; value: OrderInput } | { ok: false; error: string } {
  if (fields.honeypot.trim()) return { ok: false, error: "No se pudo guardar el encargo." };
  if (!fields.consent) {
    return { ok: false, error: "Hace falta la autorización de un adulto responsable." };
  }
  const email = cleanEmail(fields.email);
  if (!email) return { ok: false, error: "El email no es válido." };
  const buyerName = cleanOptionalName(fields.buyerName);
  if (buyerName === null) return { ok: false, error: "Revisá el nombre de quien encarga." };
  const childName = cleanPersonName(fields.childName);
  if (!childName) return { ok: false, error: "Escribí el nombre del niño o la niña." };
  const behavior = parseBehavior(fields.behavior);
  if (!behavior) return { ok: false, error: "Elegí cómo se portó este año." };
  const messageText = cleanMessage(fields.messageText, fields.hasAudio);
  if (messageText === null) {
    return {
      ok: false,
      error: fields.hasAudio
        ? "El mensaje escrito es demasiado largo."
        : "El mensaje necesita entre 8 y 400 caracteres, o grabá un audio.",
    };
  }
  return {
    ok: true,
    value: { email, buyerName, childName, behavior, messageText, hasAudio: fields.hasAudio },
  };
}
