import { AppError } from '../../../shared/api.ts';

export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal: AbortSignal,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    throw new AppError(signal.aborted ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE');
  }
  // Upstream error bodies are not forwarded: they may echo request content.
  if (response.status === 429) throw new AppError('RATE_LIMITED');
  if (response.status === 401 || response.status === 403) throw new AppError('NOT_CONFIGURED');
  if (!response.ok) throw new AppError('AI_UNAVAILABLE');
  try {
    return await response.json();
  } catch {
    throw new AppError(signal.aborted ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE');
  }
}
