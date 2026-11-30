import { formatArs, priceFromEnv } from "./catalog";

export type TokenValues = {
  siteUrl: string;
  priceArs: number;
  gsc: string;
};

export function tokenValues(raw: {
  siteUrl?: string;
  priceRaw?: string;
  gsc?: string;
  fallbackSite?: string;
}): TokenValues {
  const siteUrl = (raw.siteUrl || raw.fallbackSite || "").replace(/\/$/, "");
  return {
    siteUrl,
    priceArs: priceFromEnv(raw.priceRaw),
    gsc: (raw.gsc ?? "").trim(),
  };
}

export function applyTokens(input: string, values: TokenValues): string {
  let output = input
    .replaceAll("__SITE_URL__", values.siteUrl)
    .replaceAll("__PRICE_LABEL__", formatArs(values.priceArs))
    .replaceAll("__PRICE_NUMBER__", String(values.priceArs));
  if (!values.gsc) {
    output = output.replace(/\s*<meta name="google-site-verification"[^>]*>\s*/g, "\n");
  } else {
    output = output.replaceAll("__GSC_CONTENT__", values.gsc.replace(/["<>]/g, ""));
  }
  return output;
}
