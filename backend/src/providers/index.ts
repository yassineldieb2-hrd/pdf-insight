import { AppError } from '../../../shared/api.ts';
import { geminiProvider } from './gemini.ts';
import { openAiCompatibleProvider } from './openaiCompatible.ts';
import type { Provider, ProviderEnv } from './types.ts';

/** Provider, model and URL come only from server configuration, never from clients. */
export function createProvider(env: ProviderEnv): Provider {
  const { AI_PROVIDER = 'gemini', AI_MODEL, AI_API_KEY = '', AI_BASE_URL } = env;
  if (!AI_MODEL) throw new AppError('NOT_CONFIGURED');
  if (AI_PROVIDER === 'gemini' && AI_API_KEY) return geminiProvider(AI_API_KEY, AI_MODEL);
  if (AI_PROVIDER === 'openai-compatible' && AI_BASE_URL) {
    return openAiCompatibleProvider(AI_BASE_URL, AI_API_KEY, AI_MODEL);
  }
  throw new AppError('NOT_CONFIGURED');
}
