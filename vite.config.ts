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

  /** Shared by dev server and `vite preview` so /ollama and /ocr-api work on :8080 and :4173. */
  const devPreviewProxy = {
    "/api": {
      target: "http://localhost:3001",
      changeOrigin: true,
    },
    // Route browser-side Ollama calls through Vite so SSH/port-forwarded
    // sessions still hit Ollama on the dev machine (not client localhost).
    "/ollama": {
      target: ollamaProxyTarget,
      changeOrigin: true,
      rewrite: (p: string) => p.replace(/^\/ollama/, ""),
      configure: (proxy) => {
        proxy.on("error", (err: NodeJS.ErrnoException, _req, res) => {
          if (!res || typeof (res as ServerResponse).writeHead !== "function") return;
          const out = res as ServerResponse;
          if (out.headersSent) return;
          const msg =
            err?.code === "ECONNREFUSED"
              ? `Nothing is listening at ${ollamaProxyTarget} (start Ollama: \`ollama serve\`, or set OLLAMA_PROXY_TARGET in .env).`
              : String(err?.message || err);
          out.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
          out.end(JSON.stringify({ error: "ollama_proxy", message: msg }));
        });
      },
    },
    "/ocr-api": {
      target: env.OCR_PROXY_TARGET || "http://127.0.0.1:8100",
      changeOrigin: true,
      rewrite: (p: string) => p.replace(/^\/ocr-api/, ""),
      configure: (proxy) => {
        proxy.on("error", (err, _req, res) => {
          if (!res || typeof (res as ServerResponse).writeHead !== "function") return;
          const out = res as ServerResponse;
          if (out.headersSent) return;
          out.writeHead(502, { "Content-Type": "application/json" });
          out.end(
            JSON.stringify({
              error: "ocr_proxy",
              message: `OCR server not reachable at ${env.OCR_PROXY_TARGET || "http://127.0.0.1:8100"}`,
            }),
          );
        });
      },
    },
  };

  return {
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
      proxy: devPreviewProxy,
    },
    preview: {
      port: 4173,
      proxy: devPreviewProxy,
    },
    plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
