import { z } from 'zod';
import { AppError } from '../../../shared/api.ts';
import { postJson } from './http.ts';
import type { Provider } from './types.ts';

const responseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

/** Chat Completions API: OpenAI, Groq, OpenRouter, Ollama and others. */
export function openAiCompatibleProvider(baseUrl: string, apiKey: string, model: string): Provider {
  return {
    async complete({ system, input, schema, signal }) {
      const raw = await postJson(
        `${baseUrl.replace(/\/$/, '')}/chat/completions`,
        apiKey ? { authorization: `Bearer ${apiKey}` } : {},
        {
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: input },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'document_analysis', schema },
          },
        },
        signal,
      );
      const parsed = responseSchema.safeParse(raw);
      if (!parsed.success) throw new AppError('AI_UNAVAILABLE');
      return parsed.data.choices[0]?.message.content ?? '';
    },
  };
}
