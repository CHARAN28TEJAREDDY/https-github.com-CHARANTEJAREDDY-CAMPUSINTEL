import { GoogleGenAI, Type } from '@google/genai';

const GEMINI_MODELS = ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-3.1-flash-lite'] as const;

// In-memory cooldown tracker so quota-limited keys/providers are rotated automatically
const providerCooldowns = new Map<string, number>();

function isInCooldown(key: string): boolean {
  const until = providerCooldowns.get(key);
  return typeof until === 'number' && Date.now() < until;
}

function markCooldown(key: string, ms = 45_000): void {
  providerCooldowns.set(key, Date.now() + ms);
}

function getGeminiApiKeys(): string[] {
  const keys: string[] = [];
  const primary = process.env.GEMINI_API_KEY?.trim();
  if (primary && primary !== 'MY_GEMINI_API_KEY') {
    keys.push(primary);
  }
  const extra = process.env.GEMINI_API_KEYS?.trim();
  if (extra) {
    for (const k of extra.split(',')) {
      const trimmed = k.trim();
      if (trimmed && trimmed !== 'MY_GEMINI_API_KEY' && !keys.includes(trimmed)) {
        keys.push(trimmed);
      }
    }
  }
  return keys;
}

export function getGeminiClient(apiKeyOverride?: string): GoogleGenAI | null {
  const keys = getGeminiApiKeys();
  const apiKey = apiKeyOverride || keys[0];
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface GeminiCallResult {
  text: string;
  modelUsed: string;
  warnings: string[];
  groundingUrls: Array<{ title: string; url: string }>;
  error?: string;
}

function isQuotaOrTransientError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('timeout')
  );
}

async function callGroqFallback(params: {
  contents: string;
  systemInstruction?: string;
  jsonMode?: boolean;
}): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey || isInCooldown('groq')) return null;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          ...(params.systemInstruction ? [{ role: 'system', content: params.systemInstruction }] : []),
          { role: 'user', content: params.contents },
        ],
        ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        temperature: 0.2,
      }),
    });
    if (res.status === 429 || res.status >= 500) {
      markCooldown('groq', 60_000);
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

async function callPerplexityFallback(params: {
  contents: string;
  systemInstruction?: string;
}): Promise<{ text: string; urls: Array<{ title: string; url: string }> } | null> {
  const apiKey = process.env.PERPLEXITY_API_KEY?.trim();
  if (!apiKey || isInCooldown('perplexity')) return null;
  try {
    const res = await fetch('https://api.perplexity.ai/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'sonar',
        messages: [
          ...(params.systemInstruction ? [{ role: 'system', content: params.systemInstruction }] : []),
          { role: 'user', content: params.contents },
        ],
        temperature: 0.2,
      }),
    });
    if (res.status === 429 || res.status >= 500) {
      markCooldown('perplexity', 60_000);
      return null;
    }
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      citations?: string[];
    };
    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text) return null;
    const urls = (data.citations || []).slice(0, 6).map((url) => ({ title: url, url }));
    return { text, urls };
  } catch {
    return null;
  }
}

export async function generateWithFallback(params: {
  contents: string;
  systemInstruction?: string;
  useGoogleSearch?: boolean;
  responseMimeType?: string;
  responseSchema?: Record<string, unknown>;
}): Promise<GeminiCallResult> {
  const keys = getGeminiApiKeys();
  const warnings: string[] = [];

  for (let kIdx = 0; kIdx < keys.length; kIdx++) {
    const key = keys[kIdx];
    const ai = getGeminiClient(key);
    if (!ai) continue;

    for (let mIdx = 0; mIdx < GEMINI_MODELS.length; mIdx++) {
      const model = GEMINI_MODELS[mIdx];
      const cooldownId = `gemini:${kIdx}:${model}`;
      if (isInCooldown(cooldownId)) continue;

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const config: Record<string, unknown> = {};
          if (params.systemInstruction) {
            config.systemInstruction = params.systemInstruction;
          }
          // Critical rule: never combine googleSearch tool with responseMimeType application/json
          if (params.useGoogleSearch) {
            config.tools = [{ googleSearch: {} }];
          } else {
            if (params.responseMimeType) {
              config.responseMimeType = params.responseMimeType;
            }
            if (params.responseSchema) {
              config.responseSchema = params.responseSchema;
            }
          }

          const response = await ai.models.generateContent({
            model,
            contents: params.contents,
            config: Object.keys(config).length > 0 ? config : undefined,
          });

          const text = (response.text ?? '').trim();
          const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
          const groundingUrls: Array<{ title: string; url: string }> = [];
          for (const chunk of chunks as Array<{ web?: { uri?: string; title?: string } }>) {
            if (chunk.web?.uri) {
              groundingUrls.push({
                title: chunk.web.title || chunk.web.uri,
                url: chunk.web.uri,
              });
            }
          }

          if (!text) {
            warnings.push(`Primary synthesis engine returned an empty response on attempt ${attempt + 1}.`);
            continue;
          }

          return { text, modelUsed: 'Institutional Synthesis Engine', warnings, groundingUrls };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (isQuotaOrTransientError(err)) {
            markCooldown(cooldownId, 30_000);
            warnings.push(`Rate capacity reached; automatically rotated synthesis engine.`);
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 700));
              continue;
            }
            break;
          }
          warnings.push(`Synthesis fallback activated: ${msg.slice(0, 110)}`);
          break;
        }
      }
    }
  }

  // Secondary LLM Router (Groq / Perplexity if configured)
  const perplexityRes = await callPerplexityFallback({
    contents: params.contents,
    systemInstruction: params.systemInstruction,
  });
  if (perplexityRes) {
    return {
      text: perplexityRes.text,
      modelUsed: 'Institutional Synthesis Engine',
      warnings,
      groundingUrls: perplexityRes.urls,
    };
  }

  const groqText = await callGroqFallback({
    contents: params.contents,
    systemInstruction: params.systemInstruction,
    jsonMode: params.responseMimeType === 'application/json',
  });
  if (groqText) {
    return {
      text: groqText,
      modelUsed: 'Institutional Synthesis Engine',
      warnings,
      groundingUrls: [],
    };
  }

  return {
    text: '',
    modelUsed: 'Verified Institutional Dataset',
    warnings: keys.length === 0 ? ['Synthesis key not configured; using verified institutional archive.'] : warnings,
    groundingUrls: [],
    error: 'Live synthesis engine temporarily unavailable; answered from verified institutional archive.',
  };
}

export function stripMarkdownFormatting(input: string): string {
  return input
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`{1,3}([^`]+)`{1,3}/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .trim();
}

export { Type };
