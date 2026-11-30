import type { Env } from "../env";
import { noteApiRequest, quotaAllows, rateLimit } from "./quota";

const NAMES = new Set([
  "page_view",
  "start_create",
  "toggle_written",
  "toggle_audio",
  "toggle_drawing",
  "preview_view",
  "checkout_click",
  "payment_approved",
  "mp4_download",
]);

const SESSION = /^[A-Za-z0-9_-]{8,64}$/;
const ORDER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let ready: Promise<void> | null = null;

function ensureEvents(env: Env) {
  if (!ready) {
    ready = env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        name TEXT NOT NULL,
        order_id TEXT,
        created_at TEXT NOT NULL
      )`,
    ).run().then(() => undefined).catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

export async function recordEvent(env: Env, input: { sessionId: string; name: string; orderId?: string | null }) {
  if (!NAMES.has(input.name)) return;
  if (!SESSION.test(input.sessionId)) return;
  const orderId = input.orderId && ORDER.test(input.orderId) ? input.orderId : null;
  if (!(await quotaAllows(env))) return;
  await ensureEvents(env);
  if (input.name === "payment_approved" && orderId) {
    const existing = await env.DB.prepare(
      "SELECT id FROM events WHERE name = 'payment_approved' AND order_id = ? LIMIT 1",
    ).bind(orderId).first();
    if (existing) return;
  }
  await env.DB.prepare(
    "INSERT INTO events (session_id, name, order_id, created_at) VALUES (?, ?, ?, ?)",
  ).bind(input.sessionId, input.name, orderId, new Date().toISOString()).run();
  await noteApiRequest(env);
}

export async function acceptClientEvent(env: Env, request: Request) {
  if (!(await quotaAllows(env))) return new Response(null, { status: 204 });
  try {
    const ip = request.headers.get("cf-connecting-ip") || "local";
    await rateLimit(env, `event:${ip}`, 40);
  } catch {
    return new Response(null, { status: 204 });
  }
  const body = (await request.json().catch(() => null)) as { sessionId?: string; name?: string; orderId?: string | null } | null;
  if (!body?.sessionId || !body.name || body.name === "payment_approved") {
    return new Response(null, { status: 204 });
  }
  await recordEvent(env, { sessionId: body.sessionId, name: body.name, orderId: body.orderId });
  return new Response(null, { status: 204 });
}
