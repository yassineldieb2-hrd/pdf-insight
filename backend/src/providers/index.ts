import { AppError } from '../../../shared/api.ts';
import { geminiProvider } from './gemini.ts';
import { openAiCompatibleProvider } from './openaiCompatible.ts';
import type { Provider, ProviderEnv } from './types.ts';

/** Overload and quota errors differ per model, so the next one often works. */
export function withFallback(providers: readonly Provider[]): Provider {
  return {
    async complete(request) {
      let failure: unknown = new AppError('NOT_CONFIGURED');
      for (const provider of providers) {
        try {
          return await provider.complete(request);
        } catch (error) {
          const retryable =
            error instanceof AppError && ['AI_UNAVAILABLE', 'RATE_LIMITED'].includes(error.code);
          if (!retryable || request.signal.aborted) throw error;
          failure = error;
        }
      }
      throw failure;
    },
  };
}

/** Provider, model and URL come only from server configuration, never from clients. */
export function createProvider(env: ProviderEnv): Provider {
  const { AI_PROVIDER = 'gemini', AI_MODEL, AI_API_KEY = '', AI_BASE_URL } = env;
  if (!AI_MODEL) throw new AppError('NOT_CONFIGURED');
  if (AI_PROVIDER === 'gemini' && AI_API_KEY) {
    const fallbacks = (env.AI_FALLBACK_MODELS ?? '').split(',').map((m) => m.trim());
    const models = [AI_MODEL, ...fallbacks.filter(Boolean)];
    return withFallback(models.map((model) => geminiProvider(AI_API_KEY, model)));
  }
  if (AI_PROVIDER === 'openai-compatible' && AI_BASE_URL) {
    return openAiCompatibleProvider(AI_BASE_URL, AI_API_KEY, AI_MODEL);
  }
  throw new AppError('NOT_CONFIGURED');
}
