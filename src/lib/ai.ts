import { env } from './env';

export const AI_MODEL = '@cf/google/gemma-4-26b-a4b-it';
/** Cloudflare account that owns the Workers AI model. Override with CLOUDFLARE_ACCOUNT_ID if needed. */
const DEFAULT_ACCOUNT_ID = '2d792b5628e50a51ac7d4c45b40bcb1a';

export type AiMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type AiChatOptions = {
  maxTokens?: number;
  temperature?: number;
};

/**
 * Run a chat completion with Cloudflare Workers AI (OpenAI-compatible endpoint).
 * Thinking is turned off: Gemma 4 reasons by default and then returns an empty answer
 * when the token budget runs out.
 */
export async function aiChat(messages: AiMessage[], opts: AiChatOptions = {}): Promise<string> {
  const token = env('WORKER_API')?.trim();
  if (!token) throw new Error('Chybí klíč WORKER_API pro generování definic.');
  const account = env('CLOUDFLARE_ACCOUNT_ID')?.trim() || DEFAULT_ACCOUNT_ID;

  let res: Response;
  try {
    res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages,
        temperature: opts.temperature ?? 0.3,
        max_completion_tokens: opts.maxTokens ?? 300,
        skip_special_tokens: true,
        chat_template_kwargs: { enable_thinking: false },
      }),
    });
  } catch {
    throw new Error('Služba pro generování definic je nedostupná. Zkus to znovu.');
  }

  const data = (await res.json().catch(() => null)) as
    | {
        choices?: { message?: { content?: string } }[];
        result?: { response?: string };
        errors?: { message?: string }[];
        error?: string | { message?: string };
      }
    | null;

  if (!res.ok) {
    const detail =
      (typeof data?.error === 'string' ? data.error : data?.error?.message) ||
      data?.errors?.[0]?.message ||
      '';
    throw new Error(
      detail
        ? `Definici se nepodařilo vygenerovat (${detail.slice(0, 160)}).`
        : `Definici se nepodařilo vygenerovat (chyba ${res.status}).`,
    );
  }

  return data?.choices?.[0]?.message?.content ?? data?.result?.response ?? '';
}
