/// <reference types="@cloudflare/workers-types" />
import { applyTokens, tokenValues } from "../src/shared/tokens";
import type { Env } from "./env";

const PRIVATE = /^\/(encargar|shell|vista-previa|carta|cuenta|pago|api|admin)(\/|$)/;

export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const response = await context.next();
  const headers = new Headers(response.headers);
  if (PRIVATE.test(url.pathname)) headers.set("x-robots-tag", "noindex, nofollow");

  const type = headers.get("content-type") ?? "";
  const textual =
    url.pathname === "/" ||
    url.pathname === "/robots.txt" ||
    url.pathname === "/sitemap.xml" ||
    type.includes("html") ||
    type.includes("xml") ||
    type.includes("text/plain");
  if (!textual) return new Response(response.body, { status: response.status, statusText: response.statusText, headers });

  const body = applyTokens(
    await response.text(),
    tokenValues({
      siteUrl: context.env.PUBLIC_SITE_URL,
      priceRaw: context.env.PRICE_ARS,
      gsc: context.env.GSC_VERIFICATION,
      fallbackSite: url.origin,
    }),
  );
  headers.delete("content-length");
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
};
