import type { Env } from "../env";

const FULL_MESSAGE = "Ahora no podemos guardar encargos nuevos: llegamos al cupo gratuito. Las cartas ya pagas siguen disponibles.";
const RATE_MESSAGE = "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo.";

export class QuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuotaError";
  }
}

type Limits = {
  dailyRequests: number;
  monthlyClassA: number;
  monthlyClassB: number;
  storageBytes: number;
  previewTtlHours: number;
  orderRatePerMin: number;
  mediaRatePerMin: number;
  orderBytes: number;
};

function num(raw: string | undefined, fallback: number) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.floor(value);
}

export function quotaLimits(env: Env): Limits {
  return {
    dailyRequests: num(env.QUOTA_DAILY_REQUESTS, 20_000),
    monthlyClassA: num(env.QUOTA_MONTHLY_R2_CLASS_A, 800_000),
    monthlyClassB: num(env.QUOTA_MONTHLY_R2_CLASS_B, 8_000_000),
    storageBytes: num(env.QUOTA_R2_BYTES, 8_000_000_000),
    previewTtlHours: num(env.QUOTA_PREVIEW_TTL_HOURS, 72),
    orderRatePerMin: num(env.QUOTA_ORDER_RATE_PER_MIN, 6),
    mediaRatePerMin: num(env.QUOTA_MEDIA_RATE_PER_MIN, 90),
    orderBytes: num(env.QUOTA_ORDER_BYTES, 12_000_000),
  };
}

function dayPeriod(now = new Date()) {
  return `day:${now.toISOString().slice(0, 10)}`;
}

function monthPeriod(now = new Date()) {
  return `month:${now.toISOString().slice(0, 7)}`;
}

let ready: Promise<void> | null = null;

function ensureSchema(env: Env) {
  if (!ready) {
    ready = (async () => {
      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS usage_meter (
          period TEXT PRIMARY KEY,
          requests INTEGER NOT NULL DEFAULT 0,
          class_a INTEGER NOT NULL DEFAULT 0,
          class_b INTEGER NOT NULL DEFAULT 0,
          bytes INTEGER NOT NULL DEFAULT 0
        )`,
      ).run();
      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS rate_hits (
          key TEXT PRIMARY KEY,
          hits INTEGER NOT NULL,
          reset_at INTEGER NOT NULL
        )`,
      ).run();
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

async function readMeter(env: Env, period: string) {
  await ensureSchema(env);
  return env.DB.prepare("SELECT requests, class_a, class_b, bytes FROM usage_meter WHERE period = ?")
    .bind(period)
    .first<{ requests: number; class_a: number; class_b: number; bytes: number }>();
}

async function addMeter(env: Env, period: string, patch: { requests?: number; classA?: number; classB?: number; bytes?: number }) {
  await ensureSchema(env);
  const requests = patch.requests ?? 0;
  const classA = patch.classA ?? 0;
  const classB = patch.classB ?? 0;
  const bytes = patch.bytes ?? 0;
  await env.DB.prepare(
    `INSERT INTO usage_meter (period, requests, class_a, class_b, bytes) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(period) DO UPDATE SET
       requests = requests + excluded.requests,
       class_a = class_a + excluded.class_a,
       class_b = class_b + excluded.class_b,
       bytes = MAX(0, bytes + excluded.bytes)`,
  )
    .bind(period, requests, classA, classB, bytes)
    .run();
}

export function clientIp(request: Request) {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export async function rateLimit(env: Env, key: string, limit: number) {
  await ensureSchema(env);
  const now = Date.now();
  const windowId = `${key}:${Math.floor(now / 60_000)}`;
  await env.DB.prepare(
    `INSERT INTO rate_hits (key, hits, reset_at) VALUES (?, 1, ?)
     ON CONFLICT(key) DO UPDATE SET hits = hits + 1`,
  )
    .bind(windowId, now + 120_000)
    .run();
  const row = await env.DB.prepare("SELECT hits FROM rate_hits WHERE key = ?").bind(windowId).first<{ hits: number }>();
  if ((row?.hits ?? 1) > limit) throw new QuotaError(RATE_MESSAGE);
  if (Math.random() < 0.02) {
    await env.DB.prepare("DELETE FROM rate_hits WHERE reset_at < ?").bind(now).run();
  }
}

async function ensureStorageBaseline(env: Env) {
  await ensureSchema(env);
  const existing = await env.DB.prepare("SELECT period FROM usage_meter WHERE period = 'storage'").first();
  if (existing) return;
  let bytes = 0;
  let cursor: string | undefined;
  try {
    for (let page = 0; page < 15; page += 1) {
      const listed = await env.MEDIA.list({ cursor, limit: 200 });
      for (const object of listed.objects) bytes += object.size;
      if (!listed.truncated) break;
      cursor = listed.cursor;
    }
  } catch (error) {
    console.error("No se pudo medir el almacenamiento", error);
  }
  await env.DB.prepare(
    `INSERT INTO usage_meter (period, requests, class_a, class_b, bytes) VALUES ('storage', 0, 0, 0, ?)
     ON CONFLICT(period) DO NOTHING`,
  )
    .bind(bytes)
    .run();
}

export async function assertCanStore(env: Env, request: Request, incoming: { bytes: number; classA: number }) {
  const limits = quotaLimits(env);
  if (incoming.bytes > limits.orderBytes) {
    throw new QuotaError("El encargo pesa demasiado. Usá fotos más chicas o menos archivos.");
  }
  await rateLimit(env, `order:${clientIp(request)}`, limits.orderRatePerMin);
  await ensureStorageBaseline(env);
  const [day, month, storage] = await Promise.all([
    readMeter(env, dayPeriod()),
    readMeter(env, monthPeriod()),
    readMeter(env, "storage"),
  ]);
  if ((day?.requests ?? 0) >= limits.dailyRequests) throw new QuotaError(FULL_MESSAGE);
  if ((month?.class_a ?? 0) + incoming.classA > limits.monthlyClassA) throw new QuotaError(FULL_MESSAGE);
  if ((storage?.bytes ?? 0) + incoming.bytes > limits.storageBytes) throw new QuotaError(FULL_MESSAGE);
}

export async function recordStore(env: Env, incoming: { bytes: number; classA: number }) {
  await addMeter(env, dayPeriod(), { requests: 1 });
  await addMeter(env, monthPeriod(), { classA: incoming.classA });
  await addMeter(env, "storage", { bytes: incoming.bytes });
}

export async function assertCanRead(env: Env, request: Request) {
  const limits = quotaLimits(env);
  await rateLimit(env, `media:${clientIp(request)}`, limits.mediaRatePerMin);
  const [day, month] = await Promise.all([readMeter(env, dayPeriod()), readMeter(env, monthPeriod())]);
  if ((day?.requests ?? 0) >= limits.dailyRequests) throw new QuotaError(FULL_MESSAGE);
  if ((month?.class_b ?? 0) >= limits.monthlyClassB) throw new QuotaError(FULL_MESSAGE);
}

export async function recordRead(env: Env) {
  await addMeter(env, dayPeriod(), { requests: 1 });
  await addMeter(env, monthPeriod(), { classB: 1 });
}

export async function quotaAllows(env: Env) {
  try {
    await ensureSchema(env);
    const day = await readMeter(env, dayPeriod());
    return (day?.requests ?? 0) < quotaLimits(env).dailyRequests;
  } catch {
    return false;
  }
}

export async function noteApiRequest(env: Env) {
  await addMeter(env, dayPeriod(), { requests: 1 });
}

type DraftRow = {
  id: string;
  photo_key: string;
  photos_json: string | null;
  audio_key: string | null;
  drawing_key: string | null;
};

function mediaKeys(row: DraftRow) {
  const keys = new Set<string>();
  if (row.photo_key) keys.add(row.photo_key);
  if (row.audio_key) keys.add(row.audio_key);
  if (row.drawing_key) keys.add(row.drawing_key);
  if (row.photos_json) {
    try {
      const parsed = JSON.parse(row.photos_json) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === "string" && item) keys.add(item);
        }
      }
    } catch {
      /* sigue con las claves sueltas */
    }
  }
  return [...keys];
}

export async function sweepUnpaid(env: Env) {
  const limits = quotaLimits(env);
  const cutoff = new Date(Date.now() - limits.previewTtlHours * 60 * 60 * 1000).toISOString();
  await ensureSchema(env);
  const rows = await env.DB.prepare(
    `SELECT id, photo_key, photos_json, audio_key, drawing_key
     FROM orders WHERE status != 'paid' AND created_at < ? LIMIT 8`,
  )
    .bind(cutoff)
    .all<DraftRow>();
  for (const row of rows.results) {
    let bytes = 0;
    for (const key of mediaKeys(row)) {
      try {
        const head = await env.MEDIA.head(key);
        if (head) bytes += head.size;
        await env.MEDIA.delete(key);
      } catch (error) {
        console.error("No se pudo borrar un archivo vencido", error);
      }
    }
    await env.DB.prepare("DELETE FROM orders WHERE id = ? AND status != 'paid'").bind(row.id).run();
    if (bytes) await addMeter(env, "storage", { bytes: -bytes });
  }
}
