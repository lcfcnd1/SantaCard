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
  QUOTA_DAILY_REQUESTS?: string;
  QUOTA_MONTHLY_R2_CLASS_A?: string;
  QUOTA_MONTHLY_R2_CLASS_B?: string;
  QUOTA_R2_BYTES?: string;
  QUOTA_PREVIEW_TTL_HOURS?: string;
  QUOTA_ORDER_RATE_PER_MIN?: string;
  QUOTA_MEDIA_RATE_PER_MIN?: string;
  QUOTA_ORDER_BYTES?: string;
  ADMIN_KEY?: string;
}
