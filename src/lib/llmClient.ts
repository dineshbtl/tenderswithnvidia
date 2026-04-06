/**
 * Shared LLM client: Groq (cloud) or local Ollama.
 * Set VITE_USE_OLLAMA=true to use Ollama on this machine (default http://localhost:11434).
 */

const OLLAMA_DEFAULT_BASE = "http://localhost:11434";
const OLLAMA_DEFAULT_MODEL = "llama3.2";
const GROQ_DEFAULT_MODEL = "llama-3.3-70b-versatile";

function formatOllamaHttpError(response: Response, body: string): string {
  const statusLine = [response.status, response.statusText].filter(Boolean).join(" ");
  const parsed = tryParseProxyJson(body);
  if (parsed) return `${statusLine} — ${parsed}`;
  const snippet = body?.trim() ? body.trim() : "(empty response body)";
  return `${statusLine} — ${snippet}`;
}

function tryParseProxyJson(body: string): string | null {
  const t = body?.trim();
  if (!t || t[0] !== "{") return null;
  try {
    const o = JSON.parse(t) as { error?: string; message?: string };
    if (o.error === "ollama_proxy" && o.message) return o.message;
  } catch {
    // ignore
  }
  return null;
}

/** When chat fails with an empty or opaque error, probe GET /api/tags to separate proxy/down vs model/chat failure. */
async function ollamaChatFailureHint(baseUrl: string, status: number, rawText: string): Promise<string> {
  if (![500, 502, 503, 504].includes(status)) return "";
  if (tryParseProxyJson(rawText)) return "";
  if (rawText.trim()) return "";

  try {
    const probe = await fetch(`${baseUrl}/api/tags`, { method: "GET" });
    if (probe.ok) {
      return " Ollama answered GET /api/tags, so the server is up; this error is likely from the chat request (model load, memory, or prompt size). Try `ollama logs` on the host running Ollama.";
    }
    const probeText = await probe.text();
    return ` GET /api/tags returned ${probe.status}${probeText ? `: ${probeText.slice(0, 200)}` : ""}. Check that Ollama is running and, if it is on another machine, set OLLAMA_PROXY_TARGET=http://<that-host>:11434 in .env and restart the dev server.`;
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    return ` Could not reach ${baseUrl}/api/tags (${m}). Set OLLAMA_PROXY_TARGET to the host where Ollama listens (port 11434) or use VITE_OLLAMA_BASE_URL=http://127.0.0.1:11434 when the app and Ollama run on the same machine.`;
  }
}

export type LLMProvider = "groq" | "ollama";

export interface LLMConfig {
  provider: LLMProvider;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}

export interface LLMDebugInfo {
  provider: LLMProvider;
  model: string;
  baseUrl?: string;
  browserHost?: string;
}

/**
 * Resolves which LLM to use from env.
 * Ollama is used when VITE_USE_OLLAMA is set to "true" (case-insensitive).
 */
export function getLLMConfig(): LLMConfig {
  const useOllama = (import.meta.env.VITE_USE_OLLAMA ?? "").toString().toLowerCase() === "true";

  if (useOllama) {
    const rawBaseUrl = (import.meta.env.VITE_OLLAMA_BASE_URL ?? OLLAMA_DEFAULT_BASE)
      .toString()
      .trim();

    // Support Vite proxy path (/ollama) for browser-based dev.
    // Keep /ollama as-is for the client so the Vite proxy layer handles cross-origin routing.
    let baseUrl = rawBaseUrl;
    if (baseUrl !== "/ollama") {
      baseUrl = baseUrl.replace(/\/$/, "");
    }

    const model = (import.meta.env.VITE_OLLAMA_MODEL ?? OLLAMA_DEFAULT_MODEL).toString().trim();
    return { provider: "ollama", model, baseUrl };
  }

  const apiKey = import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey || apiKey === "your-groq-api-key-here") {
    throw new Error("GROQ_KEY_MISSING");
  }
  const model = (import.meta.env.VITE_GROQ_MODEL ?? GROQ_DEFAULT_MODEL).toString().trim();
  return { provider: "groq", model, apiKey };
}

/**
 * Returns true if Ollama is configured as the current provider.
 */
export function isOllamaEnabled(): boolean {
  return (import.meta.env.VITE_USE_OLLAMA ?? "").toString().toLowerCase() === "true";
}

/**
 * Throws if no LLM is configured (e.g. Groq selected but no key).
 * Use before calling llmChat so callers can show a single "configure LLM" message.
 */
export function requireLLMConfig(): LLMConfig {
  return getLLMConfig();
}

/**
 * Non-secret runtime details for quickly debugging provider/model routing in UI.
 */
export function getLLMDebugInfo(): LLMDebugInfo {
  const cfg = getLLMConfig();
  return {
    provider: cfg.provider,
    model: cfg.model,
    baseUrl: cfg.baseUrl,
    browserHost: typeof window !== "undefined" ? window.location.host : undefined,
  };
}

export interface LLMChatBody {
  model?: string;
  messages: { role: "user" | "assistant" | "system"; content: string }[];
  temperature?: number;
  max_tokens?: number;
}

/**
 * Sends a chat completion request to the configured provider (Groq or Ollama).
 * Uses the same OpenAI-compatible request/response shape.
 */
export async function llmChat(
  body: LLMChatBody,
  maxRetries = 3
): Promise<Response> {
  const config = getLLMConfig();
  const model = body.model ?? config.model;
  const payload = {
    model,
    messages: body.messages,
    temperature: body.temperature ?? 0.2,
    max_tokens: body.max_tokens ?? 2048,
  };

  if (config.provider === "ollama") {
    // Use Ollama's native /api/chat — the OpenAI-compatible /v1/chat/completions
    // path is known to return 500 with an empty body on some versions/models.
    const url = `${config.baseUrl}/api/chat`;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const ollamaBody = {
      model,
      messages: payload.messages,
      stream: false as const,
      options: {
        temperature: payload.temperature,
        num_predict: payload.max_tokens,
      },
    };

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      let response: Response;
      try {
        response = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(ollamaBody),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`Ollama request failed (${url}): ${msg}`);
      }

      if (response.status === 429) {
        const errText = await response.text();
        const match = errText.match(/try again in ([\d.]+)s/i);
        const waitMs = match ? Math.ceil(parseFloat(match[1]) * 1000) + 500 : 6000;
        if (attempt < maxRetries - 1) {
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        throw new Error(`Ollama API error: ${formatOllamaHttpError(response, errText)}`);
      }

      const rawText = await response.text();

      if (!response.ok) {
        if (/model .* not found/i.test(rawText)) {
          let available = "";
          try {
            const tagsRes = await fetch(`${config.baseUrl}
              /tags`);
            if (tagsRes.ok) {
              const tags = await tagsRes.json();
              const models = Array.isArray(tags?.models)
                ? tags.models.map((m: { name?: string }) => m?.name).filter(Boolean)
                : [];
              if (models.length) available = ` Available models: ${models.join(", ")}`;
            }
          } catch {
            // Ignore diagnostics fetch errors.
          }
          throw new Error(
            `Ollama model not found: "${model}" at ${config.baseUrl}.${available || " Check 'ollama list' and VITE_OLLAMA_MODEL."}`
          );
        }
        const hint = await ollamaChatFailureHint(config.baseUrl, response.status, rawText);
        throw new Error(`Ollama API error: ${formatOllamaHttpError(response, rawText)}${hint}`);
      }

      let data: {
        message?: { content?: string };
        error?: string | { message?: string };
      };
      try {
        data = JSON.parse(rawText) as typeof data;
      } catch {
        const hint = await ollamaChatFailureHint(config.baseUrl, response.status, rawText);
        throw new Error(`Ollama API error: ${formatOllamaHttpError(response, rawText)}${hint}`);
      }

      const errMsg =
        typeof data.error === "string"
          ? data.error
          : data.error && typeof data.error === "object"
            ? data.error.message
            : undefined;
      if (errMsg) {
        if (/model .* not found/i.test(errMsg)) {
          let available = "";
          try {
            const tagsRes = await fetch(`${config.baseUrl}/api/tags`);
            if (tagsRes.ok) {
              const tags = await tagsRes.json();
              const models = Array.isArray(tags?.models)
                ? tags.models.map((m: { name?: string }) => m?.name).filter(Boolean)
                : [];
              if (models.length) available = ` Available models: ${models.join(", ")}`;
            }
          } catch {
            // Ignore.
          }
          throw new Error(
            `Ollama model not found: "${model}" at ${config.baseUrl}.${available || " Check 'ollama list' and VITE_OLLAMA_MODEL."}`
          );
        }
        throw new Error(`Ollama API error: ${errMsg}`);
      }

      const content = data.message?.content ?? "";
      const openAiShaped = JSON.stringify({
        choices: [{ message: { content } }],
      });
      return new Response(openAiShaped, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Error("Ollama: max retries exceeded.");
  }

  // Groq
  const url = "https://api.groq.com/openai/v1/chat/completions";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.apiKey}`,
  };

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    if (response.status !== 429) return response;

    const errText = await response.text();
    const match = errText.match(/try again in ([\d.]+)s/i);
    const waitMs = match ? Math.ceil(parseFloat(match[1]) * 1000) + 500 : 6000;
    if (attempt < maxRetries - 1) {
      await new Promise((r) => setTimeout(r, waitMs));
    } else {
      throw new Error(`Groq API error: ${errText}`);
    }
  }

  throw new Error("Groq API: max retries exceeded.");
}
