/// <reference types="@cloudflare/workers-types" />
import type { Env } from "../env";

const LABELS: Record<string, string> = {
  page_view: "Visitas al inicio",
  start_create: "Abren el formulario",
  toggle_written: "Activan mensaje",
  toggle_audio: "Activan audio",
  toggle_drawing: "Activan dibujo",
  preview_view: "Ven la vista previa",
  checkout_click: "Tocan pagar",
  payment_approved: "Pagos acreditados",
  mp4_download: "Bajan el MP4",
};

type CountRow = { name: string; n: number; sessions: number; orders: number };
type DayRow = { day: string; name: string; n: number };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

function pct(part: number, whole: number) {
  if (!whole) return "—";
  return `${Math.round((part / whole) * 100)}%`;
}

function leave(part: number, whole: number) {
  if (!whole) return "—";
  return `${Math.round((1 - part / whole) * 100)}% se va`;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const provided = url.searchParams.get("key") || context.request.headers.get("x-admin-key") || "";
  if (!context.env.ADMIN_KEY || provided !== context.env.ADMIN_KEY) {
    return new Response("No autorizado.", { status: 401, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
  await context.env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      name TEXT NOT NULL,
      order_id TEXT,
      created_at TEXT NOT NULL
    )`,
  ).run();
  const totals = await context.env.DB.prepare(
    `SELECT name, count(*) AS n, count(DISTINCT session_id) AS sessions, count(DISTINCT order_id) AS orders
     FROM events GROUP BY name`,
  ).all<CountRow>();
  const days = await context.env.DB.prepare(
    `SELECT substr(created_at, 1, 10) AS day, name, count(*) AS n
     FROM events GROUP BY day, name ORDER BY day DESC, name LIMIT 200`,
  ).all<DayRow>();
  const byName = new Map(totals.results.map((row) => [row.name, row]));
  const visits = byName.get("page_view")?.sessions ?? 0;
  const start = byName.get("start_create")?.sessions ?? 0;
  const preview = byName.get("preview_view")?.sessions ?? 0;
  const checkout = byName.get("checkout_click")?.sessions ?? 0;
  const paid = byName.get("payment_approved")?.orders ?? 0;
  const steps = [
    ["Visitas", visits, visits],
    ["Empiezan la carta", start, visits],
    ["Ven la vista previa", preview, start],
    ["Tocan pagar", checkout, preview],
    ["Pago acreditado", paid, checkout],
  ] as const;
  const dayNames = [...new Set(days.results.map((row) => row.day))];
  const body = `<!doctype html>
<html lang="es-AR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Embudo · Carta de Papá Noel</title>
  <style>
    body { margin: 0; font-family: Georgia, serif; background: #07140f; color: #f7f1e4; }
    main { width: min(880px, calc(100% - 2rem)); margin: 2rem auto 4rem; }
    h1 { font-weight: 560; letter-spacing: -0.03em; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 0.55rem 0.4rem; border-bottom: 1px solid rgba(198,161,90,.35); }
    .muted { color: #ddcfb4; }
  </style>
</head>
<body>
  <main>
    <p class="muted">Embudo anónimo. Sin emails ni IP.</p>
    <h1>Cómo viene la carta</h1>
    <table>
      <thead><tr><th>Paso</th><th>Personas</th><th>Siguen</th><th>Se van</th></tr></thead>
      <tbody>
        ${steps.map(([label, count, base], index) => `<tr><td>${label}</td><td>${count}</td><td>${index === 0 ? "100%" : pct(count, base)}</td><td>${index === 0 ? "—" : leave(count, base)}</td></tr>`).join("")}
      </tbody>
    </table>
    <h2>Por día</h2>
    <table>
      <thead><tr><th>Día</th><th>Qué pasó</th><th>Veces</th></tr></thead>
      <tbody>
        ${days.results.map((row) => `<tr><td>${escapeHtml(row.day)}</td><td>${escapeHtml(LABELS[row.name] || row.name)}</td><td>${row.n}</td></tr>`).join("") || "<tr><td colspan='3'>Todavía no hay eventos.</td></tr>"}
      </tbody>
    </table>
    <p class="muted">${dayNames.length} días con datos.</p>
  </main>
</body>
</html>`;
  return new Response(body, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
};
