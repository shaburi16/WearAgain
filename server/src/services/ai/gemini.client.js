import { env, getActiveAiProvider } from '../../config/env.js';

export class GeminiError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'GeminiError';
    this.status = status;
  }
}

/**
 * Human-readable AI configuration status. The UI uses this to clearly label when
 * WearAgain is running its offline demo fallback instead of real Gemini calls.
 */
export function aiStatus() {
  const provider = getActiveAiProvider();
  return {
    provider,
    demo: provider === 'demo',
    model: provider === 'gemini' ? env.gemini.model : '',
    geminiConfigured: Boolean(env.gemini.apiKey),
    requestedProvider: env.aiProviderPref,
    label:
      provider === 'gemini'
        ? `Gemini (${env.gemini.model})`
        : 'Demo mode — Gemini API key not configured. AI results are simulated and clearly labelled.',
  };
}

async function callGemini({ systemPrompt, parts, temperature = 0.3, maxOutputTokens = 1024, json = false }) {
  if (!env.gemini.apiKey) throw new GeminiError('GEMINI_API_KEY is not configured.', 503);

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.gemini.model)}:generateContent`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.gemini.timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.gemini.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature,
          maxOutputTokens,
          ...(json ? { responseMimeType: 'application/json' } : {}),
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new GeminiError(`Gemini API responded with ${response.status}: ${body.slice(0, 240)}`, response.status === 429 ? 429 : 502);
    }

    const data = await response.json();
    const text = (data?.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text)
      .filter(Boolean)
      .join('')
      .trim();

    if (!text) {
      const blockReason = data?.promptFeedback?.blockReason;
      throw new GeminiError(blockReason ? `Gemini blocked the response (${blockReason}).` : 'Gemini returned an empty response.');
    }
    return text;
  } catch (err) {
    if (err instanceof GeminiError) throw err;
    if (err.name === 'AbortError') throw new GeminiError('Gemini request timed out.', 504);
    throw new GeminiError(`Gemini request failed: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

/** Ask Gemini for a JSON object and parse it defensively. */
export async function generateGeminiJson({ systemPrompt, parts, temperature = 0.2, maxOutputTokens = 1024 }) {
  const text = await callGemini({ systemPrompt, parts, temperature, maxOutputTokens, json: true });
  const cleaned = text
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    throw new GeminiError('Gemini returned a response that was not valid JSON.');
  }
}

/** Ask Gemini for plain text (used by the chatbot). */
export async function generateGeminiText({ systemPrompt, parts, temperature = 0.4, maxOutputTokens = 700 }) {
  return callGemini({ systemPrompt, parts, temperature, maxOutputTokens, json: false });
}
