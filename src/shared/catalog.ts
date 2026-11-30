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
  drawing: 4.4,
  sign: 3.2,
  turn: 0.72,
} as const;

export type LetterClock = {
  includeMessage: boolean;
  audioSeconds: number;
  includeDrawing: boolean;
};

/** Hoja visible: libro dentro de un marco 9/16 con inset 7% 8%. */
export const LETTER_PAGE = { width: 189, height: 344 } as const;

export type LetterPage =
  | { kind: "cover" | "year" | "audio" | "drawing" | "message" | "sign"; at: number; turn: number | null; duration: number }
  | { kind: "photo"; photoIndex: number; at: number; turn: number | null; duration: number };

export type LetterScript = {
  pages: LetterPage[];
  durationMs: number;
  audioAt: number | null;
  hasMessage: boolean;
  hasAudio: boolean;
  hasDrawing: boolean;
};

export function letterClock(input: {
  messageText?: string;
  audioUrl?: string | null;
  audioSeconds?: number | null;
  drawingUrl?: string | null;
}): LetterClock {
  const raw = Number(input.audioSeconds ?? 0);
  const audioSeconds = input.audioUrl && Number.isFinite(raw) && raw > 0
    ? Math.min(TEMPLATE.maxAudioSeconds, raw)
    : 0;
  return {
    includeMessage: Boolean(input.messageText?.trim()),
    audioSeconds,
    includeDrawing: Boolean(input.drawingUrl),
  };
}

function hashSeed(seed: string) {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let next = state;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffledPhotoIndices(count: number, seed: string) {
  const indices = Array.from({ length: count }, (_, index) => index);
  const random = mulberry32(hashSeed(seed || "carta"));
  for (let index = indices.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = indices[index];
    indices[index] = indices[swap];
    indices[swap] = current;
  }
  return indices;
}

type PageSlot = { kind: "cover" | "year" | "audio" | "drawing" | "message" | "sign" } | { kind: "photo"; photoIndex: number };

export function letterScript(input: {
  orderId?: string;
  photoCount: number;
  messageText?: string;
  audioUrl?: string | null;
  audioSeconds?: number | null;
  drawingUrl?: string | null;
}): LetterScript {
  const clock = letterClock(input);
  const count = Math.min(TEMPLATE.maxPhotos, Math.max(0, input.photoCount));
  const audioSeconds = clock.audioSeconds > 0 ? Math.max(clock.audioSeconds, BEATS.turn) : 0;
  const photos = shuffledPhotoIndices(count, input.orderId || "carta").map((photoIndex) => ({
    kind: "photo" as const,
    photoIndex,
  }));
  const fillers: PageSlot[] = [{ kind: "year" }, ...photos];
  const tail: PageSlot[] = [];
  if (clock.includeDrawing) tail.push({ kind: "drawing" });
  if (clock.includeMessage) tail.push({ kind: "message" });
  tail.push({ kind: "sign" });
  const withAudio = audioSeconds > 0;
  const total = 1 + fillers.length + (withAudio ? 1 : 0) + tail.length;
  const slots: Array<PageSlot | null> = Array.from({ length: total }, () => null);
  slots[0] = { kind: "cover" };
  for (let index = 0; index < tail.length; index += 1) slots[total - tail.length + index] = tail[index];
  if (withAudio) {
    const lastFree = total - tail.length - 1;
    let want = Math.floor(total / 2);
    if (want < 1) want = 1;
    if (want > lastFree) want = Math.max(1, lastFree);
    slots[want] = { kind: "audio" };
  }
  let filler = 0;
  for (let index = 0; index < total; index += 1) {
    if (!slots[index]) slots[index] = fillers[filler++];
  }
  let cursor = 0;
  const pages: LetterPage[] = slots.map((slot, index) => {
    const kind = slot?.kind ?? "sign";
    const duration = kind === "cover"
      ? BEATS.cover
      : kind === "photo"
        ? BEATS.image
        : kind === "year"
          ? BEATS.year
          : kind === "audio"
            ? audioSeconds
            : kind === "drawing"
              ? BEATS.drawing
              : kind === "message"
                ? BEATS.message
                : BEATS.sign;
    const at = cursor;
    cursor += duration;
    const turn = index === total - 1 ? null : cursor - BEATS.turn;
    if (slot?.kind === "photo") return { kind: "photo" as const, photoIndex: slot.photoIndex, at, turn, duration };
    const plain = kind === "photo" ? "sign" : kind;
    return { kind: plain, at, turn, duration };
  });
  const audioPage = pages.find((page) => page.kind === "audio");
  return {
    pages,
    durationMs: Math.round(cursor * 1000),
    audioAt: audioPage ? audioPage.at : null,
    hasMessage: clock.includeMessage,
    hasAudio: withAudio,
    hasDrawing: clock.includeDrawing,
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
