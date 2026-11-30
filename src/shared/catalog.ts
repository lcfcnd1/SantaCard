export const TEMPLATE = {
  slug: "carta-completa",
  name: "La carta de Nochebuena",
  maxAudioSeconds: 20,
  maxPhotos: 5,
} as const;

export const DEFAULT_PRICE_ARS = 15000;

export const BEHAVIORS = {
  muy_bien: {
    label: "Se portó de maravilla",
    line: "Este año te portaste de maravilla. En el Polo Norte lo anoté con una estrella dorada.",
  },
  bien: {
    label: "Se portó bien",
    line: "Te portaste bien, y eso también cuenta. Seguí así, que desde el trineo se nota.",
  },
  mejorar: {
    label: "Puede mejorar",
    line: "Hubo días muy buenos y otros para practicar. Igual te guardé un lugar, con un pedido chiquito: el año que viene, un poco más de cuidado.",
  },
} as const;

export type Behavior = keyof typeof BEHAVIORS;

export const BEATS = {
  cover: 4.4,
  image: 3.8,
  year: 3.6,
  message: 4.4,
  sign: 3.2,
  turn: 0.72,
} as const;

export type LetterTimeline = {
  coverTurn: number;
  imageTurns: number[];
  yearTurn: number;
  messageTurn: number;
  signTurn: number;
  messageAt: number;
  durationMs: number;
};

export function letterTimeline(imageCount: number): LetterTimeline {
  const count = Math.min(TEMPLATE.maxPhotos, Math.max(1, imageCount));
  const imagesStart = BEATS.cover;
  const imageTurns = Array.from({ length: count }, (_, index) => imagesStart + (index + 1) * BEATS.image - BEATS.turn);
  const yearAt = imagesStart + count * BEATS.image;
  const messageAt = yearAt + BEATS.year;
  const signAt = messageAt + BEATS.message;
  return {
    coverTurn: BEATS.cover - BEATS.turn,
    imageTurns,
    yearTurn: yearAt + BEATS.year - BEATS.turn,
    messageTurn: messageAt + BEATS.message - BEATS.turn,
    signTurn: signAt + BEATS.sign - BEATS.turn,
    messageAt,
    durationMs: Math.round((signAt + BEATS.sign) * 1000),
  };
}

export function priceFromEnv(raw: string | undefined): number {
  const n = Number(raw ?? DEFAULT_PRICE_ARS);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_PRICE_ARS;
  return Math.round(n);
}

export function formatArs(amount: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Etiqueta inicial en el cliente hasta que responde /api/config (vite inyecta PRICE_ARS del build). */
export function clientFallbackPriceLabel(): string {
  const raw = typeof __SANTA_PRICE_ARS__ !== "undefined" ? __SANTA_PRICE_ARS__ : undefined;
  return formatArs(priceFromEnv(raw));
}

export function behaviorLine(behavior: string): string {
  if (behavior in BEHAVIORS) return BEHAVIORS[behavior as Behavior].line;
  return BEHAVIORS.bien.line;
}
