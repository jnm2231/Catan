import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

import pkg from "./package.json";

function git(...args: string[]) {
  try {
    return execFileSync("git", args, {
      cwd: fileURLToPath(new URL(".", import.meta.url)),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

const head = git("rev-parse", "--verify", "HEAD");
const commit = head && /^[a-f0-9]{40}$/.test(head) ? head : null;
const changes = commit ? git("status", "--porcelain", "--untracked-files=normal") : null;

export default defineConfig({
  define: {
    __HEXIA_BUILD__: JSON.stringify({ version: pkg.version, commit, dirty: changes === null ? null : Boolean(changes) }),
  },
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://127.0.0.1:8787",
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
