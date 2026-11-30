import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { priceFromEnv } from "./src/shared/catalog";
import { applyTokens, tokenValues } from "./src/shared/tokens";

function readDevVars(root: string) {
  const file = path.join(root, ".dev.vars");
  const example = path.join(root, ".dev.vars.example");
  const source = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : fs.readFileSync(example, "utf8");
  const vars: Record<string, string> = {};
  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    vars[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return vars;
}

function localTokens(root: string) {
  const vars = readDevVars(root);
  return tokenValues({
    siteUrl: vars.PUBLIC_SITE_URL || "http://localhost:5173",
    priceRaw: vars.PRICE_ARS,
    gsc: vars.GSC_VERIFICATION,
  });
}

function santaDev(): Plugin {
  return {
    name: "santa-dev",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const raw = req.url ?? "";
        const q = raw.indexOf("?");
        const pathname = q >= 0 ? raw.slice(0, q) : raw;
        const search = q >= 0 ? raw.slice(q) : "";
        if (pathname === "/sitemap.xml" || pathname === "/robots.txt") {
          const file = path.join(server.config.root, "public", pathname.slice(1));
          const body = applyTokens(fs.readFileSync(file, "utf8"), localTokens(server.config.root));
          res.setHeader("content-type", pathname.endsWith(".xml") ? "application/xml; charset=utf-8" : "text/plain; charset=utf-8");
          res.end(body);
          return;
        }
        if (/^\/(encargar|vista-previa|carta|cuenta|pago)(\/|$)/.test(pathname)) {
          req.url = `/shell.html${search}`;
        }
        next();
      });
    },
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        if (!ctx.server) return html;
        return applyTokens(html, localTokens(ctx.server.config.root));
      },
    },
  };
}

const root = process.cwd();
const buildPriceArs = String(priceFromEnv(readDevVars(root).PRICE_ARS));

export default defineConfig({
  plugins: [react(), santaDev()],
  define: {
    __SANTA_PRICE_ARS__: JSON.stringify(buildPriceArs),
  },
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        shell: "shell.html",
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8788",
        changeOrigin: true,
      },
    },
  },
});
