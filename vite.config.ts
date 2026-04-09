import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import type { ServerResponse } from "http";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // Where the dev server forwards /ollama → (Ollama default port 11434). Override if Ollama runs on another host.
  const ollamaProxyTarget = (env.OLLAMA_PROXY_TARGET || "http://127.0.0.1:11434").replace(/\/$/, "");

  return {
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
      proxy: {
        "/api": {
          target: "http://localhost:3001",
          changeOrigin: true,
        },
        // Route browser-side Ollama calls through Vite so SSH/port-forwarded
        // sessions still hit Ollama on the dev machine (not client localhost).
        "/ollama": {
          target: ollamaProxyTarget,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/ollama/, ""),
          configure: (proxy) => {
            proxy.on("error", (err: NodeJS.ErrnoException, _req, res) => {
              if (!res || typeof (res as ServerResponse).writeHead !== "function") return;
              const out = res as ServerResponse;
              if (out.headersSent) return;
              const msg =
                err?.code === "ECONNREFUSED"
                  ? `Nothing is listening at ${ollamaProxyTarget} (Ollama not running there, or wrong OLLAMA_PROXY_TARGET in .env).`
                  : String(err?.message || err);
              out.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
              out.end(JSON.stringify({ error: "ollama_proxy", message: msg }));
            });
          },
        },
        // Route OCR calls to the Docling server
        "/ocr-api": {
          target: env.OCR_PROXY_TARGET || "http://127.0.0.1:8000",
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/ocr-api/, ""),
          configure: (proxy) => {
            proxy.on("error", (err, _req, res) => {
              if (!res || typeof (res as ServerResponse).writeHead !== "function") return;
              const out = res as ServerResponse;
              if (out.headersSent) return;
              out.writeHead(502, { "Content-Type": "application/json" });
              out.end(JSON.stringify({ error: "ocr_proxy", message: `OCR server not reachable at ${env.OCR_PROXY_TARGET || "http://127.0.0.1:8000"}` }));
            });
          },
        },
      },
    },
    plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
