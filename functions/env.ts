/// <reference types="@cloudflare/workers-types" />

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  MP_ACCESS_TOKEN?: string;
  PUBLIC_SITE_URL?: string;
  PRICE_ARS?: string;
  GMAIL_USER?: string;
  GMAIL_APP_PASSWORD?: string;
  GSC_VERIFICATION?: string;
  MP_WEBHOOK_SECRET?: string;
}
