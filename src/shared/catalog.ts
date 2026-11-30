export const TEMPLATE = {
  slug: "carta-completa",
  name: "La carta de Nochebuena",
  durationMs: 30_000,
  maxAudioSeconds: 20,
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
  open: 1.5,
  photo: 3.2,
  year: 10.2,
  message: 17.6,
  sign: 24.4,
} as const;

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

export function behaviorLine(behavior: string): string {
  if (behavior in BEHAVIORS) return BEHAVIORS[behavior as Behavior].line;
  return BEHAVIORS.bien.line;
}
