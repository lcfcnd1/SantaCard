/// <reference types="@cloudflare/workers-types" />
import type { Env } from "../env";
import { renderShell } from "../lib/shell";

export const onRequest: PagesFunction<Env> = (context) => renderShell(context);
