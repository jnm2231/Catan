import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.resolve(scriptDir, "..");
const localXdgConfig = path.join(workerDir, ".wrangler", "xdg");
const localLogPath = path.join(workerDir, ".wrangler", "logs");

fs.mkdirSync(localXdgConfig, { recursive: true });
fs.mkdirSync(localLogPath, { recursive: true });

const env = {
  ...process.env,
  XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME ?? localXdgConfig,
  WRANGLER_LOG: process.env.WRANGLER_LOG ?? "none",
  WRANGLER_SEND_METRICS: process.env.WRANGLER_SEND_METRICS ?? "false",
};

const args = process.argv.slice(2);
const wranglerJs = path.resolve(workerDir, "node_modules", "wrangler", "bin", "wrangler.js");

const child = spawn(process.execPath, [wranglerJs, ...args], {
  cwd: workerDir,
  env,
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
