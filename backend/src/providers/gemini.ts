import { z } from 'zod';
import { AppError } from '../../../shared/api.ts';
import { postJson } from './http.ts';
import type { Provider } from './types.ts';

const URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

const responseSchema = z.object({
  steps: z.array(
    z.object({
      type: z.string(),
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
    }),
  ),
});

export function geminiProvider(apiKey: string, model: string): Provider {
  return {
    async complete({ system, input, schema, signal }) {
      const raw = await postJson(
        URL,
        { 'x-goog-api-key': apiKey, 'api-revision': '2026-05-20' },
        {
          model,
          system_instruction: system,
          input,
          response_format: { type: 'text', mime_type: 'application/json', schema },
          // Extraction needs little deliberation; low thinking keeps latency down.
          generation_config: { thinking_level: 'low' },
          // Do not keep the document in the provider's interaction history.
          store: false,
        },
        signal,
      );
      const parsed = responseSchema.safeParse(raw);
      if (!parsed.success) throw new AppError('AI_UNAVAILABLE');
      return parsed.data.steps
        .filter((s) => s.type === 'model_output')
        .flatMap((s) => s.content ?? [])
        .map((c) => c.text ?? '')
        .join('');
    },
  };
}
