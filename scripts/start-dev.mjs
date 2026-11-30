import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const API_URL = "http://127.0.0.1:8788/api/config";
const PORTS = [8788, 5173];

function ensureDevVars() {
  const target = path.join(root, ".dev.vars");
  if (fs.existsSync(target)) return;
  fs.copyFileSync(path.join(root, ".dev.vars.example"), target);
  console.log("Creé .dev.vars desde .dev.vars.example");
}

function freePorts(ports) {
  if (process.platform !== "win32") return;
  for (const port of ports) {
    try {
      const out = execSync(`netstat -ano | findstr ":${port}"`, { encoding: "utf8" });
      const pids = new Set();
      for (const line of out.split(/\r?\n/)) {
        if (!line.includes("LISTENING")) continue;
        const parts = line.trim().split(/\s+/);
        const pid = Number(parts[parts.length - 1]);
        if (pid > 0) pids.add(pid);
      }
      for (const pid of pids) {
        try {
          execSync(`taskkill //PID ${pid} //F`, { stdio: "ignore" });
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* port free */
    }
  }
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", shell: true, cwd: root });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} ${args.join(" ")} → código ${code}`))));
  });
}

async function waitForApi() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(API_URL);
      if (response.ok) {
        const body = await response.json();
        console.log(`\nAPI lista (precio: ${body.priceLabel ?? body.priceArs}).\n`);
        return;
      }
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("La API no respondió a tiempo en " + API_URL);
}

function spawnDetached(command, args) {
  return spawn(command, args, { stdio: "inherit", shell: true, cwd: root });
}

const children = [];

function shutdown() {
  for (const child of children) {
    try {
      child.kill("SIGTERM");
    } catch {
      /* ignore */
    }
  }
}

process.on("SIGINT", () => {
  shutdown();
  process.exit(0);
});
process.on("SIGTERM", () => {
  shutdown();
  process.exit(0);
});

ensureDevVars();
freePorts(PORTS);

console.log("Migrando D1 local…");
await run("npm", ["run", "db:migrate"]);

console.log("Build de dist + functions…");
await run("npm", ["run", "build"]);

const api = spawnDetached("npm", ["run", "api"]);
children.push(api);

await waitForApi();

console.log("Vite en http://localhost:5173 (proxy /api → 8788)\n");
const vite = spawnDetached("npm", ["run", "dev"]);
children.push(vite);

await new Promise((resolve) => {
  vite.on("exit", resolve);
  api.on("exit", resolve);
});

shutdown();