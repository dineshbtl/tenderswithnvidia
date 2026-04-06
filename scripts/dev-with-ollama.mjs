/**
 * Runs `vite` for local dev. If Ollama is not already listening on 11434,
 * spawns `ollama serve` first (unless OLLAMA_AUTOSTART=false).
 *
 * Skip auto-start when using remote Ollama: OLLAMA_AUTOSTART=false npm run dev
 * Plain Vite only: npm run dev:vite
 */
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
// Load .env manually so dev-with-ollama can set OLLAMA_ORIGINS / OLLAMA_PROXY_TARGET for the child process.
const envPath = path.join(projectRoot, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\n|\r\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}
const viteCli = path.join(projectRoot, "node_modules", "vite", "bin", "vite.js");

const OLLAMA_PORT = 11434;
const OLLAMA_HOST = "127.0.0.1";
const READY_TIMEOUT_MS = 45_000;
const POLL_MS = 200;

function portOpen() {
  return new Promise((resolve) => {
    const socket = net.connect(OLLAMA_PORT, OLLAMA_HOST, () => {
      socket.end();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
  });
}

async function waitForOllama() {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await portOpen()) return true;
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  return false;
}

function spawnOllamaServe() {
  return spawn("ollama", ["serve"], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
}

function spawnVite() {
  return spawn(process.execPath, [viteCli], {
    stdio: "inherit",
    env: process.env,
    cwd: projectRoot,
  });
}

async function main() {
  const autostart = process.env.OLLAMA_AUTOSTART !== "false";
  let ollamaChild = null;

  // Ensure Ollama accepts local dev origins for browser-based dev, including network address.
  process.env.OLLAMA_ORIGINS =
    process.env.OLLAMA_ORIGINS ||
    "http://localhost:8080,http://127.0.0.1:8080,http://172.21.1.149:8080,http://172.21.1.103:8080";

  if (autostart) {
    if (await portOpen()) {
      console.log("[dev] Ollama already listening on 127.0.0.1:11434 — skipping ollama serve.");
    } else {
      console.log("[dev] Starting Ollama (ollama serve)…");
      ollamaChild = spawnOllamaServe();
      ollamaChild.on("error", (err) => {
        console.error("[dev] Could not run `ollama serve`: ", err.message);
        console.error("[dev] Install Ollama from https://ollama.com or add `ollama` to PATH, or use OLLAMA_AUTOSTART=false npm run dev.");
        process.exit(1);
      });

      const ready = await waitForOllama();
      if (!ready) {
        console.error("[dev] Timed out waiting for Ollama on :11434 (or `ollama serve` exited).");
        if (ollamaChild) ollamaChild.kill("SIGTERM");
        process.exit(1);
      }
      console.log("[dev] Ollama is ready.");
    }
  }

  const viteChild = spawnVite();
  viteChild.on("error", (err) => {
    console.error("[dev] Failed to start Vite:", err.message);
    if (ollamaChild) ollamaChild.kill("SIGTERM");
    process.exit(1);
  });

  const shutdown = (signal) => {
    viteChild.kill(signal);
    if (ollamaChild) ollamaChild.kill(signal);
  };

  viteChild.on("exit", (code, signal) => {
    if (ollamaChild) ollamaChild.kill("SIGTERM");
    if (signal) process.kill(process.pid, signal);
    else process.exit(code === null ? 0 : code);
  });

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
