/// <reference types="@cloudflare/workers-types" />
import type { Env } from "../env";

export async function renderShell(context: EventContext<Env, string, unknown>) {
  const url = new URL(context.request.url);
  url.pathname = "/shell.html";
  const asset = await context.env.ASSETS.fetch(new Request(url.toString(), { method: "GET" }));
  const headers = new Headers(asset.headers);
  headers.set("x-robots-tag", "noindex, nofollow");
  headers.set("cache-control", "no-store");
  return new Response(asset.body, { status: asset.status, headers });
}
