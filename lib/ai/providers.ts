import "server-only";

import type { AIProvider, AIRuntimeConfig, ValidateAIConfigResponse } from "@/lib/ai/types";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type CompletionOptions = {
  maxTokens?: number;
};

const DEFAULT_OLLAMA_URL =
  process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434";

function normalizeConfig(config: AIRuntimeConfig) {
  return {
    ...config,
    provider: config.provider,
    mode: config.mode,
    model: config.model.trim(),
    apiKey: config.apiKey.trim(),
    baseUrl: config.baseUrl.trim() || DEFAULT_OLLAMA_URL,
  };
}

function extractOpenAIText(payload: unknown) {
  const content =
    (payload as {
      choices?: Array<{ message?: { content?: string | null } }>;
    }).choices?.[0]?.message?.content ?? null;

  if (!content) {
    throw new Error("OpenAI returned an empty response.");
  }

  return content;
}

function extractAnthropicText(payload: unknown) {
  const content =
    (payload as {
      content?: Array<{ type?: string; text?: string }>;
    }).content ?? [];

  const text = content
    .filter((item) => item.type === "text" && item.text)
    .map((item) => item.text)
    .join("\n")
    .trim();

  if (!text) {
    throw new Error("Anthropic returned an empty response.");
  }

  return text;
}

function extractGeminiText(payload: unknown) {
  const candidates =
    (payload as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        finishReason?: string;
        finishMessage?: string;
      }>;
    }).candidates ?? [];

  const text = candidates
    .flatMap((candidate) => candidate.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("\n")
    .trim();

  if (!text) {
    const message =
      candidates[0]?.finishMessage || candidates[0]?.finishReason || "unknown";
    throw new Error(`Gemini returned an empty response (${message}).`);
  }

  return text;
}

function extractOllamaText(payload: unknown) {
  const record = payload as {
    message?: { content?: string | null };
    response?: string | null;
    done_reason?: string | null;
    error?: string | null;
  };
  const content = record.message?.content ?? record.response ?? null;

  if (!content || !content.trim()) {
    const reason = record.error || record.done_reason || "unknown";
    throw new Error(`Ollama returned an empty response (${reason}).`);
  }

  return content;
}

function toGeminiContents(messages: ChatMessage[]) {
  return messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }));
}

function getSystemInstruction(messages: ChatMessage[]) {
  return messages.find((message) => message.role === "system")?.content ?? "";
}

function cleanErrorMessage(provider: AIProvider, status: number, raw: string) {
  const lower = raw.toLowerCase();

  if (status === 401 || status === 403 || lower.includes("invalid") || lower.includes("unauthorized")) {
    return {
      message: `The ${provider} credentials look invalid.`,
      code: "invalid_key" as const,
    };
  }

  if (status === 429 || lower.includes("quota") || lower.includes("billing") || lower.includes("rate limit")) {
    return {
      message: `The ${provider} account appears to be rate-limited or out of quota.`,
      code: "quota_exceeded" as const,
    };
  }

  return {
    message: raw || `Unable to reach ${provider}.`,
    code: "unreachable" as const,
  };
}

async function callOpenAI(
  config: AIRuntimeConfig,
  messages: ChatMessage[],
  maxTokens: number,
) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: messages.map((message) => ({
        role: message.role === "system" ? "developer" : message.role,
        content: message.content,
      })),
      max_completion_tokens: maxTokens,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(cleanErrorMessage("openai", response.status, errorText).message);
  }

  return extractOpenAIText(await response.json());
}

async function callAnthropic(
  config: AIRuntimeConfig,
  messages: ChatMessage[],
  maxTokens: number,
) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: config.model,
      system: getSystemInstruction(messages),
      messages: messages
        .filter((message) => message.role !== "system")
        .map((message) => ({
          role: message.role,
          content: message.content,
        })),
      max_tokens: maxTokens,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      cleanErrorMessage("anthropic", response.status, errorText).message,
    );
  }

  return extractAnthropicText(await response.json());
}

async function callGemini(
  config: AIRuntimeConfig,
  messages: ChatMessage[],
  maxTokens: number,
) {
  const modelPath = config.model.startsWith("models/")
    ? config.model
    : `models/${config.model}`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/${modelPath}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey,
      },
      body: JSON.stringify({
        contents: toGeminiContents(messages),
        systemInstruction: getSystemInstruction(messages)
          ? {
              parts: [{ text: getSystemInstruction(messages) }],
            }
          : undefined,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: maxTokens,
        },
      }),
    },
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(cleanErrorMessage("gemini", response.status, errorText).message);
  }

  return extractGeminiText(await response.json());
}

async function callOllama(
  config: AIRuntimeConfig,
  messages: ChatMessage[],
  maxTokens: number,
) {
  const response = await fetch(`${config.baseUrl}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      messages,
      think: false,
      stream: false,
      keep_alive: "30m",
      options: {
        temperature: 0.3,
        num_predict: maxTokens,
      },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(cleanErrorMessage("local", response.status, errorText).message);
  }

  return extractOllamaText(await response.json());
}

export async function createCompletion(
  config: AIRuntimeConfig,
  messages: ChatMessage[],
  options: CompletionOptions = {},
) {
  const runtime = normalizeConfig(config);
  const maxTokens = options.maxTokens ?? 1400;

  if (runtime.provider === "openai") {
    return callOpenAI(runtime, messages, maxTokens);
  }

  if (runtime.provider === "anthropic") {
    return callAnthropic(runtime, messages, maxTokens);
  }

  if (runtime.provider === "gemini") {
    return callGemini(runtime, messages, maxTokens);
  }

  return callOllama(runtime, messages, maxTokens);
}

export async function listLocalModels(baseUrl = DEFAULT_OLLAMA_URL) {
  const response = await fetch(`${baseUrl}/api/tags`);

  if (!response.ok) {
    throw new Error("Unable to reach Ollama.");
  }

  const payload = (await response.json()) as {
    models?: Array<{ name?: string }>;
  };

  return (payload.models ?? [])
    .map((model) => model.name ?? "")
    .filter(Boolean);
}

export async function validateAIConfig(
  config: AIRuntimeConfig,
): Promise<ValidateAIConfigResponse> {
  const runtime = normalizeConfig(config);

  if (!runtime.model) {
    return {
      ok: false,
      provider: runtime.provider,
      model: runtime.model,
      message: "Please select a model first.",
      code: "missing_model",
    };
  }

  if (runtime.mode === "local" || runtime.provider === "local") {
    try {
      const models = await listLocalModels(runtime.baseUrl);

      if (!models.includes(runtime.model)) {
        return {
          ok: false,
          provider: "local",
          model: runtime.model,
          message: "That Ollama model was not found locally.",
          code: "missing_model",
        };
      }

      return {
        ok: true,
        provider: "local",
        model: runtime.model,
        message: "Local model found. You can continue into the app.",
      };
    } catch (error) {
      return {
        ok: false,
        provider: "local",
        model: runtime.model,
        message:
          error instanceof Error
            ? error.message
            : "Unable to reach Ollama on this machine.",
        code: "unreachable",
      };
    }
  }

  if (!runtime.apiKey) {
    return {
      ok: false,
      provider: runtime.provider,
      model: runtime.model,
      message: "Please enter an API key.",
      code: "invalid_key",
    };
  }

  try {
    await createCompletion(
      runtime,
      [
        {
          role: "system",
          content: "Reply with only the word OK.",
        },
        {
          role: "user",
          content: "Reply with only the word OK.",
        },
      ],
      { maxTokens: 20 },
    );

    return {
      ok: true,
      provider: runtime.provider,
      model: runtime.model,
      message: "Provider verified successfully.",
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to validate provider.";
    const lower = message.toLowerCase();

    return {
      ok: false,
      provider: runtime.provider,
      model: runtime.model,
      message,
      code: lower.includes("quota") ? "quota_exceeded" : "invalid_key",
    };
  }
}
