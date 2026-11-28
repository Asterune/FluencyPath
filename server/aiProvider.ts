import {GoogleGenAI} from '@google/genai';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIProviderStatus {
  provider: 'opencode-go' | 'gemini';
  providerLabel: string;
  model: string;
  opencodeConfigured: boolean;
}

const DEFAULT_OPENCODE_BASE_URL = 'https://opencode.ai/zen/go/v1';
const DEFAULT_OPENCODE_MODEL = 'deepseek-v4.1-flash';
const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const OPENCODE_SESSION_ID = `ses_fluency_${Date.now().toString(36)}`;
const OPENCODE_APP_NAME = 'fluencypath/1.0';

const ALLOWED_OPENCODE_HOSTS = new Set([
  'opencode.ai',
  'api.opencode.ai',
]);

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) {
    return true;
  }
  if (/^169\.254\./.test(host)) {
    return true;
  }
  const match172 = /^172\.(\d+)\./.exec(host);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function getValidatedOpenCodeUrl(): string {
  const raw = (process.env.OPENCODE_GO_BASE_URL || DEFAULT_OPENCODE_BASE_URL).trim();
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:') {
    throw new Error('OPENCODE_GO_BASE_URL must use https://');
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new Error('OPENCODE_GO_BASE_URL cannot target private or loopback addresses');
  }
  const isAllowedHost =
    ALLOWED_OPENCODE_HOSTS.has(parsed.hostname) ||
    parsed.hostname.endsWith('.opencode.ai');
  if (!isAllowedHost) {
    throw new Error('OPENCODE_GO_BASE_URL must point to an official opencode.ai host');
  }
  return parsed.toString().replace(/\/+$/, '');
}

function hasValidOpenCodeKey(): boolean {
  const key = process.env.OPENCODE_GO_API_KEY?.trim();
  return Boolean(key && key.length > 8 && key !== 'YOUR_OPENCODE_GO_API_KEY');
}

export function getAIProviderStatus(): AIProviderStatus {
  if (hasValidOpenCodeKey()) {
    const model = (process.env.OPENCODE_GO_MODEL || DEFAULT_OPENCODE_MODEL).trim();
    return {
      provider: 'opencode-go',
      providerLabel: 'OpenCode Go',
      model,
      opencodeConfigured: true,
    };
  }
  return {
    provider: 'gemini',
    providerLabel: '内置实时语音对话引擎（已预留 OpenCode Go 接入）',
    model: DEFAULT_GEMINI_MODEL,
    opencodeConfigured: false,
  };
}

let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!geminiClient) {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('AI API key is not configured on the server.');
    }
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function callOpenCodeGo(
  systemInstruction: string,
  messages: Array<{role: 'user' | 'assistant'; content: string}>,
  expectJson: boolean
): Promise<string> {
  const baseUrl = getValidatedOpenCodeUrl();
  const model = (process.env.OPENCODE_GO_MODEL || DEFAULT_OPENCODE_MODEL).trim();
  const apiKey = process.env.OPENCODE_GO_API_KEY!.trim();

  const payload: Record<string, unknown> = {
    model,
    messages: [
      {role: 'system', content: systemInstruction},
      ...messages.map((m) => ({role: m.role, content: m.content})),
    ],
  };

  if (expectJson) {
    payload.response_format = {type: 'json_object'};
  }

  const controller = new AbortController();
  // JSON coaching/report responses can take longer than a plain chat turn.
  const timeout = setTimeout(() => controller.abort(), 90_000);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'User-Agent': OPENCODE_APP_NAME,
        // OpenCode Go requires a stable session id for prompt-cache routing.
        'x-opencode-session': OPENCODE_SESSION_ID,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errorBody = await res.text().catch(() => '');
      throw new Error(`OpenCode Go API error (${res.status}): ${errorBody.slice(0, 240)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{message?: {content?: string}}>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('OpenCode Go returned an empty response.');
    }
    return content;
  } finally {
    clearTimeout(timeout);
  }
}

async function callGemini(
  systemInstruction: string,
  messages: Array<{role: 'user' | 'assistant'; content: string}>,
  expectJson: boolean
): Promise<string> {
  const ai = getGeminiClient();
  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{text: m.content}],
  }));

  const response = await ai.models.generateContent({
    model: DEFAULT_GEMINI_MODEL,
    contents,
    config: {
      systemInstruction,
      ...(expectJson ? {responseMimeType: 'application/json'} : {}),
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error('AI returned an empty response.');
  }
  return text;
}

export async function generateStructuredJSON<T>(
  systemInstruction: string,
  messages: Array<{role: 'user' | 'assistant'; content: string}>
): Promise<T> {
  const maxRetries = 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const raw = hasValidOpenCodeKey()
        ? await callOpenCodeGo(systemInstruction, messages, true)
        : await callGemini(systemInstruction, messages, true);

      const cleaned = extractJsonText(raw);
      return JSON.parse(cleaned) as T;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Failed to generate structured AI response');
}
