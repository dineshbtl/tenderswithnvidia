/**
 * Shared LLM client: Groq (cloud) and/or local Ollama.
 *
 * Supports **per-task provider routing** via env vars so fast cloud calls
 * (extract, summarize) can coexist with local-only tasks (eligibility):
 *
 *   VITE_LLM_EXTRACT=groq        # field extraction → Groq (fast)
 *   VITE_LLM_SUMMARIZE=groq      # summarization   → Groq (fast)
 *   VITE_LLM_ELIGIBILITY=ollama  # eligibility      → Ollama (private)
 *
 * When a per-task var is unset the global VITE_USE_OLLAMA toggle applies.
 */

const OLLAMA_DEFAULT_BASE = "http://localhost:11434";
const OLLAMA_DEFAULT_MODEL = "gpt-oss:20b";
const GROQ_DEFAULT_MODEL = "llama-3.3-70b-versatile";
const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";

export type LLMTask = "extract" | "classify" | "summarize" | "eligibility" | "analyze" | "general";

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
  apiKeys?: string[];
}

export interface LLMDebugInfo {
  provider: LLMProvider;
  model: string;
  baseUrl?: string;
  browserHost?: string;
}

function buildOllamaConfig(): LLMConfig {
  const rawBaseUrl = (import.meta.env.VITE_OLLAMA_BASE_URL ?? OLLAMA_DEFAULT_BASE)
    .toString()
    .trim();
  let baseUrl = rawBaseUrl;
  if (baseUrl !== "/ollama") {
    baseUrl = baseUrl.replace(/\/$/, "");
  }
  const model = (import.meta.env.VITE_OLLAMA_MODEL ?? OLLAMA_DEFAULT_MODEL).toString().trim();
  return { provider: "ollama", model, baseUrl };
}

function buildGroqConfig(): LLMConfig {
  const parseKeys = (input: unknown): string[] =>
    String(input ?? "")
      .split(/[,\n]/)
      .map((k) => k.trim())
      .filter(Boolean)
      .filter((k) => k !== "your-groq-api-key-here" && k !== "your-groq-key");

  const multiKeys = parseKeys(import.meta.env.VITE_GROQ_API_KEYS).slice(0, 5);
  const singleKey = parseKeys(import.meta.env.VITE_GROQ_API_KEY);
  const allKeys = [...new Set([...multiKeys, ...singleKey])];
  const apiKey = allKeys[0];
  if (!apiKey) {
    throw new Error("GROQ_KEY_MISSING");
  }
  // VITE_* variables are bundled into the browser app and are not secret.
  // For protected keys, route LLM calls via a backend/edge function.
  const model = (import.meta.env.VITE_GROQ_MODEL ?? GROQ_DEFAULT_MODEL).toString().trim();
  return { provider: "groq", model, apiKey, apiKeys: allKeys };
}

/** Per-task env key map (e.g. "extract" → VITE_LLM_EXTRACT). */
const TASK_ENV_MAP: Record<LLMTask, string> = {
  extract: "VITE_LLM_EXTRACT",
  classify: "VITE_LLM_CLASSIFY",
  summarize: "VITE_LLM_SUMMARIZE",
  eligibility: "VITE_LLM_ELIGIBILITY",
  analyze: "VITE_LLM_ANALYZE",
  general: "VITE_LLM_GENERAL",
};

/**
 * Resolves which LLM to use.
 *
 * Priority:
 *  1. Per-task override  (VITE_LLM_EXTRACT=groq / ollama)
 *  2. Global toggle      (VITE_USE_OLLAMA=true → Ollama, else Groq)
 */
export function getLLMConfig(task: LLMTask = "general"): LLMConfig {
  const envKey = TASK_ENV_MAP[task];
  const override = envKey
    ? (import.meta.env[envKey] ?? "").toString().toLowerCase().trim()
    : "";

  if (override === "groq") return buildGroqConfig();
  if (override === "ollama") return buildOllamaConfig();

  const useOllama = (import.meta.env.VITE_USE_OLLAMA ?? "").toString().toLowerCase() === "true";
  return useOllama ? buildOllamaConfig() : buildGroqConfig();
}

/**
 * Returns Groq Vision config for OCR (Llama 4 Scout).
 * Returns null when no Groq API key is configured.
 */
export function getGroqVisionConfig(): { apiKey: string; model: string } | null {
  try {
    const cfg = buildGroqConfig();
    if (!cfg.apiKey) return null;
    return { apiKey: cfg.apiKey, model: GROQ_VISION_MODEL };
  } catch {
    return null;
  }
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
  const extractCfg = getLLMConfig("extract");
  const summarizeCfg = getLLMConfig("summarize");
  const eligibilityCfg = getLLMConfig("eligibility");
  const perTask =
    extractCfg.provider !== cfg.provider ||
    summarizeCfg.provider !== cfg.provider ||
    eligibilityCfg.provider !== cfg.provider
      ? ` | extract→${extractCfg.provider} summarize→${summarizeCfg.provider} eligibility→${eligibilityCfg.provider}`
      : "";
  return {
    provider: cfg.provider,
    model: cfg.model + perTask,
    baseUrl: cfg.baseUrl,
    browserHost: typeof window !== "undefined" ? window.location.host : undefined,
  };
}

export interface LLMChatBody {
  model?: string;
  messages: { role: "user" | "assistant" | "system"; content: string }[];
  temperature?: number;
  max_tokens?: number;
  task?: LLMTask;
}

/**
 * Checks if Ollama is reachable and the target model is available.
 * Returns { ready, message } — useful for showing loading state in UI.
 */
export async function checkOllamaReady(task: LLMTask = "general"): Promise<{ ready: boolean; message: string }> {
  try {
    const config = getLLMConfig(task);
    if (config.provider !== "ollama") return { ready: true, message: "Using cloud provider" };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${config.baseUrl}/api/tags`, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) return { ready: false, message: `Ollama not responding (${res.status})` };

    const data = await res.json() as { models?: Array<{ name?: string }> };
    const models = (data.models ?? []).map((m) => m.name ?? "").filter(Boolean);
    const modelBase = config.model.split(":")[0];
    const found = models.some((n) => n === config.model || n.startsWith(modelBase + ":"));

    if (!found) {
      return { ready: false, message: `Model "${config.model}" not installed. Run: ollama pull ${config.model}` };
    }
    return { ready: true, message: `Model ${config.model} ready` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("abort")) return { ready: false, message: "Ollama not reachable (timeout)" };
    return { ready: false, message: `Ollama not reachable: ${msg}` };
  }
}

/**
 * Sends a chat completion request to the configured provider (Groq or Ollama).
 */
export async function llmChat(
  body: LLMChatBody,
  maxRetries = 3
): Promise<Response> {
  const config = getLLMConfig(body.task ?? "general");
  const model = body.model ?? config.model;
  const temperature = body.temperature ?? 0.2;
  /** Stabilize repeated runs when temperature is ~0 (same prompt → same output on many backends). */
  const useDeterministicSeed = temperature <= 0.01;
  const basePayload: Record<string, unknown> = {
    model,
    messages: body.messages,
    temperature,
    max_tokens: body.max_tokens ?? 2048,
  };
  if (useDeterministicSeed) {
    basePayload.seed = 42;
  }

  const needsStructuredJson =
    body.task === "eligibility" ||
    body.task === "classify" ||
    body.task === "summarize" ||
    body.task === "extract";
  const buildGroqPayload = (forceJsonObject: boolean): Record<string, unknown> => {
    const p: Record<string, unknown> = { ...basePayload };
    if (forceJsonObject && needsStructuredJson) {
      p.response_format = { type: "json_object" };
    }
    return p;
  };

  if (config.provider === "ollama") {
    // Use Ollama's native /api/chat — the OpenAI-compatible /v1/chat/completions
    // path is known to return 500 with an empty body on some versions/models.
    const url = `${config.baseUrl}/api/chat`;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const ollamaBody: Record<string, unknown> = {
      model,
      messages: body.messages,
      stream: false as const,
      options: {
        temperature,
        num_predict: body.max_tokens ?? 2048,
        ...(useDeterministicSeed ? { seed: 42, top_p: 0.95 } : {}),
      },
    };
    if (body.task === "extract" || body.task === "classify" || body.task === "eligibility" || body.task === "summarize") {
      ollamaBody.format = "json";
    }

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
            const tagsRes = await fetch(`${config.baseUrl}/api/tags`);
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
        message?: { content?: string; thinking?: string; reasoning?: string };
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

      const msg = data.message;
      let content = (msg?.content ?? "").trim();
      const thinking = typeof msg?.thinking === "string" ? msg.thinking.trim() : "";
      const reasoning = typeof msg?.reasoning === "string" ? msg.reasoning.trim() : "";
      if (!content && thinking) {
        console.warn(
          "[llmChat] Using message.thinking as content (empty assistant content — common with Qwen thinking models).",
        );
        content = thinking;
      } else if (!content && reasoning) {
        console.warn(
          "[llmChat] Using message.reasoning as content (Ollama OpenAI-compat / some Qwen builds).",
        );
        content = reasoning;
      }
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
  const configuredKeys = config.apiKeys?.length
    ? config.apiKeys
    : config.apiKey
      ? [config.apiKey]
      : [];
  if (!configuredKeys.length) throw new Error("GROQ_KEY_MISSING");

  const shouldFailover = (status: number) =>
    status === 401 ||
    status === 403 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504;

  /** Groq sometimes returns HTTP 400 with rate_limit_exceeded / TPM in the JSON body (not 429). */
  const isGroqTokenBudgetError = (status: number, errText: string) =>
    status === 400 &&
    /rate_limit_exceeded|tokens per minute|\bTPM\b|"type"\s*:\s*"tokens"/i.test(errText);

  const errors: string[] = [];
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    let maxRetryWaitMs = 0;

    for (let keyIndex = 0; keyIndex < configuredKeys.length; keyIndex++) {
      const apiKey = configuredKeys[(attempt + keyIndex) % configuredKeys.length];
      let usedJsonResponseFormat = needsStructuredJson;
      let payload = buildGroqPayload(usedJsonResponseFormat);
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) return response;

      let terminalResponse = response;
      let errText = await terminalResponse.text();
      const isGroqJsonValidateFailed =
        /json_validate_failed|failed to validate json/i.test(errText);
      if (isGroqJsonValidateFailed && usedJsonResponseFormat) {
        // Some models occasionally fail strict response_format JSON validation even when prompt asks for JSON.
        // Retry once without response_format to let the model return raw text JSON.
        usedJsonResponseFormat = false;
        payload = buildGroqPayload(false);
        const retryResponse = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payload),
        });
        if (retryResponse.ok) return retryResponse;
        terminalResponse = retryResponse;
        errText = await retryResponse.text();
      }

      const failover =
        shouldFailover(terminalResponse.status) ||
        isGroqTokenBudgetError(terminalResponse.status, errText);
      if (!failover) {
        return new Response(errText, {
          status: terminalResponse.status,
          statusText: terminalResponse.statusText,
          headers: { "Content-Type": terminalResponse.headers.get("Content-Type") ?? "application/json" },
        });
      }

      errors.push(`[key ${((attempt + keyIndex) % configuredKeys.length) + 1}] ${terminalResponse.status}: ${errText}`);

      if (terminalResponse.status === 429) {
        const match = errText.match(/try again in ([\d.]+)s/i);
        const waitMs = match ? Math.ceil(parseFloat(match[1]) * 1000) + 500 : 6000;
        maxRetryWaitMs = Math.max(maxRetryWaitMs, waitMs);
      }
    }

    if (attempt < maxRetries - 1 && maxRetryWaitMs > 0) {
      await new Promise((r) => setTimeout(r, maxRetryWaitMs));
    }
  }

  throw new Error(
    `Groq API: all configured keys failed after ${maxRetries} pass(es). ` +
      `Set VITE_GROQ_API_KEYS with up to 5 comma-separated keys. ` +
      `Last errors: ${errors.slice(-3).join(" | ")}`
  );
}
